// @vitest-environment node
/*!
 * @geoleaf/profile-kit — the rank a new layer is drawn at
 * © 2026 Mattieu Pottier — MIT License
 */
import { describe, expect, it } from "vitest";

import {
    addLayer,
    createEmptyDraft,
    type DataAsset,
    declareSource,
    drawnKind,
    drawOrder,
    layerIds,
    type ProfileDraft,
    setValue,
    summarize,
    type SourceDecl,
} from "../index.js";

const COORDINATES = {
    Point: [2, 48],
    LineString: [
        [2, 48],
        [3, 49],
    ],
    Polygon: [
        [
            [2, 48],
            [3, 48],
            [3, 49],
            [2, 48],
        ],
    ],
};

/** A data file holding one feature of a geometry type. */
function asset(layer: string, type: keyof typeof COORDINATES): DataAsset {
    const geometry = { type, coordinates: COORDINATES[type] };
    return {
        path: `layers/${layer}/data/a.geojson`,
        key: "a".repeat(64),
        size: 10,
        mediaType: "application/geo+json",
        summary: summarize({
            type: "FeatureCollection",
            features: [{ type: "Feature", properties: {}, geometry }],
        }),
    };
}

/** Adds a layer and declares its source, as an editor does. */
function add(
    draft: ProfileDraft,
    id: string,
    source: keyof typeof COORDINATES | SourceDecl
): ProfileDraft {
    const layer = addLayer(id).apply(draft);
    return typeof source === "string"
        ? declareSource(id, { kind: "file", file: "a.geojson" }, asset(id, source)).apply(layer)
        : declareSource(id, source).apply(layer);
}

const order = (draft: ProfileDraft) => drawOrder(draft, layerIds(draft)).map((l) => l.id);
const rankOf = (draft: ProfileDraft, id: string) =>
    drawOrder(draft, layerIds(draft)).find((l) => l.id === id)?.zIndex;

describe("the rank of a new layer", () => {
    it("draws points over lines over surfaces over images, whatever the order they were added", () => {
        let draft = add(createEmptyDraft("p"), "points", "Point");
        draft = add(draft, "surfaces", "Polygon");
        draft = add(draft, "lines", "LineString");
        draft = add(draft, "image", {
            kind: "raster",
            raster: { kind: "xyz", url: "https://x.org/{z}/{x}/{y}.png" },
        });
        expect(order(draft)).toEqual(["points", "lines", "surfaces", "image"]);
    });

    it("draws the last layer added over those of its kind, so that no two share a rank", () => {
        let draft = add(createEmptyDraft("p"), "a", "Polygon");
        draft = add(draft, "b", "Polygon");
        expect([rankOf(draft, "a"), rankOf(draft, "b")]).toEqual([20, 21]);
    });

    it("never replaces a rank the profile gives", () => {
        const path = "layers/sites/sites_config.json";
        let draft = addLayer("sites").apply(createEmptyDraft("p"));
        draft = setValue(path, "/zIndex", 7).apply(draft);
        draft = declareSource(
            "sites",
            { kind: "file", file: "a.geojson" },
            asset("sites", "Point")
        ).apply(draft);
        expect(rankOf(draft, "sites")).toBe(7);
    });

    it("ranks what it cannot read with the surfaces, a mapped JSON and a told geometry with theirs", () => {
        const url = "https://x.org/a";
        let draft = add(createEmptyDraft("p"), "unknown", { kind: "dataUrl", url });
        draft = add(draft, "mapped", { kind: "dataUrl", url, mapping: { name: "m" } });
        const told = addLayer("told").apply(draft);
        draft = declareSource("told", { kind: "dataUrl", url }, undefined, "line").apply(told);
        expect(["unknown", "mapped", "told"].map((id) => rankOf(draft, id))).toEqual([20, 60, 40]);
    });

    it.each([
        [["Point", "MultiPolygon"], "surface"],
        [["MultiLineString", "Point"], "line"],
        [["MultiPoint"], "point"],
        [["GeometryCollection", "null"], null],
    ])("reads %j as %s", (types, kind) => {
        expect(drawnKind(types)).toBe(kind);
    });
});
