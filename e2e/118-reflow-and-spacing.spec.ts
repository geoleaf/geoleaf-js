// Every interface surface, OPENED, under the four stresses of WCAG that no axe rule plays:
//   - 1.4.10 reflow — 320 × 256 CSS px, the width of a 1280 px screen zoomed to 400 %: nothing
//     scrolls sideways, nothing runs off the screen;
//   - 1.4.4 resize text — 720 × 450 CSS px, a 1440 × 900 screen zoomed to 200 %: no control and no
//     text is lost;
//   - 1.4.12 text spacing — the criterion's own spacings laid over the page: no text that fitted
//     before is cut after;
//   - 2.5.8 target size — the full rule: a target under 24 px passes only if a 24 px circle on
//     its centre touches no other target and no other small target's circle.
//
// WHY. The axe scans of `112` run at 1440 and 412 px with the page's own spacing. A panel whose
// fixed width overflows a 320 px window, or a label clipped by `overflow: hidden` once letters are
// spread, passes every one of them. axe's `target-size` rule is on, but it leaves "incomplete"
// what it cannot judge (overlapped targets) — and a freeze at zero says nothing about those.
//
// HOW. Zoom is played by the CSS viewport the zoomed screen leaves, which is what the browser's
// page zoom produces (text-only zoom is not required where page zoom works). Spacing is a sheet
// adopted by the document — the page's CSP refuses an injected `<style>`. What is judged under
// spacing is the DIFFERENCE with the same page unspaced: a label truncated by design before the
// stress is not this criterion's defect.
//
// EXEMPT. A box scrolling sideways around a `<table>` (the offline panel's layer list), and the
// table panel, toolbar included — a data table, and the toolbar kept in view while it is read,
// are the two-dimensional content 1.4.10 sets aside. The map canvas is never a scanned root.

import { test, expect } from "./helpers/test.js";
import type { Page } from "@playwright/test";
import { baseURL } from "./helpers/base-url.js";
import { HERE, SURFACES, boot } from "./helpers/surfaces.js";
import { waitAnimationsSettled } from "./helpers/axe-config.js";
import { surfaceBench } from "./helpers/reference-profile.js";

/** What the shared surfaces read of the bench profile: its layers, and a place inside it. */
const BENCH = surfaceBench();

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    permissions: ["geolocation"],
    geolocation: HERE,
});

/** Surfaces whose content is a data table with its toolbar: sideways scrolling is theirs. */
const TWO_DIMENSIONAL = new Set(["table"]);

/** Surfaces whose small targets are judged by the full 2.5.8 rule. */
const TARGET_SURFACES = new Set([
    "layer-manager",
    "legend",
    "measure-options",
    "shell",
    "theme-selector",
]);

const SPACING_CSS = `
* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
p { margin-bottom: 2em !important; }
`;

/**
 * Measures, inside the surface's root: what runs off the viewport with no way to scroll to it,
 * what text is cut by a clipping ancestor, and whether the document itself scrolls sideways.
 * Each element is described by a stable key, so two measures of one page can be compared.
 */
