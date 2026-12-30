/**
 * Reading a menu file: what is usable is kept, what is not is left out and named. A fault never
 * throws, and its message names the tab and the function so that the integrator finds the line.
 */
import { describe, expect, it } from "vitest";
import { readMenu } from "../../src/kernel/ui/menu/read-menu.js";

const TAB = { id: "explorer", label: "Explorer", items: [{ function: "core.layers" }] };
const read = (over: object, functions?: ReadonlyMap<string, boolean>) =>
    readMenu({ tabs: [TAB], ...over }, functions);
const codes = (reading: ReturnType<typeof readMenu>) => reading.faults.map((f) => f.code);

describe("a right menu", () => {
    it("is read whole, without a fault", () => {
        const file = {
            defaultTab: "data",
            tabs: [
                { ...TAB, icon: "map" },
                {
                    id: "data",
                    label: "Mes données",
                    items: [
                        { function: "filter.panel", label: "Rechercher un site", icon: "search" },
                        { separator: true },
                        { function: "legend.panel" },
                    ],
                },
            ],
            main: [{ function: "routing.panel" }],
            bottom: [{ function: "table.panel" }],
            settings: [{ function: "theme-toggle.switch" }],
        };
        expect(readMenu(file)).toEqual({ menu: file, faults: [] });
    });

    it("is not required: a profile without the file has neither menu nor fault", () => {
        expect(readMenu(undefined)).toEqual({ menu: null, faults: [] });
    });

    it("may place a function both in a tab and in the bottom panel", () => {
        const reading = read({ bottom: [{ function: "core.layers" }] });
        expect(reading.faults).toEqual([]);
        expect(reading.menu?.bottom).toEqual([{ function: "core.layers" }]);
    });
});

describe("names — one text, in the language of the profile", () => {
    it.each([undefined, "", "   ", 42, { fr: "Explorer", en: "Explore" }, ["Explorer"]])(
        "a tab named %j takes its identifier",
        (label) => {
            const reading = read({ tabs: [{ ...TAB, label }] });
            expect(reading.menu?.tabs[0]?.label).toBe("explorer");
            expect(codes(reading)).toEqual(["tab-unnamed"]);
            expect(reading.faults[0]?.message).toContain('"explorer"');
        }
    );

    it("🛑 a usual tab without a name takes the core's, in the language of the interface", () => {
        const reading = read({ tabs: [{ ...TAB, id: "explore", label: undefined }] });
        expect(reading.faults).toEqual([]);
        expect(reading.menu?.tabs[0]).toMatchObject({ labelKey: "ui.menu.tab.explore" });
        const wrong = read({ tabs: [{ ...TAB, id: "explore", label: { fr: "Explorer" } }] });
        expect(wrong.menu?.tabs[0]).toMatchObject({ labelKey: "ui.menu.tab.explore" });
        expect(codes(wrong)).toEqual(["tab-unnamed"]);
    });

    it("a function has one place across the tabs and beside them", () => {
        const reading = read({ main: [{ function: "core.layers" }, { function: "a.panel" }] });
        expect(reading.menu?.main).toEqual([{ function: "a.panel" }]);
        expect(codes(reading)).toEqual(["duplicate"]);
    });

    it("a function named per language keeps the module's name", () => {
        const items = [{ function: "core.layers", label: { fr: "Couches" } }];
        const reading = read({ tabs: [{ ...TAB, items }] });
        expect(reading.menu?.tabs[0]?.items).toEqual([{ function: "core.layers" }]);
        expect(codes(reading)).toEqual(["name"]);
        expect(reading.faults[0]?.message).toMatch(/"explorer".*"core\.layers"/);
    });
});

describe("tabs", () => {
    it("a tab without a usable identifier, or with one already taken, is left out", () => {
        const tabs = [null, { label: "X" }, { ...TAB, id: "A B" }, TAB, { ...TAB, label: "Bis" }];
        const reading = read({ tabs });
        expect(reading.menu?.tabs.map((t) => t.label)).toEqual(["Explorer"]);
        expect(codes(reading)).toEqual(Array(4).fill("tab-refused"));
        expect(reading.faults[3]?.message).toContain('"explorer" is already taken');
    });

    it("an unknown default tab is named, and dropped", () => {
        const reading = read({ defaultTab: "nowhere" });
        expect(reading.menu).not.toHaveProperty("defaultTab");
        expect(codes(reading)).toEqual(["default-tab"]);
    });

    it.each([null, "menu", [], {}, { tabs: [] }, { tabs: "x" }])(
        "%j gives no menu, and says so",
        (file) => {
            const reading = readMenu(file);
            expect(reading.menu).toBeNull();
            expect(codes(reading)).toEqual(["no-tab"]);
        }
    );
});

describe("functions", () => {
    it("the first place is kept, across the tabs", () => {
        const reading = read({ tabs: [TAB, { ...TAB, id: "b", label: "B" }] });
        expect(reading.menu?.tabs[1]?.items).toEqual([]);
        expect(codes(reading)).toEqual(["duplicate"]);
        expect(reading.faults[0]?.message).toMatch(/Tab "b".*"core\.layers"/);
    });

    it("an entry that names no function is left out, and the rest is kept", () => {
        const items = [{}, "core.layers", { function: "layers" }, { function: "core.layers" }];
        const reading = read({ tabs: [{ ...TAB, items }] });
        expect(reading.menu?.tabs[0]?.items).toEqual([{ function: "core.layers" }]);
        expect(codes(reading)).toEqual(["item", "item", "item"]);
    });

    it("a list that is not one is named, and read as empty", () => {
        const reading = read({ bottom: { function: "table.panel" } });
        expect(reading.menu?.bottom).toEqual([]);
        expect(codes(reading)).toEqual(["list"]);
    });

    it.each(["star-of-nowhere", "<svg onload=alert(1)>", "constructor", 3])(
        "the icon %j is dropped",
        (icon) => {
            const reading = read({ tabs: [{ ...TAB, icon }] });
            expect(reading.menu?.tabs[0]).toEqual(TAB);
            expect(codes(reading)).toEqual(["icon"]);
        }
    );
});

describe("functions, against what the modules declare", () => {
    const declared = new Map([
        ["core.layers", true],
        ["print.panel", true],
        ["studio.panel", false],
    ]);

    it("one that nobody declares is left out", () => {
        const items = [{ function: "core.layers" }, { function: "legend.pannel" }];
        const reading = read(
            { tabs: [{ ...TAB, items }], bottom: [{ function: "print.panel" }] },
            declared
        );
        expect(reading.menu?.tabs[0]?.items).toEqual([{ function: "core.layers" }]);
        expect(codes(reading)).toEqual(["unknown"]);
        expect(reading.faults[0]?.message).toMatch(/"explorer".*"legend\.pannel"/);
    });

    it("an active one without a place is named, an inactive one is not", () => {
        const reading = read({}, declared);
        expect(codes(reading)).toEqual(["unplaced"]);
        expect(reading.faults[0]?.message).toContain('"print.panel"');
    });
});

it("quotes a long value short: the console is not a place to print a file", () => {
    const reading = read({ defaultTab: "x".repeat(5000) });
    expect(reading.faults[0]?.message.length).toBeLessThan(200);
});
