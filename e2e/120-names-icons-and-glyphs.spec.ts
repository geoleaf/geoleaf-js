// Every interface surface, OPENED, under three checks of the DOM that axe leaves aside:
//   - RGAA 11.1.3 — a visible field is labelled by something visible: a `<label>`, an
//     `aria-labelledby` towards a visible text, or a `title`. A field named by `aria-label` (or a
//     placeholder) alone has a label no sighted user can read;
//   - RGAA 1.2.4 — an `<svg>` inside a control that has a name is decoration, and is hidden from
//     assistive technologies (`aria-hidden="true"`); left in the tree it is an image with no
//     alternative;
//   - RGAA 13.5 and 8.7 — no emoji and no « >>> » in what is read out (a screen reader spells
//     « floppy disk », « greater than greater than greater than »), and no engine canvas exposed
//     under its default English name (« Map ») outside the main map;
//   - RGAA 8.2 — four forms of invalid HTML the Nu validator reported in the generated DOM, looked
//     for in the WHOLE document with each surface open: a combobox on a `type="search"` without
//     `list`, an `<a target>` without `href`, an `<img>` without `src`, an empty `<option>`
//     without `label`.
//
// WHY. axe passes all three: `select-name` is satisfied by `aria-label`, `svg-img-alt` only judges
// an svg that has `role="img"`, and no rule reads glyphs. Measured before this spec: four selects
// named by `aria-label` alone, decorative svgs in every toolbar, tab and sheet button, emojis in
// the offline window and the print footer, « Voir plus >>> » in the popup, and the print
// window's hidden map exposed as « Map ».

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

const VIEWPORTS: Record<"desktop" | "phone", Parameters<typeof test.use>[0]> = {
    desktop: { viewport: { width: 1440, height: 900 } },
    phone: { viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true },
};

/** The three verdicts inside a surface's root. */
function inspect(page: Page, root: string) {
    return page.evaluate((r) => {
        const scope = document.querySelector(r);
        if (!scope) return { missing: true, fields: [], icons: [], glyphs: [], invalid: [] };
        const hiddenFromAt = (el: Element) => el.closest('[aria-hidden="true"], [inert]') !== null;
        const seen = (el: Element) => {
            const box = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            return (
                box.width > 0 &&
                box.height > 0 &&
                s.visibility !== "hidden" &&
                el.closest(".gl-sr-only") === null
            );
        };
        const tag = (el: Element) =>
            `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${
                el.classList.length ? `.${[...el.classList].slice(0, 2).join(".")}` : ""
            }`;

        const fields: string[] = [];
        for (const f of scope.querySelectorAll("input, select, textarea")) {
            const input = f as HTMLInputElement;
            if (["hidden", "submit", "button", "reset", "image"].includes(input.type)) continue;
            if (!seen(f) || hiddenFromAt(f)) continue;
            const byLabel = [...(input.labels ?? [])].some(
                (l) => seen(l) && (l.textContent ?? "").trim() !== ""
            );
            const byIds = (f.getAttribute("aria-labelledby") ?? "")
                .split(/\s+/)
                .filter(Boolean)
                .map((id) => document.getElementById(id))
                .some((el) => el !== null && seen(el) && (el.textContent ?? "").trim() !== "");
            const byTitle = (f.getAttribute("title") ?? "").trim() !== "";
            if (!byLabel && !byIds && !byTitle) {
                fields.push(`${tag(f)} «${f.getAttribute("aria-label") ?? ""}»`);
            }
        }

        const icons: string[] = [];
        const controls =
            "button, a[href], [role=button], [role=tab], [role=menuitem], [role=switch], [role=option]";
        for (const svg of scope.querySelectorAll("svg")) {
            const control = svg.parentElement?.closest(controls);
            if (!control || hiddenFromAt(svg)) continue;
            const name =
                (control.getAttribute("aria-label") ?? "").trim() ||
                (control.textContent ?? "").trim();
            if (!name) continue; // a nameless control is another defect, judged by axe
            if (svg.getAttribute("role") === "img" && svg.getAttribute("aria-label")) continue;
            icons.push(`${tag(control)} «${name.slice(0, 40)}»`);
        }

        const glyphs: string[] = [];
        const GLYPH = /\p{Extended_Pictographic}|>>>/u;
        const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const host = n.parentElement;
            if (!host || hiddenFromAt(host) || !GLYPH.test(n.textContent ?? "")) continue;
            // A control named by `aria-label` is read by that name, not by its content.
            if (host.closest("button[aria-label], a[aria-label], [role=button][aria-label]")) {
                continue;
            }
            glyphs.push(`${tag(host)} «${(n.textContent ?? "").trim().slice(0, 40)}»`);
        }
        for (const el of scope.querySelectorAll("[aria-label], [title]")) {
            if (hiddenFromAt(el)) continue;
            const label = el.getAttribute("aria-label") ?? el.getAttribute("title") ?? "";
            if (GLYPH.test(label)) glyphs.push(`${tag(el)} [${label.slice(0, 40)}]`);
        }
        for (const c of scope.querySelectorAll("canvas[aria-label]")) {
            if (c.closest("#geoleaf-map") || hiddenFromAt(c)) continue;
            glyphs.push(`${tag(c)} [${c.getAttribute("aria-label")}] (canvas exposed)`);
        }

        // Rendered markup the Nu validator refuses, anywhere in the page.
        const invalid: string[] = [];
        const INVALID = {
            'input[type="search"][role="combobox"]:not([list])': "combobox on type=search",
            "a[target]:not([href])": "target without href",
            "img:not([src])": "img without src",
            "option:not([label])": "empty option",
        };
        for (const [sel, why] of Object.entries(INVALID)) {
            for (const el of document.querySelectorAll(sel)) {
                if (el.tagName === "OPTION" && (el.textContent ?? "").trim() !== "") continue;
                invalid.push(`${tag(el)} (${why})`);
            }
        }

        return { missing: false, fields, icons, glyphs: [...new Set(glyphs)], invalid };
    }, root);
}

for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
    test.describe(`[a11y][names-icons-glyphs] ${vpName}`, () => {
        test.use(vp);
        for (const surface of SURFACES) {
            if (surface.only && surface.only !== vpName) continue;
            test(`${surface.name} — labelled fields, hidden icons, no glyph read out`, async ({
                page,
            }) => {
                test.setTimeout(90_000);
                await boot(page, BENCH);
                await surface.open(page, BENCH);
                await waitAnimationsSettled(page);
                const found = await inspect(page, surface.root);
                expect(found.missing, `${surface.name}: root not found`).toBe(false);
                expect
                    .soft(found.fields, `${surface.name}: fields named by aria-label alone`)
                    .toEqual([]);
                expect
                    .soft(found.icons, `${surface.name}: decorative svg left in the tree`)
                    .toEqual([]);
                expect
                    .soft(found.invalid, `${surface.name}: markup the Nu validator refuses`)
                    .toEqual([]);
                expect(found.glyphs, `${surface.name}: glyphs read out`).toEqual([]);
            });
        }
    });
}
