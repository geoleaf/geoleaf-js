/**
 * An exported file reads outside GeoLeaf: its entities have a name a person knows, and it
 * carries what the source gave — not what GeoLeaf added to draw it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildKML, downloadFeatures, type ExportFormat } from "../export.js";
import { _g } from "../table-state.js";
import type { TableGeoJSONApi, TableLayerData } from "../types.js";

const at = (properties: Record<string, unknown>, id?: string) => ({
    type: "Feature",
    ...(id !== undefined && { id }),
    properties,
    geometry: { type: "Point", coordinates: [55.5, -21.1] },
});

/** Mounts a layer, exports `features`, and gives the file's text. */
async function exported(
    layer: TableLayerData,
    format: ExportFormat,
    features: ReturnType<typeof at>[],
    ids?: string[]
): Promise<string> {
    _g.GeoLeaf = {
        ..._g.GeoLeaf,
        GeoJSON: { getLayerById: () => layer } satisfies TableGeoJSONApi,
    };
    let file: Blob | null = null;
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
        file = blob as Blob;
        return "blob:x";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await downloadFeatures(features, format, "lodging", "layer", undefined, ids);
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsText(file as unknown as Blob);
    });
}
/** The names of the file's entities, the document's own left out. */
const names = (xml: string): string[] =>
    [...xml.matchAll(/<name>(.*?)<\/name>/g)].map((m) => m[1] ?? "").slice(1);

describe("what a file says of its entities", () => {
    let before: typeof _g.GeoLeaf;
    beforeEach(() => {
        before = _g.GeoLeaf;
        URL.createObjectURL ??= () => "";
        URL.revokeObjectURL ??= () => {};
    });
    afterEach(() => {
        _g.GeoLeaf = before;
        vi.restoreAllMocks();
    });

    const titled = { label: "Lodging", config: { attributes: { titleField: "properties.nom" } } };

    it.each(["kml", "gpx"] as const)("🛑 %s names them by the layer's title field", async (f) => {
        const text = await exported(titled, f, [at({ nom: "Gîte A" }), at({ nom: "Gîte B" }, "7")]);
        expect(names(text)).toEqual(["Gîte A", "Gîte B"]);
    });

    it("reads the older declaration, and a bare field name", async () => {
        const config = { capabilities: { "feature-info": { titleField: "nom" } } };
        expect(names(await exported({ config }, "kml", [at({ nom: "Gîte A" })]))).toEqual([
            "Gîte A",
        ]);
    });

    it.each(["kml", "gpx"] as const)("🛑 %s gives a rank, never `__gl_row_`", async (f) => {
        const features = [at({ nom: " " }), at({ nom: "Gîte B" }), at({})];
        const text = await exported(titled, f, features);
        expect(names(text)).toEqual(["Lodging 1", "Gîte B", "Lodging 3"]);
        expect(text).not.toContain("__gl_row_");
    });

    it("keeps, in a selection, the rank the entity has in its layer", async () => {
        const text = await exported({ label: "Lodging" }, "kml", [at({})], ["__gl_row_11"]);
        expect(names(text)).toEqual(["Lodging 12"]);
    });

    it("keeps the source's identifier when the layer names no title", async () => {
        expect(names(await exported({ label: "Lodging" }, "kml", [at({}, "A-7")]))).toEqual([
            "A-7",
        ]);
    });

    it.each(["geojson", "csv", "kml", "gpx"] as const)(
        "🛑 %s leaves out what GeoLeaf wrote into the features",
        async (f) => {
            const added = {
                symbolId: "sprite-1",
                _syncStatus: "pending",
                _topoObjectName: "obj",
                _realtimeUpdatedAt: 12,
            };
            const text = await exported(titled, f, [at({ nom: "Gîte A", _own: "kept", ...added })]);
            expect(text).toContain("Gîte A");
            expect(text).toContain("_own");
            for (const key of Object.keys(added)) expect(text).not.toContain(key);
        }
    );

    it("a multi-polygon keeps its holes in KML", () => {
        const ring = [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
        ];
        const geometry = { type: "MultiPolygon", coordinates: [[ring, ring], [ring]] };
        const kml = buildKML([{ properties: {}, geometry }], "l", ["a"]);
        expect(kml.match(/<outerBoundaryIs>/g)).toHaveLength(2);
        expect(kml.match(/<innerBoundaryIs>/g)).toHaveLength(1);
    });
});
