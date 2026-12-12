// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — the keys a raster source switches off, held equal to the schema
 * © 2026 Mattieu Pottier — MIT License
 *
 * Declaring a raster source switches off every key the profile schema refuses beside
 * `data.raster`. The studio keeps that list as a constant: a key the schema adds to its refusal
 * and the constant misses would leave the layer invalid after the conversion, and nothing else
 * would say so before an export failed validation.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { FEATURE_POINTERS, RASTER_KINDS, SOURCE_POINTERS } from "../domain/source.js";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");
const SCHEMA = path.join(REPO, "profiles", "schemas", "layer-config.schema.json");

interface Branch {
    if?: { required?: string[]; properties?: { data?: { required?: string[] } } };
    then?: { properties?: Record<string, unknown> };
}

/** The root keys the schema refuses on a layer that declares `data.raster`. */
function refusedBesideRaster(): string[] {
    const schema = JSON.parse(fs.readFileSync(SCHEMA, "utf8")) as { allOf?: Branch[] };
    const branch = (schema.allOf ?? []).find((b) =>
        b.if?.properties?.data?.required?.includes("raster")
    );
    if (!branch)
        throw new Error("No branch of layer-config.schema.json conditions on data.raster.");
    return Object.entries(branch.then?.properties ?? {})
        .filter(([, rule]) => rule === false)
        .map(([key]) => key)
        .sort();
}

describe("a raster source — the keys it switches off", () => {
    it("are exactly the root keys the schema refuses beside data.raster", () => {
        // `plugin` and `inlineData` are source families: the source list switches them off.
        const roots = [...FEATURE_POINTERS, ...SOURCE_POINTERS]
            .map((p) => p.slice(1))
            .filter((key) => !key.includes("/"));
        const switched = [...new Set(roots)].filter((key) => refusedBesideRaster().includes(key));
        expect(switched.sort()).toEqual(refusedBesideRaster());
        // A feature key the schema does not refuse would be taken away for nothing.
        for (const p of FEATURE_POINTERS) expect(refusedBesideRaster()).toContain(p.slice(1));
    });
});

describe("a raster source — the kinds the form offers", () => {
    it("are exactly the kinds the schema enumerates", () => {
        const schema = JSON.parse(fs.readFileSync(SCHEMA, "utf8")) as {
            properties: {
                data: { properties: { raster: { properties: { kind: { enum: string[] } } } } };
            };
        };
        expect([...RASTER_KINDS]).toEqual(
            schema.properties.data.properties.raster.properties.kind.enum
        );
    });
});
