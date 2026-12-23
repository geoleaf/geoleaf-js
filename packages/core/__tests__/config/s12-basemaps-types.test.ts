/**
 * Config-contract Phase C / C3 — B4 basemaps.json: per-`type` layer creation.
 *
 * Proves the S12 objective for basemaps: each `type` enum value
 * (tile/raster/maplibre/image/hillshade/wmts/wms) reaches the correct registry
 * dispatch and a real MapLibre source/layer is created — plus 3D terrain.
 *
 * Read path: registry.setBaseLayer() resolves the type (registry.ts
 * `_resolveBasemapType` + `_applySyncBasemapByType` dispatch, :144-166,:539-631)
 * and delegates to the leaf appliers (providers / image-source / hillshade /
 * wmts-resolver / terrain). A fake native maplibregl.Map captures the
 * addSource/addLayer/setStyle/setTerrain calls — no WebGL, no DOM rendering.
 *
 * S6 anti-mislabel: the 7 types are ALL mapped (registre §S6, ANO-017 résolu) —
 * this file confirms the mapping positively, it does not hunt for a gap.
 * Inventory B4. Source of truth: profiles/_reference/config/core/basemaps.json.
 */

import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import {
    registerBaseLayer,
    setBaseLayer,
    setMap,
    getActiveKey,
    _resetStateForTesting,
} from "../../src/kernel/basemaps/registry.js";
import { _resetTerrainStateForTesting } from "../../src/kernel/basemaps/terrain.js";
import type { BasemapDefinition } from "../../src/kernel/basemaps/basemaps-types.js";
import { REFERENCE_BASEMAPS } from "./_helpers/config-harness.js";

const SOURCE_ID = "__geoleaf_basemap__";

/** The source spec a basemap hands to `addSource`, as these cases read it. */
type SourceSpec = { type: string; tiles: string[] };

const BM = REFERENCE_BASEMAPS.basemaps;

/** Return `v`, throwing when it is absent — as the property read that follows did in JS. */
function present<T>(v: T | null | undefined): T {
    if (v === undefined || v === null) throw new TypeError("expected a value, got " + String(v));
    return v;
}

/** Minimal native maplibregl.Map double — captures source/layer/terrain calls. */
function makeNativeMap(overrides = {}) {
    // The terrain is held, as the engine holds it: the manager reads it back.
    let terrain: unknown = null;
    return {
        getTerrain: vi.fn(() => terrain),
        addSource: vi.fn(),
        addLayer: vi.fn(),
        getStyle: vi.fn(() => ({ layers: [] })),
        getLayer: vi.fn(() => undefined),
        getSource: vi.fn(() => undefined),
        removeLayer: vi.fn(),
        removeSource: vi.fn(),
        loaded: vi.fn(() => true),
        once: vi.fn(),
        on: vi.fn(),
        off: vi.fn(),
        setStyle: vi.fn(),
        setTerrain: vi.fn((options: unknown) => {
            terrain = options;
        }),
        easeTo: vi.fn(),
        jumpTo: vi.fn(),
        ...overrides,
    };
}

