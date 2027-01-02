// @vitest-environment node
/*!
 * @geoleaf/profile-kit — validation
 * © 2026 Mattieu Pottier — MIT License
 *
 * One case per check, each seen red: the schemas compiled at build time, the parameters of a
 * module, and the checks no schema can make.
 */
/// <reference path="../virtual-validators.d.ts" />
import { describe, expect, it } from "vitest";

import {
    checkAddresses,
    checkLayer,
    checkLayers,
    checkMenu,
    checkStartView,
    checkWeight,
    createEmptyDraft,
    type DataAsset,
    type Descriptor,
    type JsonObject,
    loadValidators,
    sourceKindOf,
    validate,
} from "../index.js";

const files = (entries: Record<string, JsonObject>) => new Map(Object.entries(entries));
const asset = (path: string, size = 10, summary?: JsonObject): DataAsset => ({
    path,
    key: "0".repeat(64),
    size,
    mediaType: "application/geo+json",
    ...(summary ? { summary } : {}),
});
const keys = (list: readonly { key: string }[]) => list.map((f) => f.key);

describe("validate — which schema judges which file", () => {
    it("runs each file through the schema of its place, and a module file through none", () => {
        // Validators that always refuse, each naming itself: the finding says who judged.
        const refusing = (name: string) =>
            Object.assign(() => false, { errors: [{ instancePath: "", keyword: name }] });
        const names = ["profile", "layers", "ui", "layerConfig", "style"];
        const validators = Object.fromEntries(names.map((n) => [n, refusing(n)]));
        const { errors } = validate(
            createEmptyDraft("p"),
            files({
                "profile.json": {},
                "config/core/layers.json": {},
                "config/core/ui.json": {},
                "layers/a/a_config.json": {},
                "layers/a/styles/default.json": {},
                "config/plugins/legend.json": {},
            }),
            validators,
            { format: 1, files: {}, outside: [], modules: {} }
        );
        const judged = errors
            .filter((f) => f.key === "studio.schema.invalid")
            .map((f) => [f.path, f.detail]);
        expect(judged).toEqual([
            ["profile.json", "profile"],
            ["config/core/layers.json", "layers"],
            ["config/core/ui.json", "ui"],
            ["layers/a/a_config.json", "layerConfig"],
            ["layers/a/styles/default.json", "style"],
        ]);
    });
});

describe("the compiled schemas", () => {
    it("judge a profile as validate:profiles does", async () => {
        const validators = await loadValidators();
        const map = { center: [45, 5], zoom: 6 };
        expect(validators["profile"]?.({ id: "p", label: "P", map })).toBe(true);
        // The core creates no map without an extent: a profile without one is refused.
        expect(validators["profile"]?.({ id: "p", label: "P" })).toBe(false);
        expect(validators["profile"]?.({ id: "p", map: { center: [45, 5] } })).toBe(false);
        const bad = validators["profile"];
        expect(bad?.({ id: 3, map })).toBe(false);
        expect(bad?.errors?.[0]?.instancePath).toBe("/id");
    });

    it("refuse a starting view outside the globe", async () => {
        const profile = (await loadValidators())["profile"];
        const on = (map: JsonObject) => profile?.({ id: "p", label: "P", map });
        expect(
            on({
                bounds: [
                    [48, 2],
                    [49, 190],
                ],
            })
        ).toBe(true);
        expect(
            on({
                bounds: [
                    [6861999, 651999],
                    [85, 180],
                ],
            })
        ).toBe(false);
        expect(on({ center: [6861999, 651999], zoom: 6 })).toBe(false);
    });

    it("leave the root configuration out: it is not a file of a profile", async () => {
        const compiled = Object.keys(await import("virtual:profile-kit-validators"));
        expect(compiled).not.toContain("geoleafConfig");
        // Every schema the build compiled is one the kit uses, and the reverse.
        expect(compiled.filter((k) => k !== "default").sort()).toEqual(
            Object.keys(await loadValidators()).sort()
        );
    });

    it("judge the menu file: a tab may go without a name, not without its functions", async () => {
        const menu = (await loadValidators())["menu"];
        expect(menu?.({ tabs: [{ id: "a", label: "A", items: [] }] })).toBe(true);
        expect(menu?.({ tabs: [{ id: "a", items: [] }] })).toBe(true);
        expect(menu?.({ tabs: [{ id: "a" }] })).toBe(false);
    });

    it("count a length in characters, through the runtime helper AJV leaves to the bundle", async () => {
        const layer = (await loadValidators())["layerConfig"];
        const delimiterRefused = (delimiter: string): boolean => {
            layer?.({ join: { table: { delimiter } } });
            const at = "/join/table/delimiter";
            return (layer?.errors ?? []).some((e) => e.instancePath === at);
        };
        expect(delimiterRefused("ab")).toBe(true);
        // One character outside the basic plane: two UTF-16 units, one character, within the bound.
        expect(delimiterRefused(String.fromCodePoint(0x1f600))).toBe(false);
    });
});

