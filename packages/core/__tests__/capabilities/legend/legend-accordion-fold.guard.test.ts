/**
 * GUARD — a folded legend entry hides ALL its sections, not only the first.
 *
 * The body of an entry folds by its grid: `grid-template-rows: 0fr` brings its row to
 * zero height, and the content is clipped. That rule reaches the first row only. A style
 * that both fills its features and draws proportional circles puts TWO sections in the
 * body: the second one sat in an implicit row, full height, under the folded header, and
 * the first one's items overflowed onto its title. Seen in Chromium on a demo profile;
 * jsdom has no layout, so this guard reads the stylesheet the bundle ships.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// `import.meta.dirname`: the path of this file, under the projects mode of vitest too.
const CSS = readFileSync(
    join(import.meta.dirname, "../../../src/capabilities/legend/css/legend.css"),
    "utf8"
);

/** The declarations of the first rule whose selector is exactly `selector`. */
function declarationsOf(selector: string): string {
    const at = CSS.indexOf(`${selector} {`);
    expect(at, `rule ${selector} not found`).toBeGreaterThanOrEqual(0);
    return CSS.slice(at, CSS.indexOf("}", at));
}

describe("a folded legend entry", () => {
    it("folds the implicit rows of its body as well as the first one", () => {
        const folded = declarationsOf(
            ".gl-legend__accordion--collapsed .gl-legend__accordion-body"
        );
        expect(folded).toMatch(/grid-template-rows:\s*0fr/);
        expect(folded).toMatch(/grid-auto-rows:\s*0fr/);
    });

    it("drops the margin of its sections, which a folded row would keep", () => {
        expect(
            declarationsOf(
                ".gl-legend__accordion--collapsed .gl-legend__accordion-body .gl-legend__section"
            )
        ).toMatch(/margin-bottom:\s*0/);
    });

    it("lets every child of the body shrink to zero", () => {
        expect(declarationsOf(".gl-legend__accordion-body > *")).toMatch(/min-height:\s*0/);
    });
});
