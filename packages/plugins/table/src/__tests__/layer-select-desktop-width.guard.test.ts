/**
 * Guard — the layer selector is as wide as the layer it names, within a bound.
 *
 * A fixed width cut the French prompt; none at all let the longest layer name push the buttons
 * out. jsdom lays nothing out, so the guard reads the sheet: outside any `@media` no width is
 * written and a ceiling is; the phone rule lifts it, where the row bounds the selector.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import postcss, { type AtRule, type Declaration, type Rule } from "postcss";
import { describe, expect, it } from "vitest";

const SHEET = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "css",
    "geoleaf-table.css"
);

const root = postcss.parse(fs.readFileSync(SHEET, "utf8"), { from: SHEET });

function inMedia(rule: Rule): AtRule | null {
    let parent = rule.parent;
    while (parent && parent.type !== "root") {
        if (parent.type === "atrule" && (parent as AtRule).name === "media") {
            return parent as AtRule;
        }
        parent = parent.parent;
    }
    return null;
}

/** Last declaration of `prop` among the rules whose selector list is exactly `selector`. */
function declOf(selector: string, prop: string, media: "none" | "phone"): Declaration | null {
    let found: Declaration | null = null;
    root.walkRules((rule) => {
        if (!rule.selectors.map((s) => s.trim()).includes(selector)) return;
        const at = inMedia(rule);
        if (media === "none" && at) return;
        if (media === "phone" && !(at && /max-width:\s*768px/.test(at.params))) return;
        rule.walkDecls(prop, (decl) => {
            found = decl;
        });
    });
    return found;
}

const SELECT = ".gl-table-panel .gl-table-panel__select";

describe("the width of the layer selector", () => {
    it("follows its content outside the phone rule, up to a ceiling", () => {
        expect(declOf(SELECT, "width", "none")).toBeNull();
        expect(declOf(SELECT, "max-width", "none")?.value.trim()).toBe("15rem");
    });

    it("fills its row on a phone", () => {
        expect(declOf(SELECT, "width", "phone")?.value.trim()).toBe("100%");
        expect(declOf(SELECT, "max-width", "phone")?.value.trim()).toBe("none");
    });
});
