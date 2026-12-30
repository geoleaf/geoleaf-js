// @vitest-environment node
/*!
 * @geoleaf/profile-kit — data files, sources and their snapshots
 * © 2026 Mattieu Pottier — MIT License
 */
import { describe, expect, it } from "vitest";

import {
    addLayer,
    assetFileName,
    createEmptyDraft,
    createFile,
    type DataAsset,
    declareSource,
    execute,
    fromSnapshot,
    layerAssets,
    materialize,
    MAX_FILE_BYTES,
    modifiedPaths,
    pluginsRequiredBy,
    pluginsRequiredByBasemaps,
    type ProfileDraft,
    putAsset,
    rasterDrops,
    readAsset,
    removeAsset,
    removeLayer,
    removeLayerData,
    removeSprite,
    setRealtime,
    SOURCE_POINTERS,
    sourceEntries,
    sourceKindOf,
    startSession,
    toSnapshot,
    totalAssetBytes,
    undo,
    useSprite,
} from "../index.js";

const KEY_A = "a".repeat(64);
const KEY_B = "b".repeat(64);
const CONFIG = "layers/sites/sites_config.json";

function asset(path: string, key = KEY_A, size = 10): DataAsset {
    return { path, key, size, mediaType: "application/geo+json" };
}

function withLayer(): ProfileDraft {
    return addLayer("sites").apply(createEmptyDraft("demo"));
}

/**
 * The layer configuration as it will be written, no default applied — without the name and the
 * styles block every new layer is created with, which no source command touches, and without the
 * rank a first source gives (`draw-rank.test.ts`).
 */
function config(draft: ProfileDraft) {
    const {
        label: _label,
        styles: _styles,
        zIndex: _zIndex,
        ...rest
    } = materialize(draft.files.get(CONFIG)!, () => undefined);
    return rest;
}

describe("assets — names, paths, sizes", () => {
    it.each([
        ["Stations Vélo (2026).GPX", "geojson", "stations-velo-2026.geojson"],
        ["../../etc/passwd", "geojson", "passwd.geojson"],
        ["C:\\\\tmp\\\\a.KML", "geojson", "a.geojson"],
        ["...", "fgb", "data.fgb"],
        // A device name of Windows is no file name: it opens the console there.
        ["CON", "svg", "data.svg"],
        [`${"x".repeat(100)}.json`, "geojson", `${"x".repeat(64)}.geojson`],
    ])("names %j as a profile file", (original, ext, expected) => {
        expect(assetFileName(original, ext)).toBe(expected);
    });

    it.each([
        ["layers/sites/data/a.geojson", true],
        ["icons/sprite.svg", true],
        ["layers/sites/a.geojson", false],
        ["layers/Sites/data/a.geojson", false],
        ["layers/sites/data/x/a.geojson", false],
        ["config/core/a.json", false],
    ])("accepts %s as a data file path: %s", (path, ok) => {
        expect(readAsset(asset(path)) !== null).toBe(ok);
    });

    it("sums the sizes, leaving out the file being replaced", () => {
        const assets = new Map([
            ["icons/a.svg", asset("icons/a.svg", KEY_A, 3)],
            ["icons/b.svg", asset("icons/b.svg", KEY_B, 4)],
        ]);
        expect(totalAssetBytes(assets)).toBe(7);
        expect(totalAssetBytes(assets, (p) => p === "icons/b.svg")).toBe(3);
    });

    it.each([
        ["a traversing path", { ...asset("icons/a.svg"), path: "icons/../../x" }],
        ["a path outside the data folders", { ...asset("icons/a.svg"), path: "config/a.json" }],
        ["a key that is not a digest", { ...asset("icons/a.svg"), key: "../x" }],
        ["a negative size", { ...asset("icons/a.svg"), size: -1 }],
        ["a size over the limit", { ...asset("icons/a.svg"), size: MAX_FILE_BYTES + 1 }],
        ["a summary that is a list", { ...asset("icons/a.svg"), summary: [] }],
        ["not an object", "icons/a.svg"],
    ])("refuses a stored data file with %s", (_name, stored) => {
        expect(readAsset(stored)).toBeNull();
    });
});

