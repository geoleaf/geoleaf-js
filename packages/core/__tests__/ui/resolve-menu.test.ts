/**
 * The menu to draw: the profile's file or the default one, with the functions really offered.
 */
import { describe, expect, it } from "vitest";
import type { CatalogFunction } from "../../src/kernel/ui/menu/function-catalog.ts";
import { resolveMenu } from "../../src/kernel/ui/menu/resolve-menu.ts";

const LINE = { separator: true };

/** A catalogue. Each entry: identifier, then what differs from an active panel of Explore. */
function catalog(...entries: [string, Partial<CatalogFunction>?][]) {
    return new Map(
        entries.map(([id, rest]): [string, CatalogFunction] => [
            id,
            { id, labelKey: `${id}.name`, kind: "panel", zone: "explore", isActive: true, ...rest },
        ])
    );
}

/** The identifiers of a list, `|` for a line. */
const ids = (items: readonly object[]) => items.map((i) => ("id" in i ? i.id : "|"));

/** One tab holding these functions, `|` for a line. */
const tab = (id: string, ...items: string[]) => ({
    id,
    label: id.toUpperCase(),
    items: items.map((name) => (name === "|" ? LINE : { function: name })),
});

describe("the menu a profile wrote", () => {
    it("keeps its tabs and its order, and carries each function whole", () => {
        const functions = catalog(["a.one"], ["b.two", { action: "b", zone: "share" }]);
        const { menu, faults } = resolveMenu({ tabs: [tab("x", "b.two", "a.one")] }, functions);
        expect(faults).toEqual([]);
        expect(menu.tabs).toEqual([
            { id: "x", label: "X", items: [functions.get("b.two"), functions.get("a.one")] },
        ]);
    });

    it("replaces the name and the icon only where the profile gives one", () => {
        const functions = catalog(["a.one", { iconMarkup: "<svg/>" }], ["b.two", { icon: "map" }]);
        const items = [{ function: "a.one", label: "Ici", icon: "pin" }, { function: "b.two" }];
        const [one, two] = resolveMenu({ tabs: [{ id: "x", label: "X", items }] }, functions).menu
            .tabs[0]!.items;
        expect(one).toMatchObject({ label: "Ici", icon: "pin", labelKey: "a.one.name" });
        expect(one).not.toHaveProperty("iconMarkup");
        expect(two).toMatchObject({ icon: "map" });
        expect(two).not.toHaveProperty("label");
    });

    it("drops what is switched off without a word, with its lines and its empty tab", () => {
        const functions = catalog(
            ["a.on"],
            ["b.on"],
            ["c.off", { isActive: false }],
            ["d.off", { isActive: false }]
        );
        const { menu, faults } = resolveMenu(
            {
                defaultTab: "gone",
                tabs: [
                    tab("gone", "|", "c.off", "|"),
                    tab("kept", "|", "a.on", "|", "d.off", "|", "b.on", "|"),
                ],
                bottom: [{ function: "c.off" }],
                settings: [LINE, { function: "c.off" }],
            },
            functions
        );
        expect(faults).toEqual([]);
        expect(menu.tabs.map((t) => [t.id, ids(t.items)])).toEqual([
            ["kept", ["a.on", "|", "b.on"]],
        ]);
        expect(menu).toMatchObject({ defaultTab: "kept", bottom: [], settings: [] });
    });

    it("opens the tab it names, else the first", () => {
        const functions = catalog(["a.one"], ["b.two"]);
        const tabs = [tab("x", "a.one"), tab("y", "b.two")];
        expect(resolveMenu({ defaultTab: "y", tabs }, functions).menu.defaultTab).toBe("y");
        expect(resolveMenu({ tabs }, functions).menu.defaultTab).toBe("x");
    });

    it("names an unknown function and an active one left out, and adds neither", () => {
        const functions = catalog(["a.one"], ["b.two"], ["c.off", { isActive: false }]);
        const { menu, faults } = resolveMenu({ tabs: [tab("x", "a.one", "z.none")] }, functions);
        expect(faults).toEqual([
            expect.stringMatching(/Tab "x".*"z\.none"/),
            expect.stringMatching(/"b\.two" is active/),
        ]);
        expect(ids(menu.tabs[0]!.items)).toEqual(["a.one"]);
    });

    it("gives way to the default menu when it leaves no tab, and says so", () => {
        const functions = catalog(["a.on"], ["c.off", { isActive: false }]);
        const { menu, faults } = resolveMenu({ tabs: [tab("x", "c.off")] }, functions);
        expect(menu.tabs.map((t) => t.id)).toEqual(["explore"]);
        expect(faults.at(-1)).toMatch(/no tab left to show/);
    });
});

describe("the default menu", () => {
    it("ranks each zone, those without a rank last and in their order", () => {
        const { menu } = resolveMenu(
            undefined,
            catalog(
                ["z.late"],
                ["y.late"],
                ["b.two", { order: 2 }],
                ["a.one", { order: 1 }],
                ["t.bar", { zone: "bottom" }],
                ["s.lang", { zone: "settings" }]
            )
        );
        expect(ids(menu.tabs[0]!.items)).toEqual(["a.one", "b.two", "z.late", "y.late"]);
        expect(ids(menu.bottom)).toEqual(["t.bar"]);
        expect(ids(menu.settings)).toEqual(["s.lang"]);
        expect(menu.defaultTab).toBe("explore");
    });

    it("draws a line between the tools and what follows them", () => {
        const { menu } = resolveMenu(
            undefined,
            catalog(
                ["e.draw", { zone: "edit", kind: "tool", order: 1 }],
                ["e.add", { zone: "edit", kind: "tool", order: 2 }],
                ["s.panel", { zone: "edit", order: 3 }]
            )
        );
        expect(ids(menu.tabs[0]!.items)).toEqual(["e.draw", "e.add", "|", "s.panel"]);
        expect(menu.tabs[0]).toMatchObject({ labelKey: "ui.menu.tab.edit", icon: "draw" });
    });

    it("has no tab and no start-up tab when nothing is active", () => {
        const { menu } = resolveMenu(undefined, catalog(["a.off", { isActive: false }]));
        expect(menu).toEqual({ tabs: [], main: [], bottom: [], settings: [] });
    });
});
