// WCAG 2.4.11 Focus Not Obscured (Minimum), RGAA 10.7: with a non-modal surface open — the entity
// list, the table, the guidance banner, the proximity tool — no control that takes the keyboard's
// focus is ENTIRELY hidden under it, or under anything else the page draws.
//
// WHY. Below 1200 px a surface sits over the map without shifting it. Measured before this spec: the
// fullscreen button took the focus under the entity list, the scale under the table, the compass
// under the « stop guidance » button — a keyboard user tabbing there no longer saw where they were.
// No axe rule plays this, and the 112 scans judge one surface at a time, never what it covers.
//
// HOW. The whole Tab sequence of the page is walked, once round. At each stop, a 3 × 3 grid of
// points inside the focused box is hit-tested (`elementFromPoint`): the stop is hidden when every
// point that lies in the viewport lands on an element that is neither the stop, nor inside it,
// nor one of its ancestors. A partly covered stop passes — that is the criterion's minimum.
// A stop out of the viewport is not judged: the browser scrolls a focused element into view.

import { test, expect } from "./helpers/test.js";
import type { Page } from "@playwright/test";
import { baseURL } from "./helpers/base-url.js";
import { HERE, SURFACES, boot, type Surface } from "./helpers/surfaces.js";
import { waitAnimationsSettled } from "./helpers/axe-config.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { surfaceBench } from "./helpers/reference-profile.js";
import { openPane, toolOptions } from "./helpers/shell.js";

/** `window` with the set of stops the Tab walk has already met. */
type WalkWindow = Window & typeof globalThis & { __glTabSeen?: WeakSet<Element> };

/** What the shared surfaces read of the bench profile: its layers, and a place inside it. */
const BENCH = surfaceBench();

/** The shared surface of that name. */
function surfaceNamed(name: string): Surface {
    const found = SURFACES.find((s) => s.name === name);
    if (!found) throw new Error(`surface ${name}`);
    return found;
}

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    permissions: ["geolocation"],
    geolocation: HERE,
});

/**
 * What is wrong with the bars around the map: a part over another, past the window, or a button
 * cut by the end of its row — one that does not fit belongs to the « More » list.
 */
function barFaults(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const parts: Record<string, string> = {
            title: ".gl-shell__title",
            tabs: ".gl-shell__nav",
            actions: ".gl-shell__actions",
            search: ".gl-geocoding-field",
            pane: ".gl-shell__pane--left",
        };
        const boxes: [string, DOMRect][] = [];
        const add = (name: string, el: Element | null): void => {
            const r = el?.getBoundingClientRect();
            if (r && r.width > 0 && r.height > 0) boxes.push([name, r]);
        };
        for (const [name, selector] of Object.entries(parts)) {
            add(name, document.querySelector(selector));
        }
        const cut: string[] = [];
        for (const button of document.querySelectorAll(".gl-shell__strip-row > button")) {
            const name = `« ${button.textContent?.trim()} »`;
            const row = (button.parentElement as Element).getBoundingClientRect();
            const r = button.getBoundingClientRect();
            if (r.width > 0 && (r.left < row.left - 1 || r.right > row.right + 1)) {
                cut.push(`${name} cut by its row`);
            }
            if (button.closest(".gl-shell__ribbon")) add(name, button);
        }
        // The map's own corner controls (compass…) are focus stops too.
        document
            .querySelectorAll(".maplibregl-ctrl-top-right .maplibregl-ctrl")
            .forEach((control, k) => add(`corner-${k}`, control));
        const out = [...cut];
        for (let i = 0; i < boxes.length; i++) {
            const [n, r] = boxes[i] as [string, DOMRect];
            if (r.left < -1 || r.right > innerWidth + 1) out.push(`${n} past the window`);
            for (let j = i + 1; j < boxes.length; j++) {
                const [m, q] = boxes[j] as [string, DOMRect];
                const x = Math.min(r.right, q.right) - Math.max(r.left, q.left);
                const y = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
                // Half a pixel is a rounding, not a cover.
                if (x > 0.5 && y > 0.5)
                    out.push(`${n}/${m} ${Math.round(x)} × ${Math.round(y)} px`);
            }
        }
        return out;
    });
}