describe("sources — the keys each family writes", () => {
    it("writes a file of the layer's data folder", () => {
        const draft = declareSource("sites", { kind: "file", file: "a.geojson" }).apply(
            withLayer()
        );
        expect(config(draft)).toEqual({
            id: "sites",
            data: { directory: "data", file: "a.geojson" },
        });
        expect(sourceKindOf(config(draft))).toBe("file");
    });

    it("writes a FlatGeobuf file relative to the PROFILE root, and names its plugin", () => {
        const draft = declareSource("sites", { kind: "flatgeobuf", file: "a.fgb" }).apply(
            withLayer()
        );
        expect(config(draft)).toMatchObject({
            plugin: "flatgeobuf",
            data: { url: "layers/sites/data/a.fgb" },
        });
        expect(pluginsRequiredBy(config(draft))).toEqual(["flatgeobuf"]);
    });

    it.each([
        [{ kind: "httpsFile", url: "https://x.org/a.geojson" }, "httpsFile"],
        [{ kind: "dataUrl", url: "https://x.org/wfs" }, "dataUrl"],
        [{ kind: "ogcApi", url: "https://x.org/ogc", collectionId: "c" }, "ogcApi"],
        [{ kind: "vectorTiles", tilesUrl: "https://x.org/{z}/{x}/{y}.pbf" }, "vectorTiles"],
        [{ kind: "inline" }, "inline"],
    ] as const)("reads back the family it wrote: %j", (decl, kind) => {
        const draft = declareSource("sites", decl).apply(withLayer());
        expect(sourceKindOf(config(draft))).toBe(kind);
    });

    it("writes mapping and itemsPath with a GeoJSON family", () => {
        expect(
            sourceEntries("sites", {
                kind: "dataUrl",
                url: "https://x.org/api",
                mapping: { name: "gbif", itemsPath: "results" },
            })
        ).toEqual([
            ["/data/dataUrl", "https://x.org/api"],
            ["/data/mapping", "gbif"],
            ["/data/itemsPath", "results"],
        ]);
    });

    it("leaves no option it was not given", () => {
        const [, value] = sourceEntries("sites", { kind: "ogcApi", url: "https://x.org" })[0]!;
        expect(value).toEqual({ url: "https://x.org" });
    });
});

