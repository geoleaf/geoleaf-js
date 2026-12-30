/**
 * The assembly of a profile bundle, through an injected reader.
 *
 * Fixtures pin each rule; the demo profiles of the repository prove the assembly against real
 * sources. Template instances — which carry no `configFile` and are the half a naive walk of the
 * layers misses while looking right — are proven on disk by a profile written for the test: no
 * shipped profile is bound to carry one, and a loop that judges none proves nothing.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
    assembleBundle,
    BUNDLE_FILENAME,
    BUNDLE_VERSION,
    isModularProfile,
    type JsonRecord,
} from "../index.js";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");

/** A reader over an in-memory profile: path → parsed JSON. */
function readerOf(files: Record<string, unknown>): (p: string) => unknown {
    return (p) => files[p];
}

/** A reader over a profile directory on disk, `null` for an absent or unreadable file. */
function diskReader(dir: string): (p: string) => unknown {
    return (p) => {
        try {
            return JSON.parse(fs.readFileSync(path.join(dir, p), "utf-8"));
        } catch {
            return null;
        }
    };
}

describe("isModularProfile", () => {
    it("holds a profile with a Files object, or a version from 1.2", () => {
        expect(isModularProfile({ Files: {} })).toBe(true);
        expect(isModularProfile({ version: "1.2.0" })).toBe(true);
        expect(isModularProfile({ version: "2.0" })).toBe(true);
    });

    it("refuses an older or unreadable version, and a profile without either", () => {
        expect(isModularProfile({ version: "1.1" })).toBe(false);
        expect(isModularProfile({ version: "v-next" })).toBe(false);
        expect(isModularProfile({})).toBe(false);
    });
});

describe("assembleBundle — sections", () => {
    it("returns null for a profile that is not modular", () => {
        expect(assembleBundle({ version: "1.0" }, "old", readerOf({}))).toBeNull();
    });

    it("writes the sections it could read, in a fixed key order", () => {
        const profile = {
            Files: {
                uiFile: "config/core/ui.json",
                menuFile: "config/core/menu.json",
                themesFile: "config/core/themes.json",
                basemapsFile: "config/core/basemaps.json",
                mappingFile: "config/core/missing.json",
            },
        };
        const bundle = assembleBundle(
            profile,
            "demo",
            readerOf({
                "config/core/ui.json": { ui: {} },
                "config/core/menu.json": { tabs: [] },
                "config/core/themes.json": { themes: [] },
                "config/core/basemaps.json": { basemaps: {} },
            })
        );
        expect(Object.keys(bundle ?? {})).toEqual([
            "_bundleVersion",
            "_profileId",
            "themes",
            "basemaps",
            "ui",
            "menu",
        ]);
        expect(bundle?._bundleVersion).toBe(BUNDLE_VERSION);
        expect(bundle?._profileId).toBe("demo");
    });

    it("reads each module file, and skips a blank path or an unreadable file", () => {
        const profile = {
            Files: { modules: { legend: "config/plugins/legend.json", table: "", gone: "x.json" } },
        };
        const bundle = assembleBundle(
            profile,
            "demo",
            readerOf({ "config/plugins/legend.json": { enabled: true } })
        );
        expect(bundle?.modules).toEqual({ legend: { enabled: true } });
        const none = assembleBundle(
            { Files: { modules: { gone: "x.json" } } },
            "demo",
            readerOf({})
        );
        expect(none && "modules" in none).toBe(false);
    });

    it("names the bundle file the deploy script writes", () => {
        expect(BUNDLE_FILENAME).toBe("profile-bundle.json");
    });
});