describe("checkAddresses", () => {
    it("refuses active schemes and warns on http and on a key, masked", () => {
        const found = checkAddresses(
            files({
                "config/core/basemaps.json": {
                    a: "javascript:alert(1)",
                    b: "data:text/html,<b>",
                    c: "FILE:///etc/passwd",
                    d: "http://tiles.example.org/{z}/{x}/{y}.png",
                    e: "https://tiles.example.org/t.png?apikey=s3cr3t",
                    f: "https://tiles.example.org/t.png",
                    g: "wss://feed.example.org/live?Authorization=s3cr3t",
                    h: "https://tiles.example.org/t.png?monkey=1",
                    i: "//tiles.example.org/t.png?apikey=s3cr3t",
                    j: "//tiles.example.org/t.png",
                },
            })
        );
        expect(found.map((f) => [f.severity, f.key, f.pointer])).toEqual([
            ["error", "studio.check.scheme", "/a"],
            ["error", "studio.check.scheme", "/b"],
            ["error", "studio.check.scheme", "/c"],
            ["warning", "studio.check.http", "/d"],
            ["warning", "studio.check.key", "/e"],
            ["warning", "studio.check.key", "/g"],
            ["warning", "studio.check.key", "/i"],
        ]);
        expect(JSON.stringify(found)).not.toContain("s3cr3t");
    });

    it("reads a scheme as the URL parser does: tabs and line breaks inside, controls before", () => {
        const disguised = {
            a: "java\tscript:alert(1)",
            b: "ja\nvascript:alert(1)",
            c: "\u0001javascript:alert(1)",
            d: " \r\nvbscript:x",
            e: "da\rta:text/html,<b>",
            f: "ht\ttp://tiles.example.org/t.png",
        };
        // The parser agrees: each one is the scheme the check now sees.
        expect(Object.values(disguised).map((u) => new URL(u).protocol)).toEqual([
            "javascript:",
            "javascript:",
            "javascript:",
            "vbscript:",
            "data:",
            "http:",
        ]);
        const found = checkAddresses(files({ "config/core/basemaps.json": disguised }));
        expect(found.map((f) => [f.severity, f.key, f.pointer])).toEqual([
            ["error", "studio.check.scheme", "/a"],
            ["error", "studio.check.scheme", "/b"],
            ["error", "studio.check.scheme", "/c"],
            ["error", "studio.check.scheme", "/d"],
            ["error", "studio.check.scheme", "/e"],
            ["warning", "studio.check.http", "/f"],
        ]);
    });
});

describe("checkLayers", () => {
    it("refuses an invalid or duplicate id, and a missing configuration file", () => {
        const found = checkLayers(
            files({
                "config/core/layers.json": {
                    layers: [
                        { id: "a", configFile: "layers/a/a_config.json" },
                        { id: "a", configFile: "layers/a/a_config.json" },
                        { id: "../x", configFile: "layers/x/x_config.json" },
                    ],
                    layerTemplates: [{ instances: [{ id: "a" }] }],
                },
                "layers/a/a_config.json": {},
            })
        );
        expect(keys(found)).toEqual([
            "studio.check.duplicate-id",
            "studio.check.invalid-id",
            "studio.check.duplicate-id",
            "studio.check.missing",
        ]);
    });
});

