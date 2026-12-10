// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — validation
 * © 2026 Mattieu Pottier — MIT License
 *
 * One case per check, each seen red: the schemas compiled at build time, the parameters of a
 * module, and the checks no schema can make.
 */
/// <reference path="../virtual-validators.d.ts" />
import { describe, expect, it } from "vitest";

import { type DataAsset } from "../domain/assets.js";
import { checkAddresses, checkLayer, checkLayers, checkWeight } from "../domain/checks.js";
import type { JsonObject } from "../domain/json.js";
import type { Descriptor } from "../services/descriptor.js";
import { loadValidators, validate } from "../services/validate.js";
import { createEmptyDraft } from "../domain/draft.js";
import { sourceKindOf } from "../domain/source.js";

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
            .filter((f) => f.key === "studio.check.schema")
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
        expect(validators["profile"]?.({ id: "p", label: "P" })).toBe(true);
        const bad = validators["profile"];
        expect(bad?.({ id: 3 })).toBe(false);
        expect(bad?.errors?.[0]?.instancePath).toBe("/id");
    });

    it("leave the root configuration out: it is not a file of a profile", async () => {
        const compiled = Object.keys(await import("virtual:studio-validators"));
        expect(compiled).not.toContain("geoleafConfig");
        // Every schema the build compiled is one the studio uses, and the reverse.
        expect(compiled.filter((k) => k !== "default").sort()).toEqual(
            Object.keys(await loadValidators()).sort()
        );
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
                },
            })
        );
        expect(found.map((f) => [f.severity, f.key, f.pointer])).toEqual([
            ["error", "studio.check.scheme", "/a"],
            ["error", "studio.check.scheme", "/b"],
            ["error", "studio.check.scheme", "/c"],
            ["warning", "studio.check.http", "/d"],
            ["warning", "studio.check.key", "/e"],
        ]);
        expect(JSON.stringify(found)).not.toContain("s3cr3t");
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
