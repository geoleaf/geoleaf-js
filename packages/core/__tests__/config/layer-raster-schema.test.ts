/**
 * A raster layer declares its source in `data.raster`, one kind at a time, each kind with its own
 * keys. The schema refuses what the layer would ignore without a word: a key of another kind, an
 * image declared offline (the preparation enumerates tiles only), and every block that reads,
 * styles or writes features — a raster layer holds none.
 */
import { describe, it, expect } from "vitest";
import Ajv from "ajv";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { latest } from "@maplibre/maplibre-gl-style-spec";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const layerSchema = JSON.parse(
    readFileSync(resolve(ROOT, "profiles/schemas/layer-config.schema.json"), "utf8")
);
const validate = new Ajv({ allErrors: true, allowUnionTypes: true }).compile(layerSchema);

const BOUNDS = { north: 1, south: 0, east: 1, west: 0 };
const XYZ = { kind: "xyz", url: "https://tiles.example.test/{z}/{x}/{y}.png" };
const WMS = { kind: "wms", url: "https://wms.example.test/wms", layers: "zones" };
const WMTS = { kind: "wmts", getCapabilitiesUrl: "https://wmts.example.test/caps.xml" };
const IMAGE = {
    kind: "image",
    url: "https://img.example.test/plan.png",
    coordinates: [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
    ],
};

function layer(raster: Record<string, unknown>, extra: Record<string, unknown> = {}) {
    return { id: "r", zIndex: 15, data: { raster }, ...extra };
}

describe("layer-config — `data.raster`", () => {
    it("admits each kind with its own keys", () => {
        for (const raster of [XYZ, WMS, WMTS, IMAGE]) expect(validate(layer(raster))).toBe(true);
        expect(
            validate(layer({ ...WMS, opacity: 0.7, legendUrl: "auto", transparent: true }))
        ).toBe(true);
        expect(
            validate(layer({ kind: "xyz", tiles: ["https://t.example.test/{z}/{x}/{y}"] }))
        ).toBe(true);
    });

    it("refuses a kind without its required keys", () => {
        expect(validate(layer({ kind: "xyz" }))).toBe(false);
        expect(validate(layer({ kind: "wms", url: WMS.url }))).toBe(false);
        expect(validate(layer({ kind: "wmts" }))).toBe(false);
        expect(validate(layer({ kind: "image", url: IMAGE.url }))).toBe(false);
        expect(validate(layer({ url: XYZ.url }))).toBe(false);
    });

    it("refuses a key that belongs to another kind", () => {
        expect(validate(layer({ ...XYZ, layers: "zones" }))).toBe(false);
        expect(validate(layer({ ...WMS, tiles: ["https://t.example.test/{z}/{x}/{y}"] }))).toBe(
            false
        );
        expect(validate(layer({ ...WMTS, url: XYZ.url }))).toBe(false);
        expect(validate(layer({ ...IMAGE, tileSize: 512 }))).toBe(false);
    });

    it("keeps `legendUrl: auto` to a WMS source, which alone can serve a legend", () => {
        expect(validate(layer({ ...XYZ, legendUrl: "auto" }))).toBe(false);
        expect(validate(layer({ ...XYZ, legendUrl: "https://img.example.test/l.png" }))).toBe(true);
    });

    it("prepares tiled kinds offline within declared bounds, and refuses an image", () => {
        expect(validate(layer({ ...XYZ, offline: true, offlineBounds: BOUNDS }))).toBe(true);
        expect(validate(layer({ ...WMS, offline: true, offlineBounds: BOUNDS }))).toBe(true);
        expect(validate(layer({ ...XYZ, offline: true }))).toBe(false);
        expect(validate(layer({ ...IMAGE, offline: true, offlineBounds: BOUNDS }))).toBe(false);
    });

    it("refuses an opacity outside 0..1", () => {
        expect(validate(layer({ ...XYZ, opacity: 1.5 }))).toBe(false);
    });

    it("refuses the blocks that act on features, beside a raster source", () => {
        for (const extra of [
            { styles: { directory: "styles", default: "a.json" } },
            { join: {} },
            { table: {} },
            { write: {} },
            { offline: { enabled: false } },
            { plugin: "cog" },
            { geometry: "polygon" },
        ]) {
            expect(validate(layer(XYZ, extra))).toBe(false);
        }
    });

    it("refuses another data source beside the raster one", () => {
        for (const data of [
            { file: "a.geojson" },
            { dataUrl: "https://d.example.test/a.geojson" },
            { vectorTiles: { enabled: true } },
            { ogcApi: { url: "https://o.example.test" } },
        ]) {
            expect(validate({ id: "r", data: { raster: XYZ, ...data } })).toBe(false);
        }
    });

    it("admits a blend mode on every kind, and refuses one the engine does not know", () => {
        for (const raster of [XYZ, WMS, WMTS, IMAGE]) {
            expect(validate(layer({ ...raster, blend: "multiply" }))).toBe(true);
            expect(validate(layer({ ...raster, blend: "burn" }))).toBe(false);
        }
    });

    it("lists exactly the blend modes of the pinned style specification", () => {
        const declared = layerSchema.properties.data.properties.raster.properties.blend.enum;
        const spec = latest as unknown as {
            paint_raster: { "raster-layer-blend": { values: Record<string, unknown> } };
        };
        const engine = Object.keys(spec.paint_raster["raster-layer-blend"].values);
        expect([...declared].sort()).toEqual([...engine].sort());
    });

    it("leaves a layer without raster as it was", () => {
        expect(validate({ id: "a", data: { file: "a.geojson" }, geometry: "polygon" })).toBe(true);
    });
});
