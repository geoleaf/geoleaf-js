/**
 * @tests adapters/maplibre — a chunk that did not come is asked for again
 *
 * A module fetched on demand can fail once: a network cut in the field. Holding on to that first
 * failure left PMTiles layers blank, and polygons without their circles, until a reload.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { MaplibreLayerRegistry } from "../../src/adapters/maplibre/maplibre-layer-registry.js";
import type { MaplibreMap } from "../../src/adapters/maplibre/maplibre-adapter-types.js";

/** A module factory whose first import fails and whose next ones succeed. */
function failsOnce(load: () => object): () => object {
    let failed = false;
    return () => {
        if (failed) return load();
        failed = true;
        throw new Error("network cut");
    };
}

afterEach(() => {
    vi.doUnmock("pmtiles");
    vi.doUnmock("../../src/utils/geo/interior-point.js");
    vi.unstubAllGlobals();
    vi.resetModules();
});

describe("a chunk that did not come", () => {
    it("🛑 the pmtiles library: the next tile asks for it again", async () => {
        const tile = vi.fn(async () => ({ data: "tile" }));
        const library = (): object => ({
            Protocol: class {
                tile = tile;
            },
        });
        vi.doMock("pmtiles", failsOnce(library));
        const { registerPmtilesProtocol } =
            await import("../../src/adapters/maplibre/maplibre-pmtiles.js");
        const addProtocol = vi.fn();
        vi.stubGlobal("maplibregl", { addProtocol });
        registerPmtilesProtocol();
        const handler = addProtocol.mock.calls[0]?.[1] as (
            params: object,
            controller: AbortController
        ) => Promise<unknown>;
        await expect(handler({}, new AbortController())).rejects.toThrow();
        await expect(handler({}, new AbortController())).resolves.toEqual({ data: "tile" });
    });

    it("🛑 the interior point: the layer's next write draws the circles", async () => {
        vi.doMock(
            "../../src/utils/geo/interior-point.js",
            failsOnce(() => ({ interiorPoint: () => [1, 1] }))
        );
        const { ProportionalSymbols } =
            await import("../../src/adapters/maplibre/maplibre-proportional.js");
        const setData = vi.fn();
        const shape = {
            type: "Feature",
            properties: { id: 1, pop: 4 },
            geometry: { type: "Polygon", coordinates: [] },
        };
        const map = {
            addSource: vi.fn(),
            getSource: () => ({ setData }),
            removeSource: vi.fn(),
            addLayer: vi.fn(),
            getLayer: () => undefined,
            removeLayer: vi.fn(),
            getLayersOrder: () => [],
        } as unknown as MaplibreMap;
        const registry = new MaplibreLayerRegistry();
        registry.register("dep", ["fill"], 0, { geometryTypes: new Set(["Polygon"]) });
        const symbols = new ProportionalSymbols();
        const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));
        const style = { field: "pop", maxRadius: 30, maxValue: 400 };
        symbols.wear(map, registry, "dep", style, { features: [shape] });
        await settle();
        expect(setData).not.toHaveBeenCalled();
        symbols.reanchor(map, "dep", { features: [shape] });
        await settle();
        expect(setData).toHaveBeenCalledTimes(1);
    });
});