describe("declareSource — one family per layer, one step of the history", () => {
    it("switches the previous family off: the first found would win in silence", () => {
        let draft = declareSource("sites", { kind: "ogcApi", url: "https://x.org" }).apply(
            withLayer()
        );
        draft = declareSource("sites", { kind: "file", file: "a.geojson" }).apply(draft);
        expect(config(draft).data).toEqual({ directory: "data", file: "a.geojson" });
        expect(sourceKindOf(config(draft))).toBe("file");
    });

    it("drops the keys of a family the layer was OPENED with", () => {
        const opened = withLayer();
        const file = opened.files.get(CONFIG)!;
        const base = { ...file.base, plugin: "flatgeobuf", data: { url: "x.fgb", limit: 10 } };
        const draft: ProfileDraft = {
            ...opened,
            files: new Map(opened.files).set(CONFIG, { ...file, base }),
        };
        const next = declareSource("sites", { kind: "dataUrl", url: "https://x.org/wfs" }).apply(
            draft
        );
        // The family's keys go; a setting that is no family stays.
        expect(config(next)).toEqual({
            id: "sites",
            data: { limit: 10, dataUrl: "https://x.org/wfs" },
        });
    });

    it("keeps the realtime complement with a GeoJSON source, drops it with any other", () => {
        let draft = declareSource("sites", { kind: "file", file: "a.geojson" }).apply(withLayer());
        draft = setRealtime("sites", { source: "polling", url: "https://x.org/feed" }).apply(draft);
        draft = declareSource("sites", { kind: "dataUrl", url: "https://x.org/wfs" }).apply(draft);
        expect(pluginsRequiredBy(config(draft))).toEqual(["realtime-layer"]);
        draft = declareSource("sites", { kind: "ogcApi", url: "https://x.org" }).apply(draft);
        expect(config(draft).data).toEqual({ ogcApi: { url: "https://x.org" } });
    });

    it("writes the polling interval for polling only", () => {
        const base = withLayer();
        const polled = setRealtime("sites", {
            source: "polling",
            url: "https://x.org/f",
            intervalMs: 5000,
        }).apply(base);
        const socket = setRealtime("sites", {
            source: "websocket",
            url: "wss://x.org/f",
            intervalMs: 5000,
        }).apply(base);
        expect(config(polled).data).toMatchObject({ realtime: { intervalMs: 5000 } });
        expect(config(socket).data).toEqual({
            realtime: { enabled: true, source: "websocket", url: "wss://x.org/f" },
        });
        expect(config(setRealtime("sites", null).apply(polled))).toEqual({ id: "sites" });
    });

    it("replaces the layer's data files with the one it reads, and undo brings them back", () => {
        const first = asset("layers/sites/data/a.geojson", KEY_A);
        const second = asset("layers/sites/data/b.geojson", KEY_B);
        const s1 = execute(
            startSession(withLayer()),
            declareSource("sites", { kind: "file", file: "a.geojson" }, first)
        );
        const s2 = execute(s1, declareSource("sites", { kind: "file", file: "b.geojson" }, second));
        expect(layerAssets(s2.draft, "sites")).toEqual([second]);
        expect(modifiedPaths(s2)).toContain("layers/sites/data/b.geojson");
        expect(layerAssets(undo(s2)!.session.draft, "sites")).toEqual([first]);
    });

    it("refuses a data file outside its layer, before a command exists", () => {
        expect(() =>
            declareSource("sites", { kind: "file", file: "a" }, asset("icons/a.svg"))
        ).toThrow(/outside its layer/);
        expect(() => declareSource("../x", { kind: "inline" })).toThrow(/Invalid identifier/);
    });

    it("changes nothing on a layer that does not exist, or when declared again as it is", () => {
        const empty = createEmptyDraft("demo");
        expect(declareSource("sites", { kind: "inline" }).apply(empty)).toBe(empty);
        const decl = { kind: "dataUrl", url: "https://x.org" } as const;
        const once = declareSource("sites", decl).apply(withLayer());
        expect(declareSource("sites", decl).apply(once)).toBe(once);
    });

    it("removes a layer's data files with the layer", () => {
        const draft = declareSource(
            "sites",
            { kind: "file", file: "a.geojson" },
            asset("layers/sites/data/a.geojson")
        ).apply(withLayer());
        expect(removeLayer("sites").apply(draft).assets.size).toBe(0);
    });

    it("puts and removes a data file of its own — the sprite", () => {
        const sprite = asset("icons/sprite.svg");
        const draft = putAsset(sprite).apply(createEmptyDraft("demo"));
        expect(draft.assets.get("icons/sprite.svg")).toBe(sprite);
        expect(putAsset(sprite).apply(draft)).toBe(draft);
        expect(removeAsset("icons/sprite.svg").apply(draft).assets.size).toBe(0);
        expect(removeAsset("icons/none.svg").apply(draft)).toBe(draft);
        const other = asset("icons/other.svg", KEY_B);
        expect([...putAsset(other, "icons").apply(draft).assets.keys()]).toEqual([
            "icons/other.svg",
        ]);
    });

    it("points the taxonomy module at the sprite it puts, in one step undo takes back", () => {
        const sprite = asset("icons/sprite.svg");
        const session = execute(
            startSession(createEmptyDraft("demo")),
            useSprite(sprite, "../profiles")
        );
        const taxonomy = session.draft.files.get("config/plugins/taxonomy.json")!;
        expect(materialize(taxonomy, () => undefined)).toEqual({
            icons: { spriteUrl: "../profiles/demo/icons/sprite.svg" },
        });
        expect(session.draft.assets.get("icons/sprite.svg")).toBe(sprite);
        expect(useSprite(sprite, "../profiles").apply(session.draft)).toBe(session.draft);
        const back = undo(session)!.session.draft;
        expect(back.files.has("config/plugins/taxonomy.json")).toBe(false);
        expect(back.assets.size).toBe(0);
    });
});

