// @vitest-environment node
/*!
 * @geoleaf/profile-kit — data that is not in longitudes and latitudes
 * © 2026 Mattieu Pottier — MIT License
 */
/// <reference path="../virtual-validators.d.ts" />
import { describe, expect, it } from "vitest";

import {
    addLayer,
    createEmptyDraft,
    type DataAsset,
    dataExtents,
    declareSource,
    type JsonObject,
    loadDescriptor,
    loadValidators,
    materialize,
    readSummary,
    startOn,
    summarize,
    validate,
} from "../index.js";

/** One point, in a collection that names a coordinate system or not. */
const collection = (x: number, y: number, crs?: string): JsonObject => ({
    type: "FeatureCollection",
    ...(crs === undefined ? {} : { crs: { type: "name", properties: { name: crs } } }),
    features: [
        { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [x, y] } },
    ],
});

const LAMBERT = collection(652000, 6862000, "urn:ogc:def:crs:EPSG::2154");

function asset(data: JsonObject): DataAsset {
    return {
        path: "layers/sites/data/a.geojson",
        key: "a".repeat(64),
        size: 10,
        mediaType: "application/geo+json",
        summary: summarize(data),
    };
}

async function findings(data: JsonObject) {
    const draft = declareSource("sites", { kind: "file", file: "a.geojson" }, asset(data)).apply(
        addLayer("sites").apply(createEmptyDraft("p"))
    );
    const files = new Map([...draft.files].map(([p, f]) => [p, materialize(f, () => undefined)]));
    const { errors } = validate(draft, files, await loadValidators(), await loadDescriptor());
    return errors.filter((f) => f.key === "studio.check.projected");
}

describe("data in a projected coordinate system", () => {
    it("is an error of the layer that names the system the file declares", async () => {
        expect(await findings(LAMBERT)).toEqual([
            {
                severity: "error",
                key: "studio.check.projected",
                path: "layers/sites/sites_config.json",
                pointer: "/data/file",
                detail: "urn:ogc:def:crs:EPSG::2154",
            },
        ]);
    });

    it("is one without a declared system too: the detail gives where the data starts", async () => {
        expect((await findings(collection(652000, 6862000)))[0]?.detail).toBe("652000, 6862000");
    });

    it("lets longitudes and latitudes through, whatever system the file names", async () => {
        expect(await findings(collection(2.35, 48.85, "EPSG:4171"))).toEqual([]);
        // Data across the antimeridian passes 180.
        expect(await findings(collection(190, -17))).toEqual([]);
    });

    it("gives no extent a view could be made of", () => {
        expect(dataExtents([asset(LAMBERT)])).toEqual([]);
    });

    it("never writes bounds outside the globe, on either side", () => {
        const draft = startOn([651999, 6861999, 652100, 6862100]).apply(createEmptyDraft("p"));
        const profile = materialize(draft.files.get("profile.json")!, () => undefined);
        expect((profile["map"] as JsonObject)["bounds"]).toEqual([
            [85, 180],
            [85, 180],
        ]);
    });

    it.each([
        ["urn:ogc:def:crs:OGC:1.3:CRS84", undefined],
        ["urn:ogc:def:crs:EPSG::4326", undefined],
        ["EPSG:4326", undefined],
        ["EPSG:2154", "EPSG:2154"],
    ])("reads the system %s as %s", (name, kept) => {
        expect(readSummary(summarize(collection(2, 48, name)))?.crs).toBe(kept);
    });
});
