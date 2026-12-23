/**
 * `layer-stored-data.ts` copies two rules of the core's preparation — the core does not publish
 * the modules that hold them. Both sides run here on the same table: the first configuration on
 * which they differ reddens, so the « Cache » column cannot be judged on another address than
 * the one the preparation wrote.
 *
 * Node environment: under the DOM one, `import.meta.url` is an `http:` address, which the
 * loader cannot import from. Nothing here touches the DOM.
 *
 * @vitest-environment node
 */
import { describe, it, expect } from "vitest";
import { layerStoredData, storedDataAddress } from "../cache/layer-selector/layer-stored-data.js";

// The originals are loaded by URL, not by a static import: they live outside this package's
// `rootDir`, and the suites' type-check refuses a file it cannot own.
interface CoreDataPath {
    layerDataPath(config: unknown): string | null;
}
interface CoreEnumerator {
    ResourceEnumerator: {
        _addCompanionResources(
            resources: Array<{ url: string; type: string }>,
            layerConfig: unknown,
            profileRoot: string,
            layerIdPart: { layerId?: string }
        ): void;
    };
}
const DATA_PATH_RULE = new URL(
    "../../../../core/src/utils/general/layer-data-path.ts",
    import.meta.url
).href;
const ENUMERATOR = new URL(
    "../../../../core/src/capabilities/offline/cache/resource-enumerator.ts",
    import.meta.url
).href;
const dataPath = (await import(/* @vite-ignore */ DATA_PATH_RULE)) as CoreDataPath;
const enumerator = (await import(/* @vite-ignore */ ENUMERATOR)) as CoreEnumerator;

/** Configurations with no plugin file: the data-file rule alone decides. */
const FILE_CONFIGS: unknown[] = [
    { data: { file: "a.geojson" } },
    { data: { directory: "raw", file: "a.json" } },
    { data: { directory: "", file: "a.json" } },
    { data: { file: "https://open.test/a.geojson" } },
    { data: { file: "../shared/a.geojson" } },
    { dataFile: "data/a.geojson" },
    { dataFile: "data/a.geojson", data: { file: "b.geojson" } },
    { data: { file: "" } },
    { data: { raster: { kind: "wms", url: "https://wms.test/wms" } } },
    { data: "a.geojson" },
    { type: "tile" },
    {},
    null,
];

/** Plugin configurations: which file, if any, the preparation downloads whole. */
const PLUGIN_CONFIGS: unknown[] = [
    { plugin: "flatgeobuf", data: { url: "layers/a/data/a.fgb" } },
    { plugin: "flatgeobuf", data: { url: "layers/a/data/a.FGB?v=2" } },
    { plugin: "flatgeobuf", data: { url: "/shared/a.fgb" } },
    { plugin: "flatgeobuf", data: { url: "https://open.test/a.fgb" } },
    { plugin: "flatgeobuf", data: { url: "layers/a/data/a.fgb", bbox: [0, 0, 1, 1] } },
    { plugin: "flatgeobuf", data: { url: "layers/a/data/a.fgbx" } },
    { plugin: "cog", data: { url: "https://open.test/a.tif" } },
    { data: { url: "layers/a/data/a.fgb" } },
    { plugin: 3, data: { url: "layers/a/data/a.fgb" } },
];

describe("layer-stored-data — parity with the core's preparation", () => {
    it("names a layer's data file like the core's `layerDataPath`", () => {
        for (const config of FILE_CONFIGS) {
            const stored = layerStoredData(config);
            expect(stored.kind === "file" ? stored.path : null, JSON.stringify(config)).toBe(
                dataPath.layerDataPath(config)
            );
        }
    });

    it("stores a plugin file where the core's enumerator pushes it, and only then", () => {
        const profile = { base: "profiles", profileId: "p" };
        for (const config of PLUGIN_CONFIGS) {
            const pushed: Array<{ url: string; type: string }> = [];
            enumerator.ResourceEnumerator._addCompanionResources(pushed, config, "profiles/p", {});
            const stored = layerStoredData(config);
            const mine = stored.kind === "wholeFile" ? [storedDataAddress(stored, profile)] : [];
            expect(mine, JSON.stringify(config)).toEqual(pushed.map((resource) => resource.url));
        }
    });
});