/** The non-modal surfaces that open over the map, and the widths where they were seen to cover. */
const CASES = [
    { surface: "map-access-list", widths: [1440, 1024, 900, 800] },
    { surface: "table", widths: [1440, 1024] },
    { surface: "navigation", widths: [1440, 1024] },
    { surface: "proximity", widths: [1440, 1024] },
];

/** Upper bound of the walk; the page has fewer stops, the walk stops when it comes round. */
const MAX_STOPS = 200;

/** Where the focus stands, and whether it is entirely hidden. */
function readStop(
    page: Page
): Promise<{ key: string; again: boolean; hiddenBy: string | null } | null> {
    return page.evaluate(() => {
        const a = document.activeElement;
        if (!a || a === document.body) return null;
        const r = a.getBoundingClientRect();
        const label = (a.getAttribute("aria-label") ?? a.textContent ?? "").trim().slice(0, 40);
        const key = `${a.tagName.toLowerCase()}${a.id ? `#${a.id}` : ""} «${label}»`;
        // The walk has come round when an ELEMENT comes back — two stops may share a label.
        const w = window as WalkWindow;
        const seen = (w.__glTabSeen ??= new WeakSet<Element>());
        const again = seen.has(a);
        seen.add(a);
        let hiddenBy: string | null = null;
        let inView = 0;
        let covered = 0;
        for (const fx of [0.2, 0.5, 0.8]) {
            for (const fy of [0.2, 0.5, 0.8]) {
                const x = r.left + r.width * fx;
                const y = r.top + r.height * fy;
                if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
                inView++;
                const top = document.elementFromPoint(x, y);
                if (top && top !== a && !a.contains(top) && !top.contains(a)) {
                    covered++;
                    hiddenBy = `${top.tagName.toLowerCase()}.${[...top.classList].slice(0, 2).join(".")}`;
                }
            }
        }
        return { key, again, hiddenBy: inView > 0 && covered === inView ? hiddenBy : null };
    });
}

/**
 * Waits until the focused element stands still. A row may scroll SMOOTHLY to bring a focused
 * button into view: read at once, the stop is still where the scroll started.
 */
function focusStandsStill(page: Page): Promise<void> {
    return page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                const until = performance.now() + 2000;
                let last = "";
                let same = 0;
                const tick = () => {
                    const r = document.activeElement?.getBoundingClientRect();
                    const now = r ? `${r.left}|${r.top}` : "";
                    same = now === last ? same + 1 : 0;
                    last = now;
                    if (same >= 5 || performance.now() > until) resolve();
                    else requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            })
    );
}

for (const { surface, widths } of CASES) {
    for (const width of widths) {
        test(`[a11y][focus-obscured] ${surface} at ${width} px: no focused control is entirely hidden`, async ({
            page,
        }) => {
            test.setTimeout(120_000);
            await page.setViewportSize({ width, height: 900 });
            const def = SURFACES.find((s) => s.name === surface);
            expect(def, `surface ${surface}`).toBeDefined();
            await boot(page, BENCH);
            await def?.open(page, BENCH);
            await waitAnimationsSettled(page);

            // From the top of the document, once round the Tab sequence.
            await page.evaluate(() => {
                (document.activeElement as HTMLElement | null)?.blur();
                window.getSelection()?.removeAllRanges();
            });
            const hidden: string[] = [];
            let stops = 0;
            for (let i = 0; i < MAX_STOPS; i++) {
                await page.keyboard.press("Tab");
                const stop = await readStop(page);
                if (!stop) continue;
                if (stop.again) break;
                stops++;
                if (!stop.hiddenBy) continue;
                // Hidden at once: judged again where the stop comes to rest.
                await focusStandsStill(page);
                const rested = await readStop(page);
                if (rested?.hiddenBy) hidden.push(`${stop.key} under ${rested.hiddenBy}`);
            }
            // A walk that met fewer than a handful of stops judged nothing.
            expect(stops, `${surface}: the Tab walk met no stop`).toBeGreaterThan(5);
            expect(hidden, `${surface} at ${width} px: focused yet entirely hidden`).toEqual([]);
        });
    }
}