function measure(page: Page, root: string) {
    return page.evaluate((sel) => {
        const host = document.querySelector(sel);
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const doc = document.scrollingElement ?? document.documentElement;
        const key = (el: Element) => {
            const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/)[0] : "";
            const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 32);
            return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""} « ${text} »`;
        };
        const visible = (el: Element) => {
            // Withdrawn on purpose: a collapsed section (`inert`), a hidden or aria-hidden branch.
            if (el.closest('[inert], [hidden], [aria-hidden="true"]')) return false;
            const r = el.getBoundingClientRect();
            // Visually hidden for screen readers only (`gl-sr-only` and its kin: a 1 px box).
            if (r.width <= 2 && r.height <= 2) return false;
            if (r.width < 1 || r.height < 1) return false;
            const cs = getComputedStyle(el);
            return cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0";
        };
        const ownText = (el: Element) =>
            [...el.childNodes].some(
                (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== ""
            );
        const scrolls = (v: string) => v === "auto" || v === "scroll";
        const clips = (v: string) => v === "hidden" || v === "clip";
        const CONTROL =
            'button, a[href], input:not([type="hidden"]), select, textarea, summary, ' +
            '[role="button"], [role="checkbox"], [role="switch"], [role="tab"], ' +
            '[role="menuitem"], [role="option"], [role="radio"], [role="slider"]';

        const lost: string[] = [];
        const cut: string[] = [];
        const sideways: string[] = [];
        if (!host) return { found: false, docSideways: 0, lost, cut, sideways };

        for (const el of [host, ...host.querySelectorAll("*")]) {
            if (!visible(el)) continue;
            const r = el.getBoundingClientRect();
            const isControl = el.matches(CONTROL);

            // Climb the ancestors: a scroll container makes overflow on its axis reachable;
            // a clipping one makes it lost.
            let reachX = false;
            let reachY = false;
            let clipped = false;
            // Up to the body, not the surface's root: the root often sits in a sheet body that
            // scrolls. The body and the root element are the viewport, judged below.
            // An absolutely positioned box escapes the overflow of every ancestor up to its
            // containing block (the nearest positioned one); a fixed box escapes them all.
            let placing = getComputedStyle(el).position;
            for (
                let a = el.parentElement;
                a && a !== document.body && a !== document.documentElement;
                a = a.parentElement
            ) {
                const cs = getComputedStyle(a);
                if (placing === "fixed") break;
                if (placing === "absolute" && cs.position === "static") continue;
                placing = cs.position;
                const ar = a.getBoundingClientRect();
                const outX = r.left < ar.left - 1 || r.right > ar.right + 1;
                const outY = r.top < ar.top - 1 || r.bottom > ar.bottom + 1;
                if (!reachX && outX) {
                    if (scrolls(cs.overflowX)) {
                        reachX = true;
                        // A box that scrolls sideways around a data table is the table's room.
                        const wide = a.scrollWidth > a.clientWidth + 1;
                        if (a !== doc && wide && !a.querySelector("table")) sideways.push(key(a));
                    } else if (clips(cs.overflowX)) clipped = true;
                }
                if (!reachY && outY) {
                    if (scrolls(cs.overflowY)) reachY = true;
                    else if (clips(cs.overflowY)) clipped = true;
                }
            }
            // The element's own box: text wider or taller than a box that hides its overflow.
            const own = getComputedStyle(el);
            if (
                ownText(el) &&
                ((clips(own.overflowX) && el.scrollWidth > el.clientWidth + 1) ||
                    (clips(own.overflowY) && el.scrollHeight > el.clientHeight + 1))
            ) {
                const label = el.getAttribute("title") ?? el.getAttribute("aria-label") ?? "";
                const full = (el.textContent ?? "").trim();
                // An ellipsis whose full text is given by the title or the name loses nothing.
                if (!(own.textOverflow === "ellipsis" && label.trim() === full)) cut.push(key(el));
            } else if (clipped && (ownText(el) || isControl)) {
                cut.push(key(el));
            }
            // Off the viewport, with no scroll container to bring it back.
            const offX = r.right > vw + 1 || r.left < -1;
            const offY = r.bottom > vh + 1 || r.top < -1;
            if ((isControl || ownText(el)) && ((offX && !reachX) || (offY && !reachY))) {
                if (!clipped) lost.push(key(el));
            }
        }
        return {
            found: true,
            docSideways: doc.scrollWidth - doc.clientWidth,
            lost: [...new Set(lost)],
            cut: [...new Set(cut)],
            sideways: [...new Set(sideways)],
        };
    }, root);
}

/**
 * The 2.5.8 rule, in full: targets under 24 × 24 whose 24 px circle meets another target or
 * another small target's circle. A checkbox counts with its label, which takes the same click.
 */
function smallTargets(page: Page, root: string) {
    return page.evaluate((sel) => {
        /** A control, the label that takes the same click, and the box the two cover. */
        interface Target {
            el: Element;
            label: HTMLLabelElement | null;
            r: DOMRect;
            key: string;
        }
        const host = document.querySelector(sel);
        if (!host) return [];
        const CONTROL =
            'button, a[href], input:not([type="hidden"]), select, textarea, summary, ' +
            '[role="button"], [role="checkbox"], [role="switch"], [role="tab"], ' +
            '[role="menuitem"], [role="option"], [role="radio"], [role="slider"]';
        const targets = [...host.querySelectorAll(CONTROL)]
            .filter((el) => {
                if (el.closest('[inert], [hidden], [aria-hidden="true"]')) return false;
                const r = el.getBoundingClientRect();
                const cs = getComputedStyle(el);
                return r.width >= 1 && r.height >= 1 && cs.visibility !== "hidden";
            })
            .map((el): Target => {
                let r = el.getBoundingClientRect();
                const label = el instanceof HTMLInputElement ? (el.labels?.[0] ?? null) : null;
                if (label) {
                    const l = label.getBoundingClientRect();
                    const left = Math.min(r.left, l.left);
                    const top = Math.min(r.top, l.top);
                    r = new DOMRect(
                        left,
                        top,
                        Math.max(r.right, l.right) - left,
                        Math.max(r.bottom, l.bottom) - top
                    );
                }
                const cls =
                    typeof el.className === "string" ? el.className.trim().split(/\s+/)[0] : "";
                const name =
                    el.getAttribute("aria-label") ?? (el.textContent ?? "").trim().slice(0, 24);
                return { el, label, r, key: `${el.tagName.toLowerCase()}.${cls} « ${name} »` };
            });
        const related = (a: Target, b: Target) =>
            a.el.contains(b.el) ||
            b.el.contains(a.el) ||
            a.label === b.el ||
            b.label === a.el ||
            (a.label !== null && a.label === b.label);
        /** Distance from a point to a rectangle. */
        const dist = (x: number, y: number, r: DOMRect) =>
            Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
        const small = targets.filter((t) => t.r.width < 24 - 0.5 || t.r.height < 24 - 0.5);
        const failing: string[] = [];
        for (const s of small) {
            const cx = s.r.left + s.r.width / 2;
            const cy = s.r.top + s.r.height / 2;
            for (const o of targets) {
                if (o === s || related(s, o)) continue;
                const oSmall = small.includes(o);
                const ox = o.r.left + o.r.width / 2;
                const oy = o.r.top + o.r.height / 2;
                const meets = oSmall
                    ? Math.hypot(cx - ox, cy - oy) < 24 - 0.5
                    : dist(cx, cy, o.r) < 12 - 0.5;
                if (meets) {
                    failing.push(
                        `${s.key} ${Math.round(s.r.width)}×${Math.round(s.r.height)} ↔ ${o.key}`
                    );
                    break;
                }
            }
        }
        return failing;
    }, root);
}

/**
 * Lays the criterion's spacings over the document (adopted sheet: the CSP refuses `<style>`).
 */
async function spaceText(page: Page): Promise<void> {
    await page.evaluate((css) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }, SPACING_CSS);
    // Two frames: the layout of the spaced text is settled before it is read.
    await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    );
}

/**
 * Resizes the viewport. A surface may have put the page in fullscreen (the navigation banner
 * does): the browser refuses to resize a fullscreen window, so it is left first.
 */
async function resize(page: Page, size: { width: number; height: number }): Promise<void> {
    await page.evaluate(async () => {
        if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    });
    await page.setViewportSize(size);
    await settle(page);
}

/** A small layout settle after a viewport change (panels re-measure on `resize`). */
async function settle(page: Page): Promise<void> {
    await page.evaluate(
        () => new Promise((r) => setTimeout(() => requestAnimationFrame(() => r(undefined)), 150))
    );
    // A sheet still sliding in is measured where it will not stay.
    await waitAnimationsSettled(page);
}

test.describe("[a11y][reflow] narrow layout — 400 % and 200 % zoom, text spacing", () => {
    test.use({ viewport: { width: 320, height: 256 } });
    for (const surface of SURFACES) {
        if (surface.only === "desktop") continue;
        test(`${surface.name} — reflows at 320 px, holds at 200 %, survives spacing`, async ({
            page,
        }) => {
            test.setTimeout(90_000);
            await boot(page, BENCH);
            await surface.open(page, BENCH);
            await settle(page);

            const at320 = await measure(page, surface.root);
            expect(at320.found, `${surface.name}: root not found`).toBe(true);
            expect
                .soft(at320.docSideways, `${surface.name} @320: the page scrolls sideways`)
                .toBe(0);
            expect.soft(at320.lost, `${surface.name} @320: off-screen, unreachable`).toEqual([]);
            expect.soft(at320.cut, `${surface.name} @320: text or control cut`).toEqual([]);
            if (!TWO_DIMENSIONAL.has(surface.name)) {
                expect.soft(at320.sideways, `${surface.name} @320: scrolls sideways`).toEqual([]);
            }

            await resize(page, { width: 720, height: 450 });
            const at200 = await measure(page, surface.root);
            expect.soft(at200.lost, `${surface.name} @200 %: off-screen, unreachable`).toEqual([]);
            expect.soft(at200.cut, `${surface.name} @200 %: text cut`).toEqual([]);

            await resize(page, { width: 412, height: 839 });
            const before = await measure(page, surface.root);
            await spaceText(page);
            const after = await measure(page, surface.root);
            const newlyCut = after.cut.filter((k) => !before.cut.includes(k));
            const newlyLost = after.lost.filter((k) => !before.lost.includes(k));
            expect.soft(newlyCut, `${surface.name} spacing @412: text cut`).toEqual([]);
            expect.soft(newlyLost, `${surface.name} spacing @412: control lost`).toEqual([]);
        });
    }
});

// The title of a phone has two lines: too long, it overflows in height and never in width. Letters
// are spread so that the verdict does not hang on the fonts of the machine.
test.describe("[a11y][reflow] title of a phone, wide font", () => {
    test.use({ viewport: { width: 412, height: 839 } });
    test("a title too long for its two lines keeps the theme alone, whole", async ({ page }) => {
        await boot(page, BENCH);
        const name = page.locator('[data-gl-function="shell.title"] .gl-shell__name');
        const whole = (await name.textContent()) ?? "";
        expect(whole, "with room, the title says the profile and the theme").toContain(", ");
        await page.evaluate(() => {
            const sheet = new CSSStyleSheet();
            sheet.replaceSync(".gl-shell__title .gl-shell__name { letter-spacing: 0.2em; }");
            document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
        });
        await resize(page, { width: 320, height: 568 });
        await expect(name).toHaveText(whole.slice(whole.indexOf(", ") + 2));
        const hidden = await name.evaluate((el) => el.scrollHeight - el.clientHeight);
        expect(hidden, "the theme is cut").toBeLessThanOrEqual(1);
    });
});

test.describe("[a11y][reflow] desktop — text spacing and target size", () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    for (const surface of SURFACES) {
        if (surface.only === "phone") continue;
        test(`${surface.name} — survives spacing, small targets spaced`, async ({ page }) => {
            test.setTimeout(90_000);
            await boot(page, BENCH);
            await surface.open(page, BENCH);
            await settle(page);

            if (TARGET_SURFACES.has(surface.name)) {
                expect
                    .soft(await smallTargets(page, surface.root), `${surface.name}: 2.5.8`)
                    .toEqual([]);
            }
            const before = await measure(page, surface.root);
            expect(before.found, `${surface.name}: root not found`).toBe(true);
            await spaceText(page);
            const after = await measure(page, surface.root);
            const newlyCut = after.cut.filter((k) => !before.cut.includes(k));
            const newlyLost = after.lost.filter((k) => !before.lost.includes(k));
            expect.soft(newlyCut, `${surface.name} spacing @1440: text cut`).toEqual([]);
            expect.soft(newlyLost, `${surface.name} spacing @1440: control lost`).toEqual([]);
        });
    }
});
