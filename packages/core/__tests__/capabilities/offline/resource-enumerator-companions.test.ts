/**
 * Guard — the offline list carries the files a layer reads BESIDE its `data.file`: the tables of
 * its join, and the FlatGeobuf file of a plugin layer.
 *
 * Neither was enumerated: the layer was offered, ticked and reported as prepared, then came
 * back off the network without its joined fields, or not at all.
 *
 * Both branches are exercised — a layer carrying a `configFile` (its config is fetched) and a
 * `layerTemplates` instance (its config is inline) — for the reason written in
 * `resource-enumerator-styles.test.ts`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const { ResourceEnumerator } =
    await import("../../../src/capabilities/offline/cache/resource-enumerator.js");

type Res = { url: string; type: string; priority?: number; layerId?: string };

/** Calls one of the enumerator's private helpers on the enumerator itself. */
function callPrivate(name: string, ...args: unknown[]): unknown {
    const helper = (ResourceEnumerator as never as Record<string, unknown>)[name];
    if (typeof helper !== "function") throw new TypeError(`no helper ${name}`);
    return (helper as (...a: unknown[]) => unknown).apply(ResourceEnumerator, args);
}

/** Runs the companion helper on one raw layer config. */
function companions(config: unknown): Res[] {
    const resources: Res[] = [];
    callPrivate("_addCompanionResources", resources, config, "../profiles/demo", {
        layerId: "couche",
    });
    return resources;
}

const JOINED = {
    data: { file: "pays.geojson" },
    join: {
        table: { url: "profiles/demo/layers/pays/data/pays.csv", format: "csv" },
        recode: { table: { url: "profiles/demo/layers/pays/data/codes.csv" }, from: "a", to: "b" },
    },
};

const PLUGIN_FILE = {
    plugin: "flatgeobuf",
    data: { url: "layers/lacs/data/lacs.fgb", limit: 5000 },
};

afterEach(() => vi.unstubAllGlobals());

describe("offline enumeration — files read beside the data file", () => {
    it("🛑 the join table and its recode table are listed, as the join addresses them", () => {
        expect(companions(JOINED)).toEqual([
            {
                url: "profiles/demo/layers/pays/data/pays.csv",
                type: "data",
                priority: 3,
                layerId: "couche",
            },
            {
                url: "profiles/demo/layers/pays/data/codes.csv",
                type: "data",
                priority: 3,
                layerId: "couche",
            },
        ]);
    });

    it("🛑 a table written relative to the profile is listed under the profile folder", () => {
        const placed = companions({
            data: { file: "pays.geojson" },
            join: {
                table: { url: "layers/pays/data/pays.csv", format: "csv" },
                recode: { table: { url: "layers/pays/data/codes.csv" }, from: "a", to: "b" },
            },
        });
        // The address the join engine reads: without it the table is fetched at one URL and
        // cached under another, and the layer comes back offline without its joined fields.
        expect(placed.map((r) => r.url)).toEqual([
            "../profiles/demo/layers/pays/data/pays.csv",
            "../profiles/demo/layers/pays/data/codes.csv",
        ]);
    });

    it("🛑 a plugin layer's FlatGeobuf file is listed under the profile folder, as binary", () => {
        expect(companions(PLUGIN_FILE)).toEqual([
            {
                url: "../profiles/demo/layers/lacs/data/lacs.fgb",
                type: "binary",
                priority: 3,
                layerId: "couche",
            },
        ]);
    });

    it("a file read by byte ranges, or of another format, is left out", () => {
        const ranged = { ...PLUGIN_FILE, data: { ...PLUGIN_FILE.data, bbox: [0, 0, 1, 1] } };
        expect(companions(ranged)).toEqual([]);
        expect(companions({ plugin: "cog", data: { url: "layers/mnt/data/mnt.tif" } })).toEqual([]);
        // `data.url` without `plugin` is not a plugin layer's file.
        expect(companions({ data: { url: "layers/lacs/data/lacs.fgb" } })).toEqual([]);
        expect(companions(undefined)).toEqual([]);
    });

    it("🛑 a layer carrying a configFile gets them — the fetched-config branch", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => ({
                ok: true,
                status: 200,
                json: async () => ({ ...PLUGIN_FILE, join: JOINED.join }),
            }))
        );
        const resources: Res[] = [];
        await callPrivate(
            "_addConfigFileResources",
            resources,
            { id: "lacs", configFile: "layers/lacs/lacs_config.json" },
            "demo",
            "../profiles",
            { layerId: "lacs" }
        );
        const urls = resources.map((r) => r.url);
        expect(urls).toContain("../profiles/demo/layers/lacs/data/lacs.fgb");
        expect(urls).toContain("profiles/demo/layers/pays/data/pays.csv");
    });

    it("🛑 a layerTemplates instance gets them too — the inline-config branch", () => {
        const resources: Res[] = [];
        callPrivate(
            "_addInlineConfigResource",
            resources,
            { id: "pays", inlineConfig: JOINED },
            "demo",
            "../profiles",
            { layerId: "pays" }
        );
        expect(resources.map((r) => r.url)).toContain("profiles/demo/layers/pays/data/pays.csv");
    });
});