describe("checkMenu", () => {
    const check = (menu: JsonObject) => checkMenu(files({ "config/core/menu.json": menu }));
    const layers = { function: "core.layers" };

    it("warns of a tab, a start-up tab or a function the map would drop", () => {
        const found = check({
            defaultTab: "nowhere",
            tabs: [
                { id: "a", items: [layers, { separator: true }] },
                { id: "b", items: [layers] },
                { id: "a", items: [{ function: "legend.panel" }] },
            ],
            settings: [layers, layers],
        });
        expect(found.map((f) => [f.severity, f.key, f.pointer, f.detail])).toEqual([
            ["warning", "studio.check.menu-duplicate", "/tabs/1/items/0/function", "core.layers"],
            ["warning", "studio.check.duplicate-id", "/tabs/2/id", "a"],
            ["warning", "studio.check.menu-default", "/defaultTab", "nowhere"],
            ["warning", "studio.check.menu-duplicate", "/settings/1/function", "core.layers"],
        ]);
    });

    it("says nothing of a right menu, nor of a profile without one", () => {
        const menu = { defaultTab: "a", tabs: [{ id: "a", items: [layers] }], bottom: [layers] };
        expect(check(menu)).toEqual([]);
        expect(checkMenu(files({}))).toEqual([]);
    });

    it("names a function taken from an object like any other, its name cut", () => {
        const id = `__proto__.${"x".repeat(5000)}`;
        const items = [{ function: id }, { function: id }, { function: "constructor" }];
        const found = check({ tabs: [{ id: "constructor", items }] });
        expect(found.map((f) => f.pointer)).toEqual(["/tabs/0/items/1/function"]);
        expect(found[0]?.detail).toHaveLength(256);
    });

    it("bears a menu of any shape", () => {
        expect(check({ tabs: [null, 3, { items: "x" }], bottom: {}, settings: [[]] })).toEqual([]);
    });
});

describe("checkLayers — an id read from the file", () => {
    it("names an invalid id cleaned and bounded, whatever it holds", () => {
        const found = checkLayers(
            files({
                "config/core/layers.json": {
                    layers: [
                        { id: `\u202E${"i".repeat(5000)}`, configFile: "layers/a/a_config.json" },
                        { id: { nested: true }, configFile: "layers/a/a_config.json" },
                    ],
                },
                "layers/a/a_config.json": {},
            })
        );
        const details = found.map((f) => f.detail ?? "");
        expect(details[0]).toBe(`${"i".repeat(255)}…`);
        expect(details.every((d) => Array.from(d).length <= 256)).toBe(true);
    });
});

