/**
 * @tests built-in/basemaps/image-source
 */

// ─── Mocks ────────────────────────────────────────────────────────────────────

import { describe, it, expect, vi, beforeAll } from "vitest";
vi.mock("../../src/utils/log/index.js", () => ({
    Log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// validateUrl returns null for invalid URLs, the url itself for valid ones
vi.mock("../../src/utils/general/utils-base.js", () => ({
    validateUrl: (url: unknown, _protocols?: unknown) => {
        if (typeof url !== "string") return null;
        if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:"))
            return url;
        return null;
    },
}));

// ─── Module under test ────────────────────────────────────────────────────────

type ImageSourceModule = typeof import("../../src/kernel/basemaps/image-source.ts");

let buildImageSourceSpec: ImageSourceModule["buildImageSourceSpec"];
let applyImageBasemap: ImageSourceModule["applyImageBasemap"];

type Corners = [[number, number], [number, number], [number, number], [number, number]];

/** The built specs, cast for reading: the runtime read is the one the untyped suite made. */
type BuiltSpecs = {
    sourceSpec: { type: string; url: string; coordinates: Corners };
    layerSpec: { type: string; id: string; source: string; paint: Record<string, unknown> };
};

beforeAll(async () => {
    const mod = await import("../../src/kernel/basemaps/image-source.ts");
    buildImageSourceSpec = mod.buildImageSourceSpec;
    applyImageBasemap = mod.applyImageBasemap;
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Narrows a missing mock call away; throws (failing the test) when it is absent. */
function must<T>(value: T | null | undefined, what: string): T {
    if (value == null) throw new Error(`missing fixture: ${what}`);
    return value;
}

const VALID_COORDS: Corners = [
    [-10, 45],
    [10, 45],
    [10, 30],
    [-10, 30],
];

const VALID_DEF = {
    imageSource: {
        url: "https://example.com/ortho.png",
        coordinates: VALID_COORDS,
        opacity: 0.8,
    },
    attribution: "© Test",
};

function makeMockMap(layers: Array<{ id: string }> = []) {
    return {
        addSource: vi.fn(),
        addLayer: vi.fn(),
        getStyle: vi.fn(() => ({ layers })),
    };
}

// ─── buildImageSourceSpec ─────────────────────────────────────────────────────

describe("buildImageSourceSpec", () => {
    it("returns correct sourceSpec and layerSpec for valid definition", () => {
        const result = buildImageSourceSpec(VALID_DEF, "__src__", "__lyr__");
        expect(result).not.toBeNull();
        expect((result as BuiltSpecs).sourceSpec.type).toBe("image");
        expect((result as BuiltSpecs).sourceSpec.url).toBe("https://example.com/ortho.png");
        expect((result as BuiltSpecs).sourceSpec.coordinates).toEqual(VALID_COORDS);
        expect((result as BuiltSpecs).layerSpec.type).toBe("raster");
        expect((result as BuiltSpecs).layerSpec.id).toBe("__lyr__");
        expect((result as BuiltSpecs).layerSpec.source).toBe("__src__");
        expect((result as BuiltSpecs).layerSpec.paint["raster-opacity"]).toBe(0.8);
    });

    it("returns null when imageSource.url is missing", () => {
        const result = buildImageSourceSpec({ imageSource: {} as never }, "s", "l");
        expect(result).toBeNull();
    });

    it("returns null when url fails security validation", () => {
        const result = buildImageSourceSpec(
            { imageSource: { url: "javascript:alert(1)" } },
            "s",
            "l"
        );
        expect(result).toBeNull();
    });

    it("falls back to world bounds when coordinates are invalid", () => {
        const def = { imageSource: { url: "https://example.com/img.png", coordinates: [[0, 0]] } };
        const result = buildImageSourceSpec(def as never, "s", "l");
        expect(result).not.toBeNull();
        // World bounds: topLeft = [-180, 85.051129]
        expect((result as BuiltSpecs).sourceSpec.coordinates[0][0]).toBe(-180);
    });

    it("defaults opacity to 1 when not specified", () => {
        const def = { imageSource: { url: "https://example.com/img.png" } };
        const result = buildImageSourceSpec(def, "s", "l");
        expect((result as BuiltSpecs).layerSpec.paint["raster-opacity"]).toBe(1);
    });

    it("clamps opacity to valid range [0, 1]", () => {
        const over = {
            imageSource: { url: "https://example.com/img.png", opacity: 5 },
        };
        const under = {
            imageSource: { url: "https://example.com/img.png", opacity: -1 },
        };
        expect(
            (buildImageSourceSpec(over, "s", "l") as BuiltSpecs).layerSpec.paint["raster-opacity"]
        ).toBe(1);
        expect(
            (buildImageSourceSpec(under, "s", "l") as BuiltSpecs).layerSpec.paint["raster-opacity"]
        ).toBe(0);
    });

    it("accepts data: URIs for embedded images", () => {
        const def = {
            imageSource: { url: "data:image/png;base64,abc123", coordinates: VALID_COORDS },
        };
        const result = buildImageSourceSpec(def, "s", "l");
        expect(result).not.toBeNull();
        expect((result as BuiltSpecs).sourceSpec.url).toBe("data:image/png;base64,abc123");
    });
});

// ─── applyImageBasemap ────────────────────────────────────────────────────────

describe("applyImageBasemap", () => {
    // 🛑 The declared credit was never set: the attribution control said nothing for an image.
    // It goes on the LIVE source: the style spec has no `attribution` for an image source, and
    // the engine refuses the whole source over the unknown key (measured in Chromium).
    it("sets the declared credit on the live image source, never in its spec", () => {
        const live: { attribution?: string } = {};
        const map = { ...makeMockMap(), getSource: vi.fn(() => live) };
        applyImageBasemap(map as never, VALID_DEF);
        const [, sourceSpec] = must(map.addSource.mock.calls[0], "addSource call");
        expect(Object.keys(sourceSpec).sort()).toEqual(["coordinates", "type", "url"]);
        expect(live.attribution).toBe("© Test");
    });

    it("calls addSource and addLayer on the map", () => {
        const map = makeMockMap();
        applyImageBasemap(map as never, VALID_DEF);
        expect(map.addSource).toHaveBeenCalledOnce();
        expect(map.addLayer).toHaveBeenCalledOnce();
    });

    it("inserts layer above first existing layer (below all others)", () => {
        const map = makeMockMap([{ id: "existing-layer" }]);
        applyImageBasemap(map as never, VALID_DEF, "__src__", "__lyr__");
        const addLayerCall = must(map.addLayer.mock.calls[0], "addLayer call");
        // Second argument is the beforeId — should equal the first existing layer ID
        expect(addLayerCall[1]).toBe("existing-layer");
    });

    it("adds layer without beforeId when no existing layers", () => {
        const map = makeMockMap([]);
        applyImageBasemap(map as never, VALID_DEF);
        const addLayerCall = must(map.addLayer.mock.calls[0], "addLayer call");
        expect(addLayerCall[1]).toBeUndefined();
    });

    it("does not call addSource when definition is invalid", () => {
        const map = makeMockMap();
        applyImageBasemap(map as never, { imageSource: { url: "ftp://bad" } });
        expect(map.addSource).not.toHaveBeenCalled();
    });
});