describe("declareSource — a raster source turns the layer into an image", () => {
    const THEMES = "config/core/themes.json";
    const WMS = { kind: "wms", url: "https://x.org/wms", layers: "relief" } as const;

    function withThemedLayer(): ProfileDraft {
        const themed = createEmptyDraft("demo");
        const draft: ProfileDraft = {
            ...themed,
            files: new Map(themed.files).set(
                THEMES,
                createFile(THEMES, { themes: [{ id: "base", label: "Base", layers: [] }] })
            ),
        };
        return addLayer("sites", { themes: ["base"] }).apply(draft);
    }

    function themeLayers(draft: ProfileDraft): unknown {
        const themes = materialize(draft.files.get(THEMES)!, () => undefined)["themes"];
        return (themes as Array<{ layers: unknown }>)[0]!.layers;
    }

    it("writes data.raster and reads back as the raster family", () => {
        const entries = sourceEntries("sites", { kind: "raster", raster: { ...WMS } });
        expect(entries).toEqual([["/data/raster", WMS]]);
        const draft = declareSource("sites", { kind: "raster", raster: { ...WMS } }).apply(
            withLayer()
        );
        expect(sourceKindOf(materialize(draft.files.get(CONFIG)!, () => undefined))).toBe("raster");
    });

    it("drops the feature keys, the style files and the theme style, in one step undo takes back", () => {
        const before = declareSource("sites", { kind: "file", file: "a.geojson" }).apply(
            withThemedLayer()
        );
        expect(rasterDrops(before, "sites")).toEqual([
            "/styles",
            "layers/sites/styles/default.json",
            THEMES,
        ]);
        const session = execute(
            startSession(before),
            declareSource("sites", { kind: "raster", raster: { ...WMS } })
        );
        const after = session.draft;
        expect(materialize(after.files.get(CONFIG)!, () => undefined)).toEqual({
            id: "sites",
            label: "sites",
            zIndex: 20,
            data: { raster: WMS },
        });
        expect(after.files.has("layers/sites/styles/default.json")).toBe(false);
        expect(themeLayers(after)).toEqual([{ id: "sites", visible: true }]);
        expect(rasterDrops(after, "sites")).toEqual([]);
        expect(undo(session)!.session.draft).toBe(before);
    });

    it("leaves the raster family for another one without writing a style back", () => {
        let draft = declareSource("sites", { kind: "raster", raster: { ...WMS } }).apply(
            withLayer()
        );
        draft = declareSource("sites", { kind: "dataUrl", url: "https://x.org/wfs" }).apply(draft);
        expect(materialize(draft.files.get(CONFIG)!, () => undefined)).toEqual({
            id: "sites",
            label: "sites",
            zIndex: 1,
            data: { dataUrl: "https://x.org/wfs" },
        });
    });

    it("is taken away by « remove the data » like any family", () => {
        const draft = declareSource("sites", { kind: "raster", raster: { ...WMS } }).apply(
            withLayer()
        );
        expect(SOURCE_POINTERS).toContain("/data/raster");
        const next = removeLayerData("sites").apply(draft);
        expect(materialize(next.files.get(CONFIG)!, () => undefined)["data"]).toBeUndefined();
    });

    it("leaves the styles of the other layers alone", () => {
        let draft = addLayer("roads").apply(withLayer());
        draft = declareSource("sites", { kind: "raster", raster: { ...WMS } }).apply(draft);
        expect(draft.files.has("layers/roads/styles/default.json")).toBe(true);
    });
});

