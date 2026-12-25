/**
 * A layer declaring `data.raster` is dispatched by the GeoJSON loader to the `raster-layer`
 * capability, before any other path. Without the capability in the build it is REFUSED by name:
 * falling through would load it as GeoJSON — a file that does not exist, and a failure that would
 * not say why.
 *
 * Every case marked 🔴 was seen red under the mutation its comment names.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    LoaderSingleLayer,
    setupSingleLayerDeps,
} from "../../src/kernel/geojson/loader/single-layer.js";

vi.mock("../../src/utils/general/di-accessors.js", () => ({
    getLog: () => ({ info: vi.fn(), warn: vi.fn(), debug: vi.fn(), error: vi.fn() }),
}));

const RASTER_DEF = {
    id: "risk",
    data: { raster: { kind: "xyz", url: "https://t.example.test/{z}/{x}/{y}.png" } },
};

function deps(rasterLayer: unknown) {
    const vectorTiles = { shouldUseVectorTiles: vi.fn(() => true), loadVectorTileLayer: vi.fn() };
    return {
        vectorTiles,
        deps: {
            getVectorTiles: () => vectorTiles,
            getRasterLayer: () => rasterLayer,
            getWorkerManager: () => ({ isAvailable: () => false }),
        } as unknown as Parameters<typeof setupSingleLayerDeps>[0],
    };
}

afterEach(() => {
    setupSingleLayerDeps(undefined as unknown as Parameters<typeof setupSingleLayerDeps>[0]);
});

describe("_loadSingleLayer — data.raster", () => {
    it("🔴 hands the layer to the raster-layer capability, before vector tiles (mutation: exit removed)", async () => {
        const loadRasterLayer = vi.fn(async () => ({ id: "risk", label: "Risk", featureCount: 0 }));
        const { deps: d, vectorTiles } = deps({ shouldUseRaster: () => true, loadRasterLayer });
        setupSingleLayerDeps(d);

        const result = await LoaderSingleLayer._loadSingleLayer("risk", "Risk", RASTER_DEF, {});

        expect(result).toEqual({ id: "risk", label: "Risk", featureCount: 0 });
        expect(loadRasterLayer).toHaveBeenCalledWith("risk", "Risk", RASTER_DEF);
        expect(vectorTiles.loadVectorTileLayer).not.toHaveBeenCalled();
    });

    it("🔴 loads a layer once when two callers ask for it at a time (mutation: join removed)", async () => {
        const loaded = { id: "risk", label: "Risk", featureCount: 0 };
        const loadRasterLayer = vi.fn(async () => loaded);
        setupSingleLayerDeps(deps({ loadRasterLayer }).deps);
        const ask = () => LoaderSingleLayer._loadSingleLayer("risk", "Risk", RASTER_DEF, {});

        expect(await Promise.all([ask(), ask()])).toEqual([loaded, loaded]);
        expect(loadRasterLayer).toHaveBeenCalledTimes(1);
        await ask();
        expect(loadRasterLayer).toHaveBeenCalledTimes(2);
    });

    it("🔴 refuses the layer by name when the build lacks the capability (mutation: fall-through)", async () => {
        const { deps: d } = deps(undefined);
        setupSingleLayerDeps(d);

        await expect(
            LoaderSingleLayer._loadSingleLayer("risk", "Risk", RASTER_DEF, {})
        ).rejects.toThrow(/"raster-layer" capability is not in this build/);
    });
});
