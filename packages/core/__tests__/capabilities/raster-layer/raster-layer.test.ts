/**
 * Unit tests — the `raster-layer` capability: its installer, and the load of a layer declaring
 * `data.raster` — resolved, drawn by the adapter at the layer's rank, recorded in the shared
 * layer state so that the layer manager and the themes see it.
 *
 * Every case marked 🔴 was seen red under the mutation its comment names.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RASTER_LAYER_INSTALLER } from "../../../src/capabilities/raster-layer/install.js";
import { RASTER_LAYER_CAPABILITY } from "../../../src/capabilities/raster-layer/raster-layer-capability.js";
import { RasterLayer } from "../../../src/capabilities/raster-layer/raster-layer.js";
import { GeoJSONShared } from "../../../src/kernel/geojson/index.js";

const g = globalThis as unknown as { GeoLeaf?: Record<string, unknown> };
let saved: Record<string, unknown> | undefined;

function mountAdapter(adapter: Record<string, unknown> | null) {
    g.GeoLeaf = { ...(saved ?? {}), Core: { getMap: () => adapter } };
}

const XYZ_DEF = {
    id: "risk",
    zIndex: 15,
    data: { raster: { kind: "xyz", url: "https://t.example.test/{z}/{x}/{y}.png", opacity: 0.6 } },
};

beforeEach(() => {
    saved = g.GeoLeaf;
    GeoJSONShared.state.layers.clear();
});

afterEach(() => {
    if (saved === undefined) delete g.GeoLeaf;
    else g.GeoLeaf = saved;
    GeoJSONShared.state.layers.clear();
});

describe("raster-layer installer", () => {
    it("declares the capability without gate, module or loader", () => {
        expect(RASTER_LAYER_INSTALLER.declaration).toBe(RASTER_LAYER_CAPABILITY);
        expect(RASTER_LAYER_CAPABILITY.id).toBe("raster-layer");
        expect(RASTER_LAYER_CAPABILITY.gate).toBeUndefined();
        expect(RASTER_LAYER_INSTALLER.createModule).toBeUndefined();
    });

    it("mounts `_RasterLayer`, additively", () => {
        const gl: Record<string, unknown> = { existing: 1 };
        RASTER_LAYER_INSTALLER.registerGlobals(gl);
        expect(gl._RasterLayer).toBe(RasterLayer);
        expect(gl.existing).toBe(1);
    });
});

describe("RasterLayer.loadRasterLayer", () => {
    it("🔴 draws the resolved source at the layer's rank and records the layer (mutation: no state entry)", async () => {
        const addRasterLayer = vi.fn(() => ["gl-risk-raster"]);
        mountAdapter({ addRasterLayer, getNativeMap: () => null });

        const result = await RasterLayer.loadRasterLayer("risk", "Risk", XYZ_DEF);

        expect(result).toEqual({ id: "risk", label: "Risk", featureCount: 0 });
        expect(addRasterLayer).toHaveBeenCalledWith(
            "risk",
            expect.objectContaining({ zIndex: 15, opacity: 0.6, source: "tiles" })
        );
        const entry = GeoJSONShared.state.layers.get("risk");
        expect(entry?.isRaster).toBe(true);
        expect(entry?.geometryType).toBe("raster");
        expect(entry?._maplibreSubLayerIds).toEqual(["gl-risk-raster"]);
        expect(entry?.features).toEqual([]);
        expect(RasterLayer.getOpacity("risk")).toBe(0.6);
    });

    it("draws a dated address at its first date, and keeps it as declared", async () => {
        const addRasterLayer = vi.fn(() => ["gl-risk-raster"]);
        mountAdapter({ addRasterLayer, getNativeMap: () => null });
        const url = "https://t.example.test/{time}/{z}/{x}/{y}.png";
        await RasterLayer.loadRasterLayer("risk", "Risk", {
            ...XYZ_DEF,
            data: { raster: { kind: "xyz", url } },
            time: { dates: ["1990", "2000"] },
        });
        expect(addRasterLayer).toHaveBeenCalledWith(
            "risk",
            expect.objectContaining({ tiles: [url.replace("{time}", "1990")] })
        );
        expect(GeoJSONShared.state.layers.get("risk")?.rasterTemplate).toEqual([url]);
    });

    it("draws the layer's credit: data.attribution, or the raster's own, then data.licence", async () => {
        const addRasterLayer = vi.fn(() => ["gl-risk-raster"]);
        mountAdapter({ addRasterLayer, getNativeMap: () => null });
        const credit = () => (addRasterLayer.mock.calls.at(-1) as unknown[])[1];

        await RasterLayer.loadRasterLayer("risk", "Risk", {
            ...XYZ_DEF,
            data: { ...XYZ_DEF.data, attribution: "© Géorisques", licence: "Licence Ouverte 2.0" },
        });
        expect(credit()).toMatchObject({ attribution: "© Géorisques · Licence Ouverte 2.0" });

        await RasterLayer.loadRasterLayer("risk", "Risk", {
            ...XYZ_DEF,
            data: {
                raster: { ...XYZ_DEF.data.raster, attribution: "© WMS" },
                attribution: "© ignored",
                licence: "CC BY 4.0",
            },
        });
        expect(credit()).toMatchObject({ attribution: "© WMS · CC BY 4.0" });

        await RasterLayer.loadRasterLayer("risk", "Risk", XYZ_DEF);
        expect(credit()).not.toHaveProperty("attribution");
    });

    it("refuses, without drawing, a source that does not resolve", async () => {
        const addRasterLayer = vi.fn(() => []);
        mountAdapter({ addRasterLayer, getNativeMap: () => null });
        await expect(
            RasterLayer.loadRasterLayer("bad", "Bad", {
                id: "bad",
                data: { raster: { kind: "wms", url: "https://w.example.test" } },
            })
        ).rejects.toThrow(/does not resolve/);
        expect(addRasterLayer).not.toHaveBeenCalled();
        expect(GeoJSONShared.state.layers.has("bad")).toBe(false);
    });

    it("refuses when the adapter draws no raster layer", async () => {
        mountAdapter({ getNativeMap: () => null });
        await expect(RasterLayer.loadRasterLayer("risk", "Risk", XYZ_DEF)).rejects.toThrow(
            /draws no raster layer/
        );
    });

    it("tells a raster definition from another", () => {
        expect(RasterLayer.shouldUseRaster(XYZ_DEF)).toBe(true);
        expect(RasterLayer.shouldUseRaster({ id: "a", data: { file: "a.geojson" } })).toBe(false);
        expect(RasterLayer.shouldUseRaster(null)).toBe(false);
    });
});

describe("RasterLayer.setOpacity", () => {
    it("🔴 sets the opacity through the adapter and records it (mutation: not recorded)", async () => {
        const setRasterOpacity = vi.fn(() => true);
        mountAdapter({
            addRasterLayer: () => ["gl-risk-raster"],
            setRasterOpacity,
            getNativeMap: () => null,
        });
        await RasterLayer.loadRasterLayer("risk", "Risk", XYZ_DEF);

        expect(RasterLayer.setOpacity("risk", 0.25)).toBe(true);
        expect(setRasterOpacity).toHaveBeenCalledWith("risk", 0.25);
        expect(RasterLayer.getOpacity("risk")).toBe(0.25);
    });

    it("refuses a layer that is not a raster layer", () => {
        GeoJSONShared.state.layers.set("vec", { id: "vec", config: { id: "vec" } });
        expect(RasterLayer.setOpacity("vec", 0.5)).toBe(false);
        expect(RasterLayer.setOpacity("nope", 0.5)).toBe(false);
        expect(RasterLayer.getOpacity("vec")).toBeNull();
    });
});