describe("taking data away — one step, undone whole", () => {
    it("removes a layer's source and data files, and undo gives both back", () => {
        const draft = declareSource(
            "sites",
            { kind: "file", file: "a.geojson" },
            asset("layers/sites/data/a.geojson")
        ).apply(withLayer());
        const session = execute(startSession(draft), removeLayerData("sites"));
        const config = materialize(
            session.draft.files.get("layers/sites/sites_config.json")!,
            () => undefined
        );
        expect(config["data"]).toBeUndefined();
        expect(session.draft.assets.size).toBe(0);
        expect(undo(session)!.session.draft).toBe(draft);
        expect(removeLayerData("sites").apply(session.draft)).toBe(session.draft);
    });

    it("removes the sprite and the taxonomy module's address of it", () => {
        const sprite = asset("icons/sprite.svg");
        const draft = useSprite(sprite, "../profiles").apply(createEmptyDraft("demo"));
        const next = removeSprite("icons/sprite.svg").apply(draft);
        expect(next.assets.size).toBe(0);
        const taxonomy = materialize(
            next.files.get("config/plugins/taxonomy.json")!,
            () => undefined
        );
        expect(taxonomy["icons"]).toBeUndefined();
        expect(removeSprite("icons/none.svg").apply(next)).toBe(next);
    });
});

describe("snapshot — data files stored and read back", () => {
    const draft = putAsset({ ...asset("icons/sprite.svg"), summary: { count: 2 } }).apply(
        createEmptyDraft("demo")
    );

    it("round-trips the data files' descriptions", () => {
        const back = fromSnapshot(JSON.parse(JSON.stringify(toSnapshot(draft))));
        expect([...back!.assets.values()]).toEqual([...draft.assets.values()]);
    });

    it("restores a snapshot of format 1, written before data files existed, with none", () => {
        const { assets: _none, ...v1 } = { ...toSnapshot(createEmptyDraft("demo")), version: 1 };
        const back = fromSnapshot(v1);
        expect(back?.assets.size).toBe(0);
        expect(back?.files.size).toBe(6);
    });

    it.each([
        ["a data file list that is not a list", { assets: {} }],
        ["a hostile data file", { assets: [{ ...asset("icons/a.svg"), key: "x" }] }],
        ["a data file twice", { assets: [asset("icons/a.svg"), asset("icons/a.svg")] }],
        ["a data file on a JSON file's path", { assets: [{ ...asset("icons/a.svg") }] }],
    ])("refuses %s, whole", (name, patch) => {
        const stored = { ...toSnapshot(createEmptyDraft("demo")), ...patch };
        if (name.includes("JSON file")) {
            stored.files = [
                ...stored.files,
                { path: "icons/a.svg", base: {}, overrides: [], removed: [] },
            ];
        }
        expect(fromSnapshot(stored)).toBeNull();
    });
});

describe("the plugin of a dated map", () => {
    const time = { from: "1950", to: "1965" };

    it("is needed by a dated layer, beside the one that reads its format", () => {
        expect(pluginsRequiredBy({ id: "a", time })).toEqual(["timeline"]);
        expect(pluginsRequiredBy({ id: "a", time, plugin: "flatgeobuf" }).sort()).toEqual([
            "flatgeobuf",
            "timeline",
        ]);
        expect(pluginsRequiredBy({ id: "a" })).toEqual([]);
        expect(pluginsRequiredBy({ id: "a", time: "1950" })).toEqual([]);
    });

    it("is needed by a dated basemap alone", () => {
        expect(pluginsRequiredByBasemaps({ basemaps: { a: {}, b: { time } } })).toEqual([
            "timeline",
        ]);
        expect(pluginsRequiredByBasemaps({ basemaps: { a: {} } })).toEqual([]);
        expect(pluginsRequiredByBasemaps(undefined)).toEqual([]);
    });
});
