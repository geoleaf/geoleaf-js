// WCAG 2.4.11 Focus Not Obscured (Minimum), RGAA 10.7: with a non-modal surface open — the entity
// list, the table, the guidance banner, the proximity bar — no control that takes the keyboard's
// focus is ENTIRELY hidden under it, or under anything else the page draws.
//
// WHY. Every surface here sits over the map without shifting it. Measured before this spec: the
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

/** The non-modal surfaces that open over the map, and the widths where they were seen to cover. */
const CASES = [
    { surface: "map-access-list", widths: [1440, 1024, 900, 800] },
    { surface: "table", widths: [1440, 1024] },
    { surface: "navigation", widths: [1440, 1024] },
    { surface: "proximity-bar", widths: [1440, 1024] },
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
 * Waits until the focused element stands still. Past its compact threshold the theme bar
 * scrolls SMOOTHLY to bring a focused theme into view: read at once, the stop is still where
 * the scroll started.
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

// The print extent's instruction is read before the area is drawn: no theme bar may sit on it.
// From 769 to 1024 px the secondary bar drops to a second row (top 60 px) — measured before the
// fix, it covered the instruction (top 56 px) over most of its width.
for (const width of [1440, 1024]) {
    test(`[a11y][focus-obscured] print extent instruction at ${width} px: clear of the theme bars`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        await page.evaluate(() =>
            (document.querySelector('[data-gl-toolbar-action="print"]') as HTMLElement).click()
        );
        await expect(page.locator(".gl-emprise-hint")).toBeVisible({ timeout: 15_000 });
        await waitAnimationsSettled(page);
        const overlaps = await page.evaluate(() => {
            const hint = (
                document.querySelector(".gl-emprise-hint") as Element
            ).getBoundingClientRect();
            return ["#gl-theme-primary-container", "#gl-theme-secondary-container"].flatMap(
                (sel) => {
                    const bar = document.querySelector(sel)?.getBoundingClientRect();
                    if (!bar || bar.width === 0 || bar.height === 0) return [];
                    const x = Math.min(hint.right, bar.right) - Math.max(hint.left, bar.left);
                    const y = Math.min(hint.bottom, bar.bottom) - Math.max(hint.top, bar.top);
                    return x > 0 && y > 0
                        ? [`${sel} (${Math.round(x)} × ${Math.round(y)} px)`]
                        : [];
                }
            );
        });
        expect(overlaps, `print instruction under a theme bar at ${width} px`).toEqual([]);
    });
}

// The proximity bar's instruction is read before the point is placed: the address search, drawn
// top left in the same band, may not sit on it. Measured before the fix at 1024 px, the search
// covered the bar's first 87 px — the start of the instruction — and the bar was centred under
// it at every width from 769 to about 1210 px.
for (const width of [1440, 1280, 1024, 800]) {
    test(`[a11y][focus-obscured] proximity bar at ${width} px: clear of the address search`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        await surfaceNamed("proximity-bar").open(page, BENCH);
        await expect(page.locator(".gl-proximity-bar")).toBeVisible({ timeout: 15_000 });
        await waitAnimationsSettled(page);
        const overlap = await page.evaluate(() => {
            const bar = document.querySelector(".gl-proximity-bar")?.getBoundingClientRect();
            const pill = document.querySelector(".gl-geocoding-ctrl")?.getBoundingClientRect();
            if (!bar || !pill || pill.width === 0) return "no address search drawn";
            const x = Math.min(bar.right, pill.right) - Math.max(bar.left, pill.left);
            const y = Math.min(bar.bottom, pill.bottom) - Math.max(bar.top, pill.top);
            return x > 0 && y > 0 ? `${Math.round(x)} × ${Math.round(y)} px` : null;
        });
        expect(overlap, `proximity bar under the address search at ${width} px`).toBeNull();
    });
}

// The theme bar is centred; the address search sits top left. From 769 to 1439 px they shared one
// row: measured before the fix, the search covered 98 px of the bar at 1024 and 210 px at 800,
// and « Administratif », focused, was entirely hidden at 900 px and below. The bar now drops
// under the search's row — no theme button under it, focused or not.
for (const width of [1280, 1024, 900, 800]) {
    test(`[a11y][focus-obscured] theme bar at ${width} px: clear of the address search`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        const buttons = page.locator("#gl-theme-primary-container button");
        await expect(buttons.first()).toBeVisible({ timeout: 15_000 });
        await waitAnimationsSettled(page);
        const covered: string[] = [];
        for (const button of await buttons.all()) {
            await button.focus();
            await focusStandsStill(page);
            const hit = await readStop(page);
            if (hit?.hiddenBy) covered.push(`${hit.key} under ${hit.hiddenBy}`);
        }
        const overlap = await page.evaluate(() => {
            const bar = document
                .querySelector("#gl-theme-primary-container")
                ?.getBoundingClientRect();
            const pill = document.querySelector(".gl-geocoding-ctrl")?.getBoundingClientRect();
            if (!bar || !pill || pill.width === 0) return "no address search drawn";
            const x = Math.min(bar.right, pill.right) - Math.max(bar.left, pill.left);
            const y = Math.min(bar.bottom, pill.bottom) - Math.max(bar.top, pill.top);
            return x > 0 && y > 0 ? `${Math.round(x)} × ${Math.round(y)} px` : null;
        });
        expect(covered, `theme buttons hidden when focused at ${width} px`).toEqual([]);
        expect(overlap, `theme bar under the address search at ${width} px`).toBeNull();
    });
}

