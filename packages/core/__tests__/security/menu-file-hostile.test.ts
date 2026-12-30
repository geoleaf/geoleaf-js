/**
 * A menu file is a document anyone may have written. Reading it must neither throw, nor reach an
 * object's prototype, nor hand over a key it does not know, nor drown the console, nor take long.
 *
 * Every file goes through `JSON.parse`, as a real one does: that is what makes `__proto__` a key
 * of its own rather than a prototype.
 */
import { describe, expect, it, vi } from "vitest";
import { initUIPanels } from "../../src/app/init-features.js";
import { readMenu } from "../../src/kernel/ui/menu/read-menu.js";

const parse = (text: string): unknown => JSON.parse(text);
const oneTab = (over: string) =>
    parse(`{"tabs":[{"id":"a","label":"A","items":[{"function":"core.layers"}],${over}}]}`);

/** What the console receives at start-up for this file. */
function warnings(menu: unknown): string[] {
    const warn = vi.fn();
    const layers = { id: "core.layers", labelKey: "k", icon: "layers", kind: "panel" };
    const ui = { functions: [{ ...layers, zone: "explore" }] };
    vi.stubGlobal("GeoLeaf", { registry: { getAll: () => [{ id: "ui", ui }] } });
    initUIPanels({ GeoLeaf: {}, cfg: { menu }, map: {}, AppLog: { log: vi.fn(), warn } } as never);
    vi.unstubAllGlobals();
    return warn.mock.calls.map((call) => String(call[0]));
}

describe("prototype", () => {
    it("a `__proto__` key changes no object, and gives nothing to the menu", () => {
        const reading = readMenu(
            parse(`{
                "__proto__": { "tabs": [{ "id": "ghost", "label": "Ghost" }], "polluted": true },
                "tabs": [{
                    "__proto__": { "polluted": true },
                    "id": "a", "label": "A",
                    "items": [{ "__proto__": { "polluted": true }, "function": "core.layers" }]
                }]
            }`)
        );
        expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
        const tab = reading.menu?.tabs[0];
        for (const value of [reading.menu, tab, tab?.items[0]]) {
            expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
            expect(value).not.toHaveProperty("polluted");
        }
        expect(reading.menu?.tabs).toHaveLength(1);
    });

    it.each(["__proto__", "constructor", "toString", "hasOwnProperty"])(
        "the name %s is neither an icon nor a known function",
        (name) => {
            const tab = readMenu(oneTab(`"icon":"${name}"`));
            expect(tab.menu?.tabs[0]).not.toHaveProperty("icon");
            const file = parse(`{"tabs":[{"id":"a","label":"A",
                "items":[{"function":"${name}"},{"function":"${name}.open"}]}]}`);
            expect(readMenu(file, new Map()).menu?.tabs[0]?.items).toEqual([]);
        }
    );

    it("a tab may be called `constructor`: an identifier is never looked up on an object", () => {
        const file = parse(`{"defaultTab":"constructor",
            "tabs":[{"id":"constructor","label":"Travaux","items":[]}]}`);
        expect(readMenu(file)).toMatchObject({ menu: { defaultTab: "constructor" }, faults: [] });
    });
});

describe("what the menu hands over", () => {
    it("holds the known keys alone", () => {
        const reading = readMenu(
            oneTab(`"onclick":"alert(1)","html":"<b>","items":[{"function":"core.layers",
                "onclick":"alert(1)","href":"javascript:alert(1)"}]`)
        );
        expect(reading.menu?.tabs).toEqual([
            { id: "a", label: "A", items: [{ function: "core.layers" }] },
        ]);
    });

    it("keeps markup in a name as text, untouched: whoever shows it writes text", () => {
        const name = "<img src=x onerror=alert(1)>";
        expect(readMenu(oneTab(`"label":"${name}"`)).menu?.tabs[0]?.label).toBe(name);
    });

    it.each([
        ["zero-width spaces", "\\u200b\\u200b"],
        ["a direction override", "\\u202e"],
        ["control characters", "\\u0000\\u0007"],
        ["an unpaired surrogate", "\\ud800"],
    ])("a name made of %s names nothing", (_name, label) => {
        const reading = readMenu(oneTab(`"label":"${label}"`));
        expect(reading.menu?.tabs[0]?.label).toBe("a");
        expect(reading.faults.map((f) => f.code)).toEqual(["tab-unnamed"]);
    });

    it("keeps a name whose script needs an invisible character", () => {
        const name = "می\u200cخواهم 👨\u200d🌾";
        expect(readMenu(oneTab(`"label":${JSON.stringify(name)}`)).menu?.tabs[0]?.label).toBe(name);
    });
});

describe("shapes", () => {
    const VALUES = [null, true, 0, -1, "", "x", [], [[]], {}, { tabs: {} }];
    const KEYS = ["tabs", "defaultTab", "bottom", "settings"];
    const TAB_KEYS = ["id", "label", "icon", "items"];

    it("no value, wherever it stands, makes the reading throw", () => {
        const base = { id: "a", label: "A", items: [] };
        for (const value of VALUES) {
            const files: unknown[] = [value, { tabs: [value] }];
            for (const key of KEYS) files.push({ tabs: [base], [key]: value });
            for (const key of TAB_KEYS) files.push({ tabs: [{ ...base, [key]: value }] });
            for (const key of ["function", "label", "icon", "separator"]) {
                files.push({ tabs: [{ ...base, items: [{ function: "a.b", [key]: value }] }] });
            }
            for (const file of files) {
                expect(() => readMenu(file), JSON.stringify(file)).not.toThrow();
            }
        }
    });

    it("a deeply nested value is refused where it stands, never walked", () => {
        const deep = "[".repeat(5000) + "]".repeat(5000);
        const reading = readMenu(oneTab(`"icon":${deep},"items":${deep}`));
        expect(reading.menu?.tabs[0]).toEqual({ id: "a", label: "A", items: [] });
    });
});

describe("size", () => {
    it("a menu of a hundred thousand faults is read once through, and says a bounded number", () => {
        const items = Array.from({ length: 100_000 }, () => ({ function: "core.layers" }));
        const lines = warnings({ tabs: [{ id: "a", label: "A", items }] });
        expect(lines.length).toBeLessThanOrEqual(21);
        expect(lines.at(-1)).toMatch(/99979 more/);
    });

    it("exactly as many faults as the console shows: no line counts the others", () => {
        const items = Array.from({ length: 21 }, () => ({ function: "core.layers" }));
        const lines = warnings({ tabs: [{ id: "a", label: "A", items }] });
        expect(lines).toHaveLength(20);
        expect(lines.at(-1)).not.toMatch(/more/);
    });

    it("a message stays short and on one line, whatever the file names", () => {
        const long = "a".repeat(100_000);
        const lines = warnings({
            defaultTab: `x\n[Menu] forged ${long}`,
            tabs: [
                { id: long, items: [{ function: `core.${long}` }, { function: `core.${long}` }] },
                { id: long, items: [] },
            ],
            bottom: [{ function: `core.${long}`, label: 1, icon: long }],
        });
        expect(lines.length).toBeGreaterThan(5);
        for (const line of lines) {
            expect(line.length).toBeLessThan(400);
            expect(line).not.toContain("\n");
        }
    });
});