describe("assembleBundle — layers and styles", () => {
    const layersFile = {
        layers: [
            { id: "roads", configFile: "layers/roads/roads_config.json" },
            { id: "inline-only" },
        ],
        layerTemplates: [
            {
                templateId: "rain",
                template: {
                    styles: { directory: "styles", default: "base.json", available: [] },
                },
                instances: [{ id: "rain-may" }, { id: "rain-april" }],
            },
        ],
    };
    const roadsConfig = {
        styles: {
            directory: "looks",
            default: "night.json",
            available: [{ id: "day", file: "day.json" }, { file: "dusk.json" }],
        },
    };
    const files: JsonRecord = {
        "config/core/layers.json": layersFile,
        "layers/roads/roads_config.json": roadsConfig,
        "layers/roads/looks/day.json": { fill: "day" },
        "layers/roads/looks/dusk.json": { fill: "dusk" },
        "layers/roads/looks/night.json": { fill: "night" },
        "layers/rain-may/styles/base.json": { fill: "may" },
        "layers/rain-april/styles/base.json": { fill: "april" },
    };
    const bundle = assembleBundle(
        { Files: { layersFile: "config/core/layers.json" } },
        "demo",
        readerOf(files)
    );

    it("keeps the layers file as read, and the configs of the layers that point to one", () => {
        expect(bundle?.layersFile).toEqual(layersFile);
        expect(bundle?.layerConfigs).toEqual({ roads: roadsConfig });
    });

    it("reads available styles, then a default that names another file, under the layer's directory", () => {
        expect(bundle?.layerStyleDocuments?.["roads"]).toEqual({
            day: { fill: "day" },
            dusk: { fill: "dusk" },
            night: { fill: "night" },
        });
    });

    it("reads the styles of template instances, which carry no configFile", () => {
        const docs = bundle?.layerStyleDocuments ?? {};
        expect(docs["rain-may"]).toEqual({ base: { fill: "may" } });
        expect(docs["rain-april"]).toEqual({ base: { fill: "april" } });
    });

    it("sorts both key levels, so the same sources give the same bytes", () => {
        const docs = bundle?.layerStyleDocuments ?? {};
        expect(Object.keys(docs)).toEqual(["rain-april", "rain-may", "roads"]);
        expect(Object.keys(docs["roads"] as JsonRecord)).toEqual(["day", "dusk", "night"]);
    });

    it("leaves out a layer whose style documents cannot be read, and an instance without id", () => {
        const sparse = assembleBundle(
            { Files: { layersFile: "layers.json" } },
            "demo",
            readerOf({
                "layers.json": {
                    layers: [{ id: "a", configFile: "a.json" }],
                    layerTemplates: [{ template: {}, instances: [{}] }, "junk"],
                },
                "a.json": { styles: { available: [{ id: "x" }] } },
            })
        );
        expect(sparse && "layerStyleDocuments" in sparse).toBe(false);
        expect(sparse?.layerConfigs).toEqual({ a: { styles: { available: [{ id: "x" }] } } });
    });
});

describe("assembleBundle — keys read from a profile", () => {
    it("never turns __proto__, constructor or prototype into a property, at any level", () => {
        // JSON.parse makes `__proto__` an OWN key: written with `x[k] = …` it would re-parent
        // the section instead of becoming a property of it.
        const profile = JSON.parse(
            '{"Files":{"layersFile":"l.json","modules":{"__proto__":"m.json","legend":"m.json"}}}'
        ) as JsonRecord;
        const files: Record<string, unknown> = {
            "m.json": { polluted: true },
            "l.json": JSON.parse(
                '{"layers":[{"id":"__proto__","configFile":"c.json"},{"id":"roads","configFile":"c.json"}],' +
                    '"layerTemplates":[{"template":{"styles":{"available":[{"id":"constructor","file":"s.json"}]}},' +
                    '"instances":[{"id":"prototype"},{"id":"rivers"}]}]}'
            ),
            "c.json": {
                styles: {
                    available: [
                        { id: "__proto__", file: "s.json" },
                        { id: "day", file: "s.json" },
                    ],
                },
            },
            "layers/rivers/styles/s.json": { kind: "line" },
            "layers/roads/styles/s.json": { kind: "line" },
        };
        const bundle = assembleBundle(profile, "p", readerOf(files)) as unknown as JsonRecord;
        const sections = ["modules", "layerConfigs", "layerStyleDocuments"].map(
            (k) => bundle[k] as JsonRecord
        );
        for (const section of sections) {
            expect(Object.getPrototypeOf(section)).toBe(Object.prototype);
            expect(
                Object.keys(section).some((k) =>
                    ["__proto__", "constructor", "prototype"].includes(k)
                )
            ).toBe(false);
        }
        expect(Object.keys(bundle["modules"] as JsonRecord)).toEqual(["legend"]);
        expect(Object.keys(bundle["layerConfigs"] as JsonRecord)).toEqual(["roads"]);
        // `rivers` asked for one style only, under a refused id: nothing is left to bundle for it.
        expect(bundle["layerStyleDocuments"]).toEqual({ roads: { day: { kind: "line" } } });
        expect(({} as JsonRecord)["polluted"]).toBeUndefined();
    });
});