describe("checkLayer", () => {
    const config = (extra: JsonObject) =>
        files({ "layers/a/a_config.json": { id: "a", ...extra } });

    it("refuses two source families at once", () => {
        const found = checkLayer(
            "a",
            config({ data: { file: "a.geojson", dataUrl: "https://x/y" } }),
            new Map([["layers/a/data/a.geojson", asset("layers/a/data/a.geojson")]])
        );
        expect(keys(found)).toContain("studio.check.two-sources");
    });

    it("finds a data file shared from another layer, `../` read from the profile folder", () => {
        const shared = config({ data: { directory: "../layers/b/data", file: "b.geojson" } });
        const path = "layers/b/data/b.geojson";
        expect(keys(checkLayer("a", shared, new Map([[path, asset(path)]])))).not.toContain(
            "studio.check.missing"
        );
        expect(keys(checkLayer("a", shared, new Map()))).toContain("studio.check.missing");
    });

    it("refuses a FlatGeobuf file the draft lacks, and leaves its address alone", () => {
        const fgb = (url: string) =>
            files({ "layers/a/a_config.json": { id: "a", plugin: "flatgeobuf", data: { url } } });
        const path = "layers/a/data/a.fgb";
        expect(keys(checkLayer("a", fgb(path), new Map()))).toContain("studio.check.missing");
        expect(keys(checkLayer("a", fgb(path), new Map([[path, asset(path)]])))).not.toContain(
            "studio.check.missing"
        );
        expect(keys(checkLayer("a", fgb("https://x/a.fgb"), new Map()))).not.toContain(
            "studio.check.missing"
        );
    });

    it("reads vector tiles as the map does: disarmed they are no source, armed the file is their fallback", () => {
        const data = new Map([["layers/a/data/a.geojson", asset("layers/a/data/a.geojson")]]);
        const disarmed = { file: "a.geojson", vectorTiles: { enabled: false, layerName: "a" } };
        const armed = {
            file: "a.geojson",
            vectorTiles: { enabled: true, tilesUrl: "https://t/{z}" },
        };
        expect(keys(checkLayer("a", config({ data: disarmed }), data))).not.toContain(
            "studio.check.two-sources"
        );
        expect(keys(checkLayer("a", config({ data: armed }), data))).not.toContain(
            "studio.check.two-sources"
        );
        expect(sourceKindOf({ data: disarmed })).toBe("file");
        expect(sourceKindOf({ data: armed })).toBe("vectorTiles");
    });

    it("refuses a data file the draft lacks, and a style file it lacks", () => {
        const found = checkLayer(
            "a",
            config({
                data: { directory: "data", file: "a.geojson" },
                styles: { available: [{ id: "s", file: "s.json" }] },
            }),
            new Map()
        );
        expect(found.map((f) => f.detail)).toEqual([
            "layers/a/data/a.geojson",
            "layers/a/styles/s.json",
        ]);
    });

    it("leaves an address alone and warns on a server-absolute path", () => {
        const found = checkLayer("a", config({ data: { file: "/srv/a.geojson" } }), new Map());
        expect(keys(found)).toEqual(["studio.check.root-path"]);
    });

    it("names the plugins a layer needs", () => {
        const found = checkLayer(
            "a",
            config({ plugin: "flatgeobuf", url: "https://x/a.fgb" }),
            new Map()
        );
        expect(found).toEqual([
            expect.objectContaining({ key: "studio.check.plugin", detail: "flatgeobuf" }),
        ]);
    });

    it("refuses a style attribute the inspected data does not carry", () => {
        const summary = {
            count: 1,
            fields: [
                {
                    name: "kind",
                    type: "string",
                    present: 1,
                    values: ["a"],
                    distinct: 1,
                    distinctCapped: false,
                },
            ],
        };
        const all = files({
            "layers/a/a_config.json": {
                id: "a",
                data: { file: "a.geojson" },
                styles: { available: [{ id: "s", file: "s.json" }] },
            },
            "layers/a/styles/s.json": {
                label: { field: "name" },
                styleRules: [{ when: { field: "properties.kind" } }, { when: { field: "region" } }],
            },
        });
        const found = checkLayer(
            "a",
            all,
            new Map([["layers/a/data/a.geojson", asset("layers/a/data/a.geojson", 10, summary)]])
        );
        expect(found.map((f) => f.detail)).toEqual(["name", "region"]);
        // An empty file says nothing of its fields: a plugin may fill the layer at run time.
        const empty = { ...summary, count: 0, fields: [] };
        const none = checkLayer(
            "a",
            all,
            new Map([["layers/a/data/a.geojson", asset("layers/a/data/a.geojson", 10, empty)]])
        );
        expect(none.map((f) => f.key)).not.toContain("studio.check.field");
    });

    it("judges a graduated block's field too, counting the fields a join adds", () => {
        const summary = {
            count: 1,
            fields: [
                {
                    name: "code",
                    type: "string",
                    present: 1,
                    values: ["a"],
                    distinct: 1,
                    distinctCapped: false,
                },
            ],
        };
        const layer = (join?: JsonObject) =>
            files({
                "layers/a/a_config.json": {
                    id: "a",
                    data: { file: "a.geojson" },
                    styles: { available: [{ id: "s", file: "s.json" }] },
                    ...(join ? { join } : {}),
                },
                "layers/a/styles/s.json": { classes: { field: "taux" } },
            });
        const data = new Map([
            ["layers/a/data/a.geojson", asset("layers/a/data/a.geojson", 10, summary)],
        ]);
        expect(checkLayer("a", layer(), data).map((f) => f.pointer)).toEqual(["/classes/field"]);
        const joined = layer({ fields: { taux: { column: "V", type: "number" } } });
        expect(checkLayer("a", joined, data)).toEqual([]);
    });

    it("counts the fields a spatial join writes on the layer, unless the plugin is off", () => {
        const summary = {
            count: 1,
            fields: [
                {
                    name: "code",
                    type: "string",
                    present: 1,
                    values: ["a"],
                    distinct: 1,
                    distinctCapped: false,
                },
            ],
        };
        const draft = (block?: JsonObject) =>
            files({
                "layers/a/a_config.json": {
                    id: "a",
                    data: { file: "a.geojson" },
                    styles: { available: [{ id: "s", file: "s.json" }] },
                },
                "layers/a/styles/s.json": { classes: { field: "nb" } },
                ...(block ? { "config/plugins/spatial-join.json": block } : {}),
            });
        const data = new Map([
            ["layers/a/data/a.geojson", asset("layers/a/data/a.geojson", 10, summary)],
        ]);
        const join = (contours: string) => ({
            id: "j",
            points: "p",
            contours,
            aggregates: [{ op: "count", as: "nb" }],
        });
        const pointers = (block?: JsonObject) =>
            checkLayer("a", draft(block), data).map((f) => f.pointer);
        expect(pointers()).toEqual(["/classes/field"]);
        expect(pointers({ joins: [join("a")] })).toEqual([]);
        expect(pointers({ joins: [join("b")] })).toEqual(["/classes/field"]);
        expect(pointers({ enabled: false, joins: [join("a")] })).toEqual(["/classes/field"]);
    });

    it("warns when the card's title names no declared field", () => {
        const layer = (titleField: string) =>
            files({
                "layers/a/a_config.json": {
                    id: "a",
                    attributes: { titleField, fields: [{ field: "properties.nom" }] },
                },
            });
        const keys = (found: { key: string }[]) => found.map((f) => f.key);
        expect(keys(checkLayer("a", layer("type"), new Map()))).toEqual([
            "studio.check.title-field",
        ]);
        expect(checkLayer("a", layer("properties.nom"), new Map())).toEqual([]);
        expect(checkLayer("a", layer("nom"), new Map())).toEqual([]);
    });
});

