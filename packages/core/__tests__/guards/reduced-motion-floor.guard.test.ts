/**
 * Guard RMF — every GeoLeaf animation or transition stops under `prefers-reduced-motion`.
 *
 * ## Why a guard, when a floor exists
 *
 * The core's accessibility floor (`geoleaf-a11y.css`) collapses every transition and animation
 * of a GeoLeaf element to an instant, in the lowest layer and with `!important`, so that no sheet
 * has to repeat it. It reaches what its SELECTOR reaches: an element with a `gl-`/`gc-` class or
 * a `gl-` id, the GeoLeaf controls, a base-layer thumbnail, and their descendants. A rule that
 * moves something else — a MapLibre control corner shifted when a panel opens, the integrator's
 * map container — is outside it, and nothing said so: the audit found a dozen.
 *
 *   RMF-01  the corpus is read and holds moving rules, and the floor is there, carrying the
 *           marks the coverage below relies on. The rule guarding the guard: without the
 *           floor, every rule would have to be covered locally, and a coverage test that
 *           assumes a floor that is gone stays green.
 *   RMF-02  each selector of a rule that declares a transition or an animation is covered:
 *           its subject, or one of its ancestors other than `html`/`body`, carries a mark of
 *           the floor — or the same sheet stops that very selector in its own
 *           `@media (prefers-reduced-motion: reduce)` block.
 *
 * ⚠️ What this does NOT judge: motion written in TypeScript (map camera moves, which MapLibre
 * shortens on its own under the preference), and whether a local block stops EVERYTHING the
 * rule moves — it only checks that the selector is answered there.
 *
 * ## Proof by mutation — to replay before believing this guard
 *
 * Before the floor was widened (05/12/2026), RMF-01 was red on `[id^="gl-"]` — the selector
 * that reaches the loader's spinner, `#gl-loader::after` — and RMF-02 on five selectors. Removing
 * a mark from the floor must turn RMF-01 red again; deleting the reduced-motion block of
 * `branding.css` must turn RMF-02 red on `.maplibregl-ctrl-bottom-left` (replayed that day).
 */
import { describe, expect, it } from "vitest";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { AtRule, Container, Document, Root, Rule } from "postcss";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, "../../../..");
const require = createRequire(import.meta.url);

// `css-contrast.cjs` reads every published stylesheet of every package through `packages.cjs`,
// the registry that throws when a package is missing — no `packages/<name>` path here.
const { loadThemeSheets, rel } = require(path.join(REPO, "scripts/lib/css-contrast.cjs")) as {
    loadThemeSheets: () => { parsed: Map<string, Root> };
    rel: (f: string) => string;
};

/** What the floor's selector reaches, as it is written in `geoleaf-a11y.css`. */
const FLOOR_MARKS = [
    '[class^="gl-"]',
    '[class^="gc-"]',
    '[id^="gl-"]',
    "[data-gl-baselayer]",
    ".geoleaf-ctrl",
];
/** The same marks, read on one compound selector. */
const COMPOUND_MARK = /\.(?:gl|gc)-[\w-]|#gl-[\w-]|\[data-gl-baselayer|\.geoleaf-ctrl/;
const MOVING = /^(?:transition|transition-property|transition-duration|animation|animation-name)$/;
const REDUCE = /prefers-reduced-motion:\s*reduce/;

const norm = (s: string): string => s.trim().replace(/\s+/g, " ");

function inReduceMedia(rule: Rule): boolean {
    let p: Container | Document | undefined = rule.parent;
    while (p) {
        if (p.type === "atrule" && REDUCE.test((p as AtRule).params)) return true;
        p = p.parent as Container | undefined;
    }
    return false;
}

function inKeyframes(rule: Rule): boolean {
    return (
        rule.parent?.type === "atrule" && /keyframes$/.test((rule.parent as { name: string }).name)
    );
}

function moves(rule: Rule): boolean {
    let found = false;
    rule.walkDecls((d) => {
        if (MOVING.test(d.prop) && !/^(?:none|0s?)$/.test(d.value.trim())) found = true;
    });
    return found;
}

/** The compounds of a selector, pseudo-elements dropped: `a.b > c::after` → `a.b`, `c`. */
function compounds(selector: string): string[] {
    return norm(selector.replace(/::[\w-]+/g, ""))
        .split(/\s*[>+~]\s*|\s+/)
        .filter(Boolean);
}

function coveredByFloor(selector: string): boolean {
    return compounds(selector).some((c) => !/^(?:html|body)\b/.test(c) && COMPOUND_MARK.test(c));
}

const { parsed } = loadThemeSheets();

function floorSelectors(): string[] {
    const out: string[] = [];
    for (const root of parsed.values()) {
        root.walkRules((rule) => {
            if (!inReduceMedia(rule) || !rule.selector.includes('[class^="gl-"]')) return;
            let collapses = false;
            rule.walkDecls("transition-duration", (d) => {
                if (d.important) collapses = true;
            });
            if (collapses) out.push(rule.selector);
        });
    }
    return out;
}

describe("RMF — GeoLeaf's motion stops under prefers-reduced-motion", () => {
    it("RMF-01 — the corpus is read, it moves, and the floor carries its marks", () => {
        expect(parsed.size).toBeGreaterThan(40);
        let moving = 0;
        for (const root of parsed.values()) root.walkRules((r) => void (moves(r) && moving++));
        expect(moving).toBeGreaterThan(50);
        const floor = floorSelectors().join("\n");
        expect(floor, "no reduced-motion floor on GeoLeaf elements").not.toBe("");
        for (const mark of FLOOR_MARKS) expect(floor, `floor lost ${mark}`).toContain(mark);
        expect(floor, "the floor no longer reaches descendants").toMatch(/\)\s+\*/);
    });

    it("RMF-02 — every moving selector is under the floor or stopped by its own sheet", () => {
        const uncovered: string[] = [];
        for (const [file, root] of parsed) {
            const local = new Set<string>();
            root.walkRules((rule) => {
                if (inReduceMedia(rule)) for (const s of rule.selectors) local.add(norm(s));
            });
            root.walkRules((rule) => {
                if (inReduceMedia(rule) || inKeyframes(rule) || !moves(rule)) return;
                for (const raw of rule.selectors) {
                    const s = norm(raw);
                    if (coveredByFloor(s) || local.has(s)) continue;
                    uncovered.push(`${rel(file)}:${rule.source?.start?.line ?? 0}  ${s}`);
                }
            });
        }
        expect(uncovered).toEqual([]);
    });
});