/**
 * Assembles the profile in `dir` and holds that every styled layer and every template instance
 * that has a folder got its style documents.
 *
 * @returns How many template instances were judged — `0` for a profile without templates.
 */
function expectStylesOnDisk(dir: string, id: string): number {
    const read = diskReader(dir);
    const profile = read("profile.json") as JsonRecord;
    const bundle = assembleBundle(profile, id, read);
    expect(bundle).not.toBeNull();
    const layers = (bundle?.layersFile ?? {}) as JsonRecord;
    const instances = (Array.isArray(layers["layerTemplates"]) ? layers["layerTemplates"] : [])
        .flatMap((t: JsonRecord) => (Array.isArray(t["instances"]) ? t["instances"] : []))
        .map((i: JsonRecord) => i["id"])
        // An instance with no folder on disk has no style file to read: `_reference` declares
        // fixtures of that shape on purpose.
        .filter(
            (instanceId): instanceId is string =>
                typeof instanceId === "string" &&
                fs.existsSync(path.join(dir, "layers", instanceId))
        );
    const withStyles = Object.keys(bundle?.layerStyleDocuments ?? {});
    for (const instance of instances) expect(withStyles).toContain(instance);
    for (const [layerId, config] of Object.entries(bundle?.layerConfigs ?? {})) {
        if ((config as JsonRecord)["styles"]) expect(withStyles).toContain(layerId);
    }
    return instances.length;
}

describe("assembleBundle — the demo profiles of the repository", () => {
    const profilesDir = path.join(REPO, "profiles");
    const ids = fs
        .readdirSync(profilesDir, { withFileTypes: true })
        .filter((e) => e.isDirectory() && e.name !== "schemas")
        .map((e) => e.name);

    it("finds demo profiles to read — an empty corpus would prove nothing", () => {
        expect(ids.length).toBeGreaterThan(0);
    });

    it.each(ids)("%s: every styled layer gets its styles", (id) => {
        expectStylesOnDisk(path.join(profilesDir, id), id);
    });
});

describe("assembleBundle — template instances read from a directory", () => {
    let dir = "";

    /** Writes one JSON file of the profile, creating its folders. */
    function write(rel: string, value: unknown): void {
        const file = path.join(dir, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(value), "utf-8");
    }

    beforeAll(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), "profile-bundle-templates-"));
        const styles = {
            directory: "styles",
            default: "default.json",
            available: [{ id: "default", label: "Default", file: "default.json" }],
        };
        write("profile.json", {
            id: "templated",
            version: "1.2.0",
            Files: { layersFile: "config/core/layers.json" },
        });
        write("config/core/layers.json", {
            layers: [{ id: "regions", configFile: "layers/regions/regions_config.json" }],
            layerTemplates: [
                {
                    templateId: "rainfall",
                    template: { geometry: "polygon", styles },
                    instances: [{ id: "rainfall_01" }, { id: "rainfall_02" }],
                },
            ],
        });
        write("layers/regions/regions_config.json", { id: "regions", styles });
        for (const layerId of ["regions", "rainfall_01", "rainfall_02"]) {
            write(`layers/${layerId}/styles/default.json`, { id: "default", layer: layerId });
        }
    });

    afterAll(() => {
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it("gives every instance its styles, and judges both instances", () => {
        expect(expectStylesOnDisk(dir, "templated")).toBe(2);
        const bundle = assembleBundle(
            diskReader(dir)("profile.json") as JsonRecord,
            "templated",
            diskReader(dir)
        );
        expect(bundle?.layerStyleDocuments).toMatchObject({
            rainfall_01: { default: { layer: "rainfall_01" } },
            rainfall_02: { default: { layer: "rainfall_02" } },
            regions: { default: { layer: "regions" } },
        });
    });
});