// The bars laid out at the top of the map stay clear of one another, and inside the map, with a
// surface open. Measured before the fix: at 1040 px with the proximity bar open, the two theme
// bars overlapped by 7 px (they did at rest from 1025 to 1055 px); at 800 px with the entity list
// open, the primary bar ran 30 px over the list and 38 px past the map's right edge; bounded to
// the map, it still covered the compass of a turned map by 34 × 31 px.
for (const { width, surface } of [
    { width: 1440, surface: null },
    { width: 1040, surface: "proximity-bar" },
    { width: 1040, surface: null },
    { width: 800, surface: "map-access-list" },
]) {
    test(`[a11y][focus-obscured] top bars at ${width} px${surface ? `, ${surface} open` : ""}: clear of one another`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        if (surface) {
            await surfaceNamed(surface).open(page, BENCH);
        }
        await expect(page.locator("#gl-theme-primary-container button").first()).toBeVisible({
            timeout: 15_000,
        });
        // Turned, the map shows its compass in the top-right corner: a focus stop the bars must
        // leave clear too.
        await page.evaluate(() =>
            (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ bearing: 30 })
        );
        await expect(page.locator(".gl-map-compass")).toBeVisible();
        await waitAnimationsSettled(page);
        const faults = await page.evaluate(() => {
            const sel: Record<string, string> = {
                search: ".gl-geocoding-ctrl",
                primary: "#gl-theme-primary-container",
                secondary: "#gl-theme-secondary-container > *",
                proximity: ".gl-proximity-bar.gl-is-visible",
                list: ".gl-map-access",
            };
            const map = (document.querySelector("#geoleaf-map") as Element).getBoundingClientRect();
            const boxes: [string, DOMRect][] = [];
            for (const [name, s] of Object.entries(sel)) {
                const r = document.querySelector(s)?.getBoundingClientRect();
                if (r && r.width > 0 && r.height > 0) boxes.push([name, r]);
            }
            // The map's own corner controls (compass, fullscreen…) are focus stops too: a centred
            // bar wide enough to reach the right edge covered the compass at 800 px.
            document
                .querySelectorAll(".maplibregl-ctrl-top-right .maplibregl-ctrl")
                .forEach((c, k) => {
                    const r = c.getBoundingClientRect();
                    if (r.width > 0 && r.height > 0) boxes.push([`corner-${k}`, r]);
                });
            const out: string[] = [];
            for (let i = 0; i < boxes.length; i++) {
                const [n, r] = boxes[i] as [string, DOMRect];
                if (r.left < map.left - 1 || r.right > map.right + 1) out.push(`${n} past the map`);
                for (let j = i + 1; j < boxes.length; j++) {
                    const [m, q] = boxes[j] as [string, DOMRect];
                    const x = Math.min(r.right, q.right) - Math.max(r.left, q.left);
                    const y = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
                    if (x > 0 && y > 0)
                        out.push(`${n}/${m} ${Math.round(x)} × ${Math.round(y)} px`);
                }
            }
            return out;
        });
        expect(faults, `top bars at ${width} px`).toEqual([]);

        // Narrower than its themes, the primary bar scrolls: the theme reached by Tab is brought
        // whole into view. Measured before the fix: a theme of the former test-bench profile
        // stayed cut at the bar's edge (774 to 873 px in a bar ending at 798), the browser leaving
        // a half-visible stop as is.
        const themes = page.locator("#gl-theme-primary-container .gl-theme-btn");
        await themes.nth((await themes.count()) - 2).focus();
        await page.keyboard.press("Tab");
        await focusStandsStill(page);
        const clipped = await page.evaluate(() => {
            const a = document.activeElement as Element;
            const bar = (
                document.querySelector("#gl-theme-primary-container") as Element
            ).getBoundingClientRect();
            const r = a.getBoundingClientRect();
            return r.left < bar.left - 1 || r.right > bar.right + 1
                ? `${a.getAttribute("aria-label")}: ${Math.round(r.left)}–${Math.round(r.right)} in ${Math.round(bar.left)}–${Math.round(bar.right)}`
                : null;
        });
        expect(clipped, `last theme reached by Tab at ${width} px`).toBeNull();
    });
}

// During a guidance session the host strips its chrome, the right tab strip included. Measured
// before the fix at 1440 px: the map's right corners kept the strip's 35 px free (356 px with a
// tab open) although the strip was gone, so the compass sat under « stop guidance », half
// covered — which the walk above accepts, a partly covered stop being the criterion's minimum.
for (const { width, height, tab } of [
    { width: 1440, height: 900, tab: false },
    { width: 1440, height: 900, tab: true },
    { width: 412, height: 839, tab: false },
]) {
    test(`[a11y][focus-obscured] guidance at ${width} px${tab ? ", a panel tab open" : ""}: the compass is whole and reachable`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height });
        await boot(page, BENCH);
        if (tab) {
            await page.locator('#gl-right-panel [data-gl-rp-tab="legend"]').click();
            await expect(page.locator("#gl-right-panel.gl-has-active")).toBeVisible();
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
        // The engine's own margin: nothing is reserved for a strip that is not drawn.
        expect(seen.fromRight, "space kept right of the compass").toBeLessThanOrEqual(12);
        await compass.focus();
        await expect(compass).toBeFocused();
        await compass.click({ timeout: 5000 });
    });
}