// The credits unfold UPWARDS when one of their links takes the focus, on as many lines as they need:
// whether a link lands under a toast depends on the font. Every link is judged here, under a stack
// tall enough to cover them all.
test("[a11y][focus-obscured] credits at 1024 px: a toast leaves the link that takes the focus", async ({
    page,
}) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await boot(page, BENCH);
    // Lower than its usual place, over the line of the credits itself. Not `!important`: the place
    // the toasts choose is written inline, and must win.
    await page.evaluate(() => {
        const sheet = new CSSStyleSheet();
        const stack = "body .gl-notifications.gl-notifications.gl-notifications.gl-notifications";
        sheet.replaceSync(`${stack} { bottom: 110px; transition: none; }`);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    });
    await expect(page.locator(".gl-toast").first()).toBeVisible();
    const links = page.locator(".maplibregl-ctrl-attrib a");
    const count = await links.count();
    expect(count, "no credit link to judge").toBeGreaterThan(0);
    // A focus given by script after a key is a keyboard's focus for the browser.
    await page.keyboard.press("Tab");
    const hidden: string[] = [];
    for (let i = 0; i < count; i++) {
        await links.nth(i).focus();
        await focusStandsStill(page);
        const stop = await readStop(page);
        if (stop?.hiddenBy) hidden.push(`${stop.key} under ${stop.hiddenBy}`);
    }
    expect(hidden, "credit links focused yet entirely hidden").toEqual([]);
});

// The print area's instruction is read before the area is drawn: the address search and the tabs,
// drawn in the same bands, may not sit on it, nor it on them.
for (const width of [1440, 1024]) {
    test(`[a11y][focus-obscured] print area instruction at ${width} px: whole and clear of the bars`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        await openPane(page, "print.panel");
        await page.locator(".gl-print-area").click();
        await expect(page.locator(".gl-emprise-overlay")).toBeVisible({ timeout: 15_000 });
        await expect(toolOptions(page).locator(".gl-shell__value")).toBeVisible();
        await waitAnimationsSettled(page);
        expect(await barFaults(page), `bars at ${width} px, the area tool running`).toEqual([]);
        // The instruction itself is not cut: it is the only one the user gets.
        const cut = await toolOptions(page)
            .locator(".gl-shell__value")
            .evaluate((text) => {
                const row = (text.parentElement as Element).getBoundingClientRect();
                const own = text.getBoundingClientRect();
                return own.left < row.left - 1 || own.right > row.right + 1;
            });
        expect(cut, `the instruction is cut at ${width} px`).toBe(false);
    });
}

// The options of a tool stand in the pane on the left, under the header and the ribbon that holds the
// address search. Measured on the bar that came before: at 1024 px the search covered the first
// 87 px — the start of the instruction.
for (const width of [1440, 1280, 1024, 800]) {
    test(`[a11y][focus-obscured] tool options at ${width} px: clear of the address search`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        await surfaceNamed("isochrone").open(page, BENCH);
        await expect(toolOptions(page)).toBeVisible({ timeout: 15_000 });
        await waitAnimationsSettled(page);
        expect(await barFaults(page), `tool options at ${width} px`).toEqual([]);
    });
}

