/**
 * A `join` belongs to a layer whose features the loader holds in memory. A plugin-backed layer
 * and a vector-tile layer hold none: the join would be ignored without a word, so the schema
 * refuses the pair — and admits a join everywhere else.
 */
import { describe, it, expect } from "vitest";
import Ajv from "ajv";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const layerSchema = JSON.parse(
    readFileSync(resolve(ROOT, "profiles/schemas/layer-config.schema.json"), "utf8")
);
const validate = new Ajv({ allErrors: true, allowUnionTypes: true }).compile(layerSchema);

const JOIN = {
    table: { url: "https://example.test/t.csv", format: "csv" },
    on: { feature: "code", table: "GEO" },
    fields: { rate: { column: "VAL", type: "number", kind: "rate" } },
};
const TILES = { enabled: true, tilesUrl: "https://tiles.example/{z}/{x}/{y}.pbf" };

describe("layer-config — `join` and the layers that hold no features", () => {
    it("admits a join on a GeoJSON layer", () => {
        expect(validate({ id: "areas", data: { dataFile: "areas.geojson" }, join: JOIN })).toBe(
            true
        );
    });

    it("refuses a join on a plugin-backed layer", () => {
        expect(validate({ id: "fgb", plugin: "flatgeobuf", join: JOIN })).toBe(false);
    });

    it("refuses a join on a layer that turns its tiles on", () => {
        expect(validate({ id: "net", data: { vectorTiles: TILES }, join: JOIN })).toBe(false);
    });

    it("admits a join beside a tile block that is switched off", () => {
        expect(
            validate({ id: "net", data: { vectorTiles: { ...TILES, enabled: false } }, join: JOIN })
        ).toBe(true);
    });

    it("leaves a plugin or tile layer without join as it was", () => {
        expect(validate({ id: "fgb", plugin: "flatgeobuf" })).toBe(true);
        expect(validate({ id: "net", data: { vectorTiles: TILES } })).toBe(true);
    });
});
