import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { readMenu } from "../../src/kernel/ui/menu/read-menu.js";

const page = (name: string): string =>
    readFileSync(resolve(import.meta.dirname, "../../docs", name), "utf8");

/** The complete menus of the guide, under the heading that introduces each. */
const EXAMPLES = [...page("MENU_GUIDE.md").matchAll(/^### (.+)$[^]*?^```json\n([^]*?)^```/gm)].map(
    ([, title = "", json = ""]) => ({ title, menu: JSON.parse(json) as unknown })
);

/** The identifiers of the generated list. */
const KNOWN = new Set([...page("MENU_FUNCTIONS.md").matchAll(/^\| `([^`]+)`/gm)].map((m) => m[1]));

describe("the examples of the menu guide", () => {
    it("are three", () => expect(EXAMPLES).toHaveLength(3));

    it.each(EXAMPLES)("$title: read without a fault, functions that exist", ({ menu }) => {
        expect(readMenu(menu).faults).toEqual([]);
        const ids = [...JSON.stringify(menu).matchAll(/"function":"([^"]+)"/g)].map((m) => m[1]);
        expect(ids.length).toBeGreaterThan(5);
        expect(ids.filter((id) => !KNOWN.has(id))).toEqual([]);
    });
});