describe("config B4 — basemaps[].type → layer created (basemaps/registry.ts)", () => {
    let map: ReturnType<typeof makeNativeMap>;
    beforeEach(() => {
        _resetStateForTesting();
        _resetTerrainStateForTesting();
        map = makeNativeMap();
        setMap(map);
    });
    afterEach(() => {
        setMap(null);
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    // ── tile / raster → MapLibre raster source + raster layer ─────────────────
    it("type tile → raster source + raster layer (subdomain-expanded tiles)", () => {
        registerBaseLayer("street", BM.street);
        setBaseLayer("street", { silent: true });
        expect(map.addSource).toHaveBeenCalledWith(
            SOURCE_ID,
            expect.objectContaining({ type: "raster", tileSize: 256 })
        );
        const [, sourceSpec] = present(map.addSource.mock.calls[0]);
        expect(sourceSpec.tiles).toHaveLength(4); // {s} over subdomains "abcd"
        expect(map.addLayer).toHaveBeenCalledWith(
            expect.objectContaining({ type: "raster", source: SOURCE_ID })
        );
        expect(getActiveKey()).toBe("street");
    });

    it("type raster → raster source from explicit tiles[] array", () => {
        registerBaseLayer("carto-raster", BM["carto-raster"]);
        setBaseLayer("carto-raster", { silent: true });
        const [id, sourceSpec] = present(map.addSource.mock.calls[0]);
        expect(id).toBe(SOURCE_ID);
        expect(sourceSpec).toMatchObject({ type: "raster", tileSize: 512 });
        expect(sourceSpec.tiles).toEqual(BM["carto-raster"].tiles);
    });

    // ── maplibre → vector style replacement via setStyle ──────────────────────
    it("type maplibre → setStyle(style url), no raster source added", () => {
        registerBaseLayer("vector", BM.vector as BasemapDefinition);
        setBaseLayer("vector", { silent: true });
        expect(map.setStyle).toHaveBeenCalledWith(BM.vector.style, undefined);
        expect(map.once).toHaveBeenCalledWith("style.load", expect.any(Function));
        expect(map.addSource).not.toHaveBeenCalled();
    });

    // ── image → MapLibre image source + raster layer (opacity) ────────────────
    it("type image → image source + raster layer with raster-opacity", () => {
        registerBaseLayer("overlay", BM.overlay as BasemapDefinition);
        setBaseLayer("overlay", { silent: true });
        expect(map.addSource).toHaveBeenCalledWith(
            SOURCE_ID,
            expect.objectContaining({ type: "image", coordinates: expect.any(Array) })
        );
        expect(map.addLayer).toHaveBeenCalledWith(
            expect.objectContaining({ type: "raster", paint: { "raster-opacity": 0.75 } })
        );
    });

    // ── hillshade → raster-dem source + hillshade layer ───────────────────────
    it("type hillshade → raster-dem source (encoding) + hillshade layer", () => {
        registerBaseLayer("relief", BM.relief as BasemapDefinition);
        setBaseLayer("relief", { silent: true });
        expect(map.addSource).toHaveBeenCalledWith(
            SOURCE_ID,
            expect.objectContaining({ type: "raster-dem", encoding: "terrarium" })
        );
        expect(map.addLayer).toHaveBeenCalledWith(
            expect.objectContaining({ type: "hillshade", source: SOURCE_ID })
        );
    });

    // ── wms → raster source from a built WMS GetMap url ───────────────────────
    it("type wms → raster source whose tiles are a built WMS GetMap url", () => {
        registerBaseLayer("geoserver-wms", BM["geoserver-wms"]);
        setBaseLayer("geoserver-wms", { silent: true });
        const [, sourceSpec] = present(map.addSource.mock.calls[0]);
        expect(sourceSpec.type).toBe("raster");
        expect(sourceSpec.tiles[0]).toContain("SERVICE=WMS");
        expect(sourceSpec.tiles[0]).toContain("LAYERS=reference%3Aorthophoto");
    });

    // ── wmts → routed to the async GetCapabilities path ───────────────────────
    it("type wmts → routed to async WMTS path (eager active key, no sync source)", () => {
        // Stub fetch so resolveWmtsTilesUrl resolves to null without real network.
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue({ ok: false, status: 404, statusText: "Not Found" })
        );
        registerBaseLayer("ign-wmts", BM["ign-wmts"]);
        setBaseLayer("ign-wmts", { silent: true });
        // _applyWmtsBasemap sets the active key eagerly (registry.ts).
        expect(getActiveKey()).toBe("ign-wmts");
        // GetCapabilities is async → no source is injected synchronously.
        expect(map.addSource).not.toHaveBeenCalled();
    });

    // ── vector → wms / image / hillshade: the style-change path ───────────────
    // Leaving a vector basemap replaces the whole style, and the incoming basemap is applied
    // in the `style.load` handler. It must dispatch on the type as the sync path does: the
    // XYZ constructor reads `tiles` / `url`, which none of these three forms carries.
    it.each([
        ["geoserver-wms", (spec: SourceSpec) => expect(spec.tiles[0]).toContain("SERVICE=WMS")],
        ["overlay", (spec: SourceSpec) => expect(spec.type).toBe("image")],
        ["relief", (spec: SourceSpec) => expect(spec.type).toBe("raster-dem")],
    ])("vector → %s : la source est celle de son type, pas une source XYZ", (key, expectSpec) => {
        registerBaseLayer("vector", BM.vector as BasemapDefinition);
        registerBaseLayer(key, BM[key as keyof typeof BM] as BasemapDefinition);
        setBaseLayer("vector", { silent: true });
        setBaseLayer(key, { silent: true });
        // The last `style.load` handler registered is the one of the switch away from vector.
        const [, onStyleLoad] = present(map.once.mock.calls.at(-1));
        onStyleLoad();

        const basemapSources = map.addSource.mock.calls.filter(([id]) => id === SOURCE_ID);
        expect(basemapSources).toHaveLength(1);
        expectSpec(present(basemapSources[0])[1]);
    });

    // ── terrain 3D → setTerrain + raster-dem terrain source ───────────────────
    it("terrain.default3D:true → 3D terrain activated (setTerrain + terrain-dem)", () => {
        registerBaseLayer("terrain-3d", BM["terrain-3d"] as BasemapDefinition);
        setBaseLayer("terrain-3d", { silent: true });
        // The raster basemap itself is applied first…
        expect(map.addSource).toHaveBeenCalledWith(
            SOURCE_ID,
            expect.objectContaining({ type: "raster" })
        );
        // …then terrain is auto-activated from terrain.{demUrl,demEncoding,exaggeration}.
        expect(map.addSource).toHaveBeenCalledWith(
            "terrain-dem",
            expect.objectContaining({ type: "raster-dem", encoding: "terrarium" })
        );
        expect(map.setTerrain).toHaveBeenCalledWith(
            expect.objectContaining({ source: "terrain-dem", exaggeration: 1.5 })
        );
        // Posted instantly, not animated — see `terrain.test.ts` (T01c) for the measurement.
        expect(map.jumpTo).toHaveBeenCalledWith({ pitch: 60, bearing: 0 });
    });

    // ── defaultBasemap flag is carried into the registry entry ────────────────
    it("registry: registered entry keeps its definition (defaultBasemap on street)", () => {
        registerBaseLayer("street", BM.street);
        registerBaseLayer("vector", BM.vector as BasemapDefinition);
        setBaseLayer("street", { silent: true });
        expect(getActiveKey()).toBe("street");
        expect(BM.street.defaultBasemap).toBe(true);
    });
});
