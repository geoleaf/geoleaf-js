/**
 * The menu file of a profile, judged by its schema: which tabs the interface has, and which
 * functions each one holds. The schema refuses what would not be readable as a menu — a tab
 * without a name, a misspelt key, a name that is not one string, an icon that is markup or an
 * address. It cannot tell a function nobody declares, nor the same identifier twice: the last
 * test pins that limit, so that nobody takes a valid file for a right one.
 */
import { describe, it, expect } from "vitest";
import Ajv from "ajv";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { isMenuIcon } from "../../src/kernel/ui/menu/menu-icons.js";
import { readMenu } from "../../src/kernel/ui/menu/read-menu.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const readJson = (path: string) => JSON.parse(readFileSync(resolve(ROOT, path), "utf8"));
const compile = (name: string) =>
    new Ajv({ allErrors: true, allowUnionTypes: true, strict: true }).compile(
        readJson(`profiles/schemas/${name}`)
    );
const menu = compile("menu.schema.json");
const profile = compile("profile.schema.json");

const TAB = { id: "explorer", label: "Explorer", items: [{ function: "core.layers" }] };
const withTab = (over: object) => menu({ tabs: [{ ...TAB, ...over }] });
const withItem = (item: unknown) => withTab({ items: [item] });

describe("menu — what the schema admits", () => {
    it("the menu of the reference profile, which uses every key", () => {
        expect(menu(readJson("profiles/_reference/config/core/menu.json"))).toBe(true);
    });

    it.each([
        ["one tab", { tabs: [TAB] }],
        ["seven tabs", { tabs: Array.from({ length: 7 }, (_, i) => ({ ...TAB, id: `t${i}` })) }],
        ["a tab without a function yet", { tabs: [{ ...TAB, items: [] }] }],
        ["comments", { _comment: "x", tabs: [{ ...TAB, _comment_tab: "y" }] }],
    ])("%s", (_name, file) => {
        expect(menu(file)).toBe(true);
    });

    it.each(["editor.draw", "map-access.list", "my_Plugin2.panel"])(
        "the function %s, whoever declares it",
        (id) => {
            expect(withItem({ function: id })).toBe(true);
        }
    );
});

describe("menu — what the schema refuses", () => {
    it.each([
        ["no tabs", {}],
        ["an empty list of tabs", { tabs: [] }],
        ["tabs keyed by name", { tabs: { explorer: TAB } }],
        ["a misspelt root key", { tabs: [TAB], botom: [] }],
        ["a default tab that is not an identifier", { tabs: [TAB], defaultTab: "Mes relevés" }],
        ["a bare identifier in the bottom panel", { tabs: [TAB], bottom: ["table.panel"] }],
        ["a misspelt key in the settings", { tabs: [TAB], settings: [{ fonction: "a.b" }] }],
    ])("%s", (_name, file) => {
        expect(menu(file)).toBe(false);
    });

    it.each([
        ["a blank name", { label: "  " }],
        ["one name per language", { label: { fr: "Explorer", en: "Explore" } }],
        ["an identifier with a capital", { id: "Explorer" }],
        ["an identifier with a space", { id: "mes releves" }],
        ["a misspelt key", { titre: "Explorer" }],
        ["markup for an icon", { icon: "<svg onload=alert(1)>" }],
        ["an icon that is not in the list", { icon: "etoile" }],
        ["an address for an icon", { icon: "https://x.test/i.svg" }],
        ["a script address for an icon", { icon: "javascript:alert(1)" }],
        ["no list of functions", { items: undefined }],
    ])("a tab with %s", (_name, over) => {
        // `undefined` stands for an absent key, as it is once written in JSON.
        expect(menu(JSON.parse(JSON.stringify({ tabs: [{ ...TAB, ...over }] })))).toBe(false);
    });

    it.each([
        ["nothing", {}],
        ["a function without its module", { function: "layers" }],
        ["a function with a path", { function: "core.layers.open" }],
        ["markup for a function", { function: "core.<b>" }],
        ["one name per language", { function: "core.layers", label: { fr: "Couches" } }],
        ["markup for an icon", { function: "core.layers", icon: "<svg/>" }],
        ["a separator turned off", { separator: false }],
        ["a function and a separator at once", { function: "core.layers", separator: true }],
        ["a misspelt key", { function: "core.layers", nom: "Couches" }],
    ])("an item with %s", (_name, item) => {
        expect(withItem(item)).toBe(false);
    });
});

describe("menu — a hostile file", () => {
    const text = (inside: string) =>
        menu(JSON.parse(`{"tabs":[{"id":"a","label":"A","items":[]${inside}}]}`));

    it("the frame itself is right", () => {
        expect(text("")).toBe(true);
    });

    it.each([
        ["a prototype", `,"__proto__":{"polluted":true}`],
        ["a handler", `,"onclick":"alert(1)"`],
        ["an identifier with a line break", `,"id":"a\\nb"`],
        ["an identifier taken from an object", `,"id":"__proto__"`],
        ["an icon taken from an object", `,"icon":"constructor"`],
        ["a function taken from an object", `,"items":[{"function":"__proto__"}]`],
        ["a deeply nested icon", `,"icon":${"[".repeat(2000)}${"]".repeat(2000)}`],
    ])("%s is refused", (_name, inside) => {
        expect(text(inside)).toBe(false);
    });
});

describe("menu — the schema and the reader agree", () => {
    const icons: string[] = readJson("profiles/schemas/menu.schema.json").definitions.iconName.enum;

    it("on the icons a menu may name", () => {
        const source = readFileSync(
            resolve(ROOT, "packages/core/src/kernel/ui/menu/menu-icons.ts"),
            "utf8"
        );
        const drawn = [...source.matchAll(/^ {4}\[\s*"([a-z-]+)",/gm)].map((m) => m[1]);
        expect(drawn.length).toBeGreaterThan(20);
        expect(icons).toEqual(drawn);
        expect(icons.every(isMenuIcon)).toBe(true);
    });

    it("on the menu of the reference profile, read without a fault", () => {
        const file = readJson("profiles/_reference/config/core/menu.json");
        expect(readMenu(file).faults).toEqual([]);
    });
});

describe("menu — what the schema cannot tell", () => {
    it("admits an unknown function and the same identifier twice", () => {
        expect(withItem({ function: "nobody.nothing" })).toBe(true);
        expect(menu({ tabs: [TAB, TAB] })).toBe(true);
    });
});

describe("profile.json — `Files.menuFile`", () => {
    const withMenuFile = (menuFile: unknown) =>
        profile({ id: "p", map: { center: [45, 5], zoom: 6 }, Files: { menuFile } });

    it("names a file of the profile", () => {
        expect(withMenuFile("config/core/menu.json")).toBe(true);
    });

    it.each([
        "../menu.json",
        "config/%2e%2e/%2e%2e/menu.json",
        "/menu.json",
        "https://x.test/menu.json",
        "//x.test/menu.json",
        "config\\menu.json",
        "",
        42,
    ])("refuses %j", (path) => {
        expect(withMenuFile(path)).toBe(false);
    });
});
