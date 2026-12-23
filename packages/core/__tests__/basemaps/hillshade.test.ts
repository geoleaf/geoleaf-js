/**
 * @tests built-in/basemaps/hillshade
 */

// ─── Mocks ────────────────────────────────────────────────────────────────────

import { describe, it, expect, vi, beforeAll } from "vitest";
import type { BasemapDefinition } from "../../src/kernel/basemaps/basemaps-types.ts";
vi.mock("../../src/utils/log/index.js", () => ({
    Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("../../src/utils/general/utils-base.js", () => ({
    validateUrl: (url: unknown, _protocols?: unknown) => {
        if (typeof url !== "string") return null;
        return url.startsWith("http://") || url.startsWith("https://") ? url : null;
    },
}));

// ─── Module under test ────────────────────────────────────────────────────────

type HillshadeModule = typeof import("../../src/kernel/basemaps/hillshade.ts");

let buildHillshadeSourceSpec: HillshadeModule["buildHillshadeSourceSpec"];
let applyHillshadeBasemap: HillshadeModule["applyHillshadeBasemap"];
let resolveHillshadeOverlay: HillshadeModule["resolveHillshadeOverlay"];
let syncHillshadeOverlay: HillshadeModule["syncHillshadeOverlay"];

beforeAll(async () => {
    const mod = await import("../../src/kernel/basemaps/hillshade.ts");
    buildHillshadeSourceSpec = mod.buildHillshadeSourceSpec;
    applyHillshadeBasemap = mod.applyHillshadeBasemap;
    resolveHillshadeOverlay = mod.resolveHillshadeOverlay;
    syncHillshadeOverlay = mod.syncHillshadeOverlay;
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

const DEM_URL = "https://tiles.example.com/{z}/{x}/{y}.png";

/** Narrows a missing mock call away; throws (failing the test) when it is absent. */
function must<T>(value: T | null | undefined, what: string): T {
    if (value == null) throw new Error(`missing fixture: ${what}`);
    return value;
}

const VALID_DEF = {
    hillshade: {
        demUrl: DEM_URL,
        demEncoding: "terrarium",
        demMaxZoom: 14,
        shadowColor: "#333",
        illuminationAnchor: "viewport",
        exaggeration: 0.5,
    },
} satisfies BasemapDefinition;

/**
 * Creates a mock MapLibre map. `hasTerrain` controls whether a `terrain-dem`
 * source is already present (for the DEM reuse test case).
 */
function makeMockMap({
    hasTerrain = false,
    terrainUrl = DEM_URL,
    layers = [],
}: { hasTerrain?: boolean; terrainUrl?: string; layers?: Array<{ id: string }> } = {}) {
    return {
        addSource: vi.fn(),
        addLayer: vi.fn(),
        getStyle: vi.fn(() => ({ layers })),
        getSource: vi.fn((id: string) => {
            if (id === "terrain-dem" && hasTerrain) {
                return { tiles: [terrainUrl] };
            }
            if (id === "__geoleaf_basemap__") return null;
            return null;
        }),
    };
}

// ─── buildHillshadeSourceSpec ─────────────────────────────────────────────────

describe("buildHillshadeSourceSpec", () => {
    it("builds a raster-dem source spec from the hillshade sub-config", () => {
        const result = buildHillshadeSourceSpec(VALID_DEF);
        expect(result.type).toBe("raster-dem");
        expect(result.tiles).toEqual([DEM_URL]);
        expect(result.encoding).toBe("terrarium");
        expect(result.tileSize).toBe(256);
        expect(result.maxzoom).toBe(14);
    });

    it("uses sensible defaults for missing optional fields", () => {
        const result = buildHillshadeSourceSpec({ hillshade: { demUrl: DEM_URL } });
        expect(result.encoding).toBe("terrarium");
        expect(result.maxzoom).toBe(15);
    });

    it("reads demMaxZoom from top-level definition when hillshade sub-config lacks it", () => {
        // covers L.97 TRUE branch: definition.demMaxZoom is a number
        const result = buildHillshadeSourceSpec({ demMaxZoom: 12, hillshade: { demUrl: DEM_URL } });
        expect(result.maxzoom).toBe(12);
    });

    it("reads demUrl from top-level definition when hillshade sub-config is absent", () => {
        const result = buildHillshadeSourceSpec({ demUrl: DEM_URL });
        expect(result.tiles).toEqual([DEM_URL]);
    });
});

// ─── applyHillshadeBasemap — normal path ─────────────────────────────────────

describe("applyHillshadeBasemap — new DEM source", () => {
    it("adds a raster-dem source and hillshade layer", () => {
        const map = makeMockMap();
        applyHillshadeBasemap(map as never, VALID_DEF);
        expect(map.addSource).toHaveBeenCalledOnce();
        const [srcId, srcSpec] = must(map.addSource.mock.calls[0], "addSource call");
        expect(srcId).toBe("__geoleaf_basemap__");
        expect(srcSpec.type).toBe("raster-dem");

        expect(map.addLayer).toHaveBeenCalledOnce();
        const [layerSpec] = must(map.addLayer.mock.calls[0], "addLayer call");
        expect(layerSpec.type).toBe("hillshade");
        expect(layerSpec.source).toBe("__geoleaf_basemap__");
    });

    it("inserts hillshade layer below first existing layer", () => {
        const map = makeMockMap({ layers: [{ id: "base" }] });
        applyHillshadeBasemap(map as never, VALID_DEF, "__hlayer__");
        const addLayerCall = must(map.addLayer.mock.calls[0], "addLayer call");
        expect(addLayerCall[1]).toBe("base");
    });

    it("sets shadowColor in paint when specified", () => {
        const map = makeMockMap();
        applyHillshadeBasemap(map as never, VALID_DEF);
        const [layerSpec] = must(map.addLayer.mock.calls[0], "addLayer call");
        expect(layerSpec.paint["hillshade-shadow-color"]).toBe("#333");
    });

    it("clamps exaggeration within [0, 1]", () => {
        const map = makeMockMap();
        const def = { hillshade: { demUrl: DEM_URL, exaggeration: 3 } };
        applyHillshadeBasemap(map as never, def);
        const [layerSpec] = must(map.addLayer.mock.calls[0], "addLayer call");
        expect(layerSpec.paint["hillshade-exaggeration"]).toBe(1);
    });

    it("sets illuminationDirection when specified", () => {
        const map = makeMockMap();
        const def = { hillshade: { demUrl: DEM_URL, illuminationDirection: 270 } };
        applyHillshadeBasemap(map as never, def);
        const [layerSpec] = must(map.addLayer.mock.calls[0], "addLayer call");
        expect(layerSpec.paint["hillshade-illumination-direction"]).toBe(270);
    });

    it("sets highlightColor and accentColor when specified", () => {
        const map = makeMockMap();
        const def = {
            hillshade: { demUrl: DEM_URL, highlightColor: "#fff", accentColor: "#888" },
        };
        applyHillshadeBasemap(map as never, def);
        const [layerSpec] = must(map.addLayer.mock.calls[0], "addLayer call");
        expect(layerSpec.paint["hillshade-highlight-color"]).toBe("#fff");
        expect(layerSpec.paint["hillshade-accent-color"]).toBe("#888");
    });

    it("returns source ID used", () => {
        const map = makeMockMap();
        const sourceId = applyHillshadeBasemap(map as never, VALID_DEF);
        expect(sourceId).toBe("__geoleaf_basemap__");
    });

    it("skips addSource when hillshade source already exists on the map", () => {
        // Covers L.147-149: else-if FALSE branch (source already present)
        const map = {
            addSource: vi.fn(),
            addLayer: vi.fn(),
            getStyle: vi.fn(() => ({ layers: [] })),
            getSource: vi.fn((id: string) => {
                if (id === "__geoleaf_basemap__") return { tiles: [DEM_URL] };
                return null;
            }),
        };
        applyHillshadeBasemap(map as never, VALID_DEF);
        expect(map.addSource).not.toHaveBeenCalled();
        expect(map.addLayer).toHaveBeenCalledOnce();
    });

    it("falls back to empty layers when getStyle() returns null", () => {
        // Covers L.152: getStyle()?.layers ?? [] fallback
        const map = {
            addSource: vi.fn(),
            addLayer: vi.fn(),
            getStyle: vi.fn(() => null),
            getSource: vi.fn(() => null),
        };
        expect(() => applyHillshadeBasemap(map as never, VALID_DEF)).not.toThrow();
        // No firstLayerId → addLayer called without beforeId
        expect(map.addLayer).toHaveBeenCalledWith(expect.any(Object));
    });

    it("applies hillshade using bare definition (no hillshade sub-config)", () => {
        // Covers L.127: definition?.hillshade is absent → config = {}
        const map = makeMockMap();
        applyHillshadeBasemap(map as never, { demUrl: DEM_URL });
        expect(map.addLayer).toHaveBeenCalledOnce();
    });
});

// ─── applyHillshadeBasemap — its own elevation source ────────────────────────

// 🛑 Decided and measured (CDC_kernel, « Source d'altitude ») : the shading never shares the
// terrain's source — a shared source drapes the terrain on doubled tiles and costs a zoom level.
describe("applyHillshadeBasemap — never the terrain's source", () => {
    it("adds its own source even when terrain-dem covers the same demUrl", () => {
        const map = makeMockMap({ hasTerrain: true, terrainUrl: DEM_URL });
        const sourceId = applyHillshadeBasemap(map as never, VALID_DEF);

        expect(map.addSource).toHaveBeenCalledOnce();
        expect(sourceId).toBe("__geoleaf_basemap__");
        const [layerSpec] = must(map.addLayer.mock.calls[0], "addLayer call");
        expect(layerSpec.source).toBe("__geoleaf_basemap__");
    });

    it("sets the declared credit on its source, and only the declared one", () => {
        const map = makeMockMap();
        applyHillshadeBasemap(map as never, { ...VALID_DEF, attribution: "© Relief" });
        expect(must(map.addSource.mock.calls[0], "addSource call")[1].attribution).toBe("© Relief");

        const bare = makeMockMap();
        applyHillshadeBasemap(bare as never, VALID_DEF);
        expect(must(bare.addSource.mock.calls[0], "addSource call")[1]).not.toHaveProperty(
            "attribution"
        );
    });
});

// ─── applyHillshadeBasemap — validation ──────────────────────────────────────

describe("applyHillshadeBasemap — error cases", () => {
    it("does not add layer when demUrl is missing", () => {
        const map = makeMockMap();
        applyHillshadeBasemap(map as never, { hillshade: {} as never });
        expect(map.addSource).not.toHaveBeenCalled();
        expect(map.addLayer).not.toHaveBeenCalled();
    });

    it("does not add layer when demUrl fails security validation", () => {
        const map = makeMockMap();
        applyHillshadeBasemap(map as never, { hillshade: { demUrl: "ftp://bad.url/dem.png" } });
        expect(map.addSource).not.toHaveBeenCalled();
    });
});

// ─── Overlay — what a basemap asks for ───────────────────────────────────────
//
// Only WHAT is asked is judged here. WHERE the overlay lands and what becomes of it when the
// basemap changes need a map that keeps an order: `hillshade-overlay-lifecycle.test.ts`.

describe("resolveHillshadeOverlay", () => {
    const VECTOR = {
        type: "maplibre",
        style: "https://styles.example.com/s.json",
    } satisfies BasemapDefinition;

    it("returns null when the block does not ask for an overlay", () => {
        expect(resolveHillshadeOverlay({ ...VECTOR, ...VALID_DEF }, "plan")).toBeNull();
    });

    it("returns null when the basemap carries no hillshade block", () => {
        expect(resolveHillshadeOverlay(VECTOR, "plan")).toBeNull();
    });

    it("returns the block when a vector basemap asks for the overlay", () => {
        const hillshade = { ...VALID_DEF.hillshade, overlay: true, beforeLayer: "water" };
        expect(resolveHillshadeOverlay({ ...VECTOR, hillshade }, "plan")).toBe(hillshade);
    });

    it("returns the block when a tile basemap asks for the overlay", () => {
        const hillshade = { demUrl: DEM_URL, overlay: true };
        const definition = { url: "https://tiles.example.com/{z}/{x}/{y}.png", hillshade };
        expect(resolveHillshadeOverlay(definition, "tuiles")).toBe(hillshade);
    });

    it("returns null on a hillshade basemap, whose shading is the basemap itself", () => {
        const hillshade = { demUrl: DEM_URL, overlay: true };
        expect(resolveHillshadeOverlay({ type: "hillshade", hillshade }, "relief")).toBeNull();
    });

    it("returns null when the overlay is asked for without a demUrl", () => {
        expect(
            resolveHillshadeOverlay({ ...VECTOR, hillshade: { overlay: true } as never }, "p")
        ).toBeNull();
    });

    it("returns null when the demUrl fails security validation", () => {
        const hillshade = { overlay: true, demUrl: "ftp://bad.url/dem.png" };
        expect(resolveHillshadeOverlay({ ...VECTOR, hillshade }, "plan")).toBeNull();
    });
});

describe("syncHillshadeOverlay — a basemap that asks for none", () => {
    it("adds nothing on a vector basemap whose hillshade block has no overlay key", () => {
        const map = { ...makeMockMap(), getLayer: vi.fn(() => null), removeLayer: vi.fn() };
        const definition = { type: "maplibre", style: "https://s.example.com", ...VALID_DEF };
        syncHillshadeOverlay(map as never, definition, "plan");
        expect(map.addSource).not.toHaveBeenCalled();
        expect(map.addLayer).not.toHaveBeenCalled();
    });
});