describe("checkStartView", () => {
    const point = (x: number, y: number, count = 1) =>
        asset("layers/a/data/a.geojson", 10, { count, fields: [], bbox: [x, y, x, y] });
    const profile = (map: JsonObject) => files({ "profile.json": { id: "p", map } });
    const ARGENTINA = {
        bounds: [
            [-55, -75],
            [-21, -53],
        ],
    };

    it("warns when no data lies in the bounds the map starts on", () => {
        const found = checkStartView(profile(ARGENTINA), new Map([["a", point(2, 48)]]));
        expect(found).toHaveLength(1);
        expect(found[0]?.severity).toBe("warning");
        expect(found[0]?.key).toBe("studio.check.start-view");
    });

    it("says nothing when some data is in view, without data, or on a center and zoom", () => {
        const inside = point(-60, -40);
        expect(checkStartView(profile(ARGENTINA), new Map([["a", inside]]))).toEqual([]);
        expect(checkStartView(profile(ARGENTINA), new Map())).toEqual([]);
        expect(checkStartView(profile(ARGENTINA), new Map([["a", point(2, 48, 0)]]))).toEqual([]);
        const world = profile({ center: [20, 0], zoom: 2 });
        expect(checkStartView(world, new Map([["a", point(2, 48)]]))).toEqual([]);
    });
});

describe("checkWeight", () => {
    it("warns on a heavy file and a heavy total, never errs", () => {
        const heavy = asset("layers/a/data/a.geojson", 10 * 1024 * 1024 + 1);
        const found = checkWeight(
            new Map(
                Array.from({ length: 5 }, (_, i) => [
                    `p${i}`,
                    { ...heavy, path: `layers/a/data/a${i}.geojson` },
                ])
            )
        );
        expect(found.every((f) => f.severity === "warning")).toBe(true);
        expect(keys(found)).toContain("studio.check.heavy-profile");
    });
});

describe("validate — modules against their declared parameters", () => {
    const descriptor: Descriptor = {
        format: 1,
        files: {},
        outside: [],
        modules: {
            legend: {
                origin: "plugin",
                params: [
                    {
                        key: "position",
                        type: "string",
                        widget: "select",
                        enum: ["left", "right"],
                        help: "",
                        status: "used",
                    },
                    {
                        key: "opacity",
                        type: "number",
                        widget: "number",
                        min: 0,
                        max: 1,
                        help: "",
                        status: "used",
                    },
                    {
                        key: "enabled",
                        type: "boolean",
                        widget: "checkbox",
                        help: "",
                        status: "used",
                    },
                ],
            },
        },
    };

    it("refuses a wrong type, a value off its list and one out of bounds", () => {
        const { errors } = validate(
            createEmptyDraft("p"),
            files({
                "config/plugins/legend.json": { position: "top", opacity: 2, enabled: "yes" },
            }),
            {},
            descriptor
        );
        expect(keys(errors)).toEqual([
            "studio.check.enum",
            "studio.check.range",
            "studio.check.type",
        ]);
    });
});