// The title, the tabs and the buttons share the header; the search and the functions, the ribbon.
// Measured on the bars that came before them: the search covered 98 px of the theme bar at 1024
// and 210 px at 800, and a theme, focused, was entirely hidden at 900 px and below.
for (const width of [1280, 1024, 900, 800]) {
    test(`[a11y][focus-obscured] header and ribbon at ${width} px: every button seen when focused`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        const buttons = page.locator(
            ".gl-shell__header button:visible, .gl-shell__ribbon button:visible"
        );
        await expect(buttons.first()).toBeVisible({ timeout: 15_000 });
        await waitAnimationsSettled(page);
        const covered: string[] = [];
        for (const button of await buttons.all()) {
            await button.focus();
            await focusStandsStill(page);
            const hit = await readStop(page);
            if (hit?.hiddenBy) covered.push(`${hit.key} under ${hit.hiddenBy}`);
        }
        expect(covered, `buttons hidden when focused at ${width} px`).toEqual([]);
        expect(await barFaults(page), `bars at ${width} px`).toEqual([]);
    });
}

// The bars stay clear of one another, and inside the window, with a surface open; and a turned
// map keeps its compass clear of them all.
for (const { width, surface } of [
    { width: 1440, surface: null },
    { width: 1040, surface: "proximity" },
    { width: 1040, surface: null },
    { width: 800, surface: "map-access-list" },
]) {
    test(`[a11y][focus-obscured] bars at ${width} px${surface ? `, ${surface} open` : ""}: clear of one another and of the compass`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        if (surface) {
            await surfaceNamed(surface).open(page, BENCH);
        }
        // Turned, the map shows its compass in the top-right corner: a focus stop too.
        await page.evaluate(() =>
            (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ bearing: 30 })
        );
        await expect(page.locator(".gl-map-compass")).toBeVisible();
        await waitAnimationsSettled(page);
        expect(await barFaults(page), `bars at ${width} px`).toEqual([]);
    });
}

// During a guidance session the host strips its chrome, the open pane included. Measured before
// the fix at 1440 px: the map's right corners kept the room of a panel that was no longer drawn, so
// the compass sat under « stop guidance », half covered — which the walk above accepts, a partly
// covered stop being the criterion's minimum.
for (const { width, height, hasPane } of [
    { width: 1440, height: 900, hasPane: false },
    { width: 1440, height: 900, hasPane: true },
    { width: 412, height: 839, hasPane: false },
]) {
    test(`[a11y][focus-obscured] guidance at ${width} px${hasPane ? ", a pane open" : ""}: the compass is whole and reachable`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height });
        await boot(page, BENCH);
        if (hasPane) {
            await openPane(page, "legend.panel", "legend");
            await expect(page.locator(".gl-shell__pane--left")).toBeVisible();
        }
        await surfaceNamed("navigation").open(page, BENCH);
        // Turned, the map shows its compass.
        await page.evaluate(() =>
            (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ bearing: 30 })
        );
        const compass = page.locator(".gl-map-compass__button");
        await expect(compass).toBeVisible();
        await waitAnimationsSettled(page);

        const seen = await page.evaluate(() => {
            const box = (s: string) =>
                (document.querySelector(s) as Element).getBoundingClientRect();
            const c = box(".gl-map-compass");
            const stop = box(".gl-nav-controls__stop");
            const map = box("#geoleaf-map");
            const x = Math.min(c.right, stop.right) - Math.max(c.left, stop.left);
            const y = Math.min(c.bottom, stop.bottom) - Math.max(c.top, stop.top);
            return {
                overlap: x > 0 && y > 0 ? `${Math.round(x)} × ${Math.round(y)} px` : null,
                fromRight: Math.round(map.right - c.right),
            };
        });
        expect(seen.overlap, "the compass under « stop guidance »").toBeNull();
        // The engine's own margin: nothing is reserved for a pane that is not drawn.
        expect(seen.fromRight, "space kept right of the compass").toBeLessThanOrEqual(12);
        await compass.focus();
        await expect(compass).toBeFocused();
        await compass.click({ timeout: 5000 });
    });
}
