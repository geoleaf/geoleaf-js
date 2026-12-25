/**
 * 141 — A VECTOR-TILE LAYER DECLARED ON A PMTILES ARCHIVE DRAWS ITS FEATURES
 *
 * The capability sheet says `data.vectorTiles.tilesUrl` takes a `{z}/{x}/{y}` template OR a
 * `.pmtiles` file. Measured on a public archive, neither form drew anything: an `https://…pmtiles`
 * URL went to the engine as a tile TEMPLATE — the whole file fetched, without a range, for every
 * tile, and the layer left empty without any error — while a `pmtiles://…` URL was refused before
 * the layer was created. The `pmtiles://` protocol was only ever reached by the basemaps.
 *
 * The archive is built here, off-network: features cut by `geojson-vt`, encoded as MVT, laid out
 * as a PMTiles v3 archive (header, root directory, metadata, tile data, no compression), and served
 * by HTTP RANGE — a server that ignores ranges is refused by the reader, as a real one would be.
 * The layer is created through `GeoLeaf.Layers.create()`: the mechanism is the subject, not a
 * profile. What is read is what the engine RENDERS (`queryRenderedFeatures`).
 *
 * Seen RED on the deployed build that preceded the fix: the `https://` form rendered nothing and
 * asked for the archive without a range; the `pmtiles://` form created no sub-layer.
 */

import { GeoJSONVT } from "@maplibre/geojson-vt";
import { fromGeojsonVt } from "@maplibre/vt-pbf";
import type { BrowserContext, Page } from "@playwright/test";
import type { FeatureCollection } from "geojson";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import type { EarlyWin, EngineMap, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";

/** The members of `GeoLeaf` this spec calls. */
interface Api {
    Core: {
        getMap(): {
            getNativeMap(): EngineMap;
            getLayerRegistry(): { getSubLayerIds(layerId: string): string[] | undefined };
        };
    };
    Layers: {
        create(config: {
            id: string;
            label: string;
            geometry: string;
            data: { vectorTiles: { enabled: boolean; tilesUrl: string; layerName: string } };
        }): Promise<unknown>;
    };
}

test.use({ baseURL: baseURL("full") });

/** The one source-layer the archive holds. */
const SOURCE_LAYER = "fixture_shapes";
/** The archive is served at this path, on the page's own origin. */
const ARCHIVE_PATH = "/__e2e_vt_pmtiles__/shapes.pmtiles";
const MAX_ZOOM = 6;
const WAIT_MS = 20_000;
/** Footprint of the fixture: west, south, east, north. */
const BOUNDS: [number, number, number, number] = [-63, -37, -58, -32];

const FEATURES: FeatureCollection = {
    type: "FeatureCollection",
    features: [
        {
            type: "Feature",
            properties: { kind: "polygon" },
            geometry: {
                type: "Polygon",
                coordinates: [
                    [
                        [-62, -36],
                        [-60, -36],
                        [-60, -34],
                        [-62, -34],
                        [-62, -36],
                    ],
                ],
            },
        },
        {
            type: "Feature",
            properties: { kind: "point" },
            geometry: { type: "Point", coordinates: [-59, -33] },
        },
    ],
};

/** Appends `n` as a varint (PMTiles directories store every number this way). */
function pushVarint(out: number[], n: number): void {
    let v = n;
    while (v >= 0x80) {
        out.push((v % 0x80) | 0x80);
        v = Math.floor(v / 0x80);
    }
    out.push(v);
}

/** Writes a little-endian uint64 (values stay far below 2^53). */
function setUint64(view: DataView, offset: number, value: number): void {
    view.setUint32(offset, value % 2 ** 32, true);
    view.setUint32(offset + 4, Math.floor(value / 2 ** 32), true);
}

/**
 * PMTiles tile id: every tile of the lower zooms, then the tile's rank on the Hilbert curve of its
 * zoom (PMTiles v3 specification).
 */
function zxyToTileId(z: number, x: number, y: number): number {
    const n = 2 ** z;
    let rx;
    let ry;
    let d = 0;
    let tx = x;
    let ty = y;
    for (let s = n / 2; s >= 1; s /= 2) {
        rx = (tx & s) > 0 ? 1 : 0;
        ry = (ty & s) > 0 ? 1 : 0;
        d += s * s * ((3 * rx) ^ ry);
        if (ry === 0) {
            if (rx === 1) {
                tx = s - 1 - tx;
                ty = s - 1 - ty;
            }
            [tx, ty] = [ty, tx];
        }
    }
    return (4 ** z - 1) / 3 + d;
}

/** Tile x/y covering a longitude/latitude at zoom `z`. */
function tileOf(lon: number, lat: number, z: number): [number, number] {
    const n = 2 ** z;
    const x = Math.floor(((lon + 180) / 360) * n);
    const rad = (lat * Math.PI) / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
    return [Math.min(n - 1, Math.max(0, x)), Math.min(n - 1, Math.max(0, y))];
}

/** Builds a PMTiles v3 archive holding every non-empty tile of the fixture, zooms 0 to MAX_ZOOM. */
function buildArchive(): Buffer {
    const index = new GeoJSONVT(FEATURES, { maxZoom: MAX_ZOOM, indexMaxZoom: MAX_ZOOM });
    const tiles: { tileId: number; data: Buffer }[] = [];
    for (let z = 0; z <= MAX_ZOOM; z++) {
        const [x0, y0] = tileOf(BOUNDS[0], BOUNDS[3], z);
        const [x1, y1] = tileOf(BOUNDS[2], BOUNDS[1], z);
        for (let x = x0; x <= x1; x++) {
            for (let y = y0; y <= y1; y++) {
                const tile = index.getTile(z, x, y);
                if (!tile || tile.features.length === 0) continue;
                const data = Buffer.from(
                    fromGeojsonVt({ [SOURCE_LAYER]: tile }, { version: 2, extent: 4096 })
                );
                tiles.push({ tileId: zxyToTileId(z, x, y), data });
            }
        }
    }
    tiles.sort((a, b) => a.tileId - b.tileId);

    // Root directory: count, tile-id deltas, run lengths, lengths, then offsets (offset + 1 for
    // the first entry, 0 for an entry contiguous with the previous one).
    const dir: number[] = [];
    pushVarint(dir, tiles.length);
    let last = 0;
    for (const t of tiles) {
        pushVarint(dir, t.tileId - last);
        last = t.tileId;
    }
    for (const _ of tiles) pushVarint(dir, 1);
    for (const t of tiles) pushVarint(dir, t.data.length);
    tiles.forEach((_, i) => pushVarint(dir, i === 0 ? 1 : 0));
    const rootDir = Buffer.from(dir);
    const metadata = Buffer.from(
        JSON.stringify({ vector_layers: [{ id: SOURCE_LAYER, fields: { kind: "String" } }] })
    );
    const tileData = Buffer.concat(tiles.map((t) => t.data));

    const header = Buffer.alloc(127);
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
    header.write("PMTiles", 0, "ascii");
    view.setUint8(7, 3);
    const rootOffset = 127;
    const metaOffset = rootOffset + rootDir.length;
    const dataOffset = metaOffset + metadata.length;
    setUint64(view, 8, rootOffset);
    setUint64(view, 16, rootDir.length);
    setUint64(view, 24, metaOffset);
    setUint64(view, 32, metadata.length);
    setUint64(view, 40, 0);
    setUint64(view, 48, 0);
    setUint64(view, 56, dataOffset);
    setUint64(view, 64, tileData.length);
    setUint64(view, 72, tiles.length);
    setUint64(view, 80, tiles.length);
    setUint64(view, 88, tiles.length);
    view.setUint8(96, 1); // clustered
    view.setUint8(97, 1); // internal compression: none
    view.setUint8(98, 1); // tile compression: none
    view.setUint8(99, 1); // tile type: MVT
    view.setUint8(100, 0);
    view.setUint8(101, MAX_ZOOM);
    view.setInt32(102, Math.round(BOUNDS[0] * 1e7), true);
    view.setInt32(106, Math.round(BOUNDS[1] * 1e7), true);
    view.setInt32(110, Math.round(BOUNDS[2] * 1e7), true);
    view.setInt32(114, Math.round(BOUNDS[3] * 1e7), true);
    view.setUint8(118, 4);
    view.setInt32(119, Math.round(-60.5 * 1e7), true);
    view.setInt32(123, Math.round(-34.5 * 1e7), true);
    return Buffer.concat([header, rootDir, metadata, tileData]);
}

const ARCHIVE = buildArchive();

/**
 * Serves the archive by HTTP range, and records the `Range` header of every request.
 * @returns The ranges asked, in order (`null` = the whole file).
 */
function serveArchive(context: BrowserContext): (string | null)[] {
    const ranges: (string | null)[] = [];
    void context.route(`**${ARCHIVE_PATH}*`, async (route) => {
        const range = route.request().headers()["range"] ?? null;
        ranges.push(range);
        const m = range && /^bytes=(\d+)-(\d+)$/.exec(range);
        if (!m) {
            return route.fulfill({
                status: 200,
                contentType: "application/octet-stream",
                body: ARCHIVE,
            });
        }
        const start = Number(m[1]);
        const end = Math.min(Number(m[2]), ARCHIVE.length - 1);
        return route.fulfill({
            status: 206,
            headers: {
                "content-type": "application/octet-stream",
                "content-range": `bytes ${start}-${end}/${ARCHIVE.length}`,
                "content-length": String(end - start + 1),
                "accept-ranges": "bytes",
            },
            body: ARCHIVE.subarray(start, end + 1),
        });
    });
    return ranges;
}

/** Boots, creates one polygon layer over the archive, and frames the fixture. */
async function bootWithArchiveLayer(
    page: Page,
    id: string,
    tilesUrlOf: (origin: string) => string
): Promise<void> {
    await page.goto("/");
    await page.waitForFunction(
        () => (window as EarlyWin<Partial<Api>>).GeoLeaf?.Layers?.create,
        null,
        { timeout: WAIT_MS }
    );
    await awaitSettledCamera(page);
    await page.evaluate(
        async ([layerId, tilesUrl, layerName, bounds]) => {
            const G = (window as Win<Api>).GeoLeaf;
            await G.Layers.create({
                id: layerId,
                label: "E2E — archive PMTiles",
                geometry: "mixed",
                data: { vectorTiles: { enabled: true, tilesUrl, layerName } },
            });
            G.Core.getMap()
                .getNativeMap()
                .fitBounds(
                    [
                        [bounds[0], bounds[1]],
                        [bounds[2], bounds[3]],
                    ],
                    { animate: false, padding: 40 }
                );
        },
        [id, tilesUrlOf(new URL(page.url()).origin), SOURCE_LAYER, BOUNDS] as const
    );
}

/** The kinds the engine draws across every sub-layer of the layer, deduplicated and sorted. */
function rendered(page: Page, layerId: string): Promise<unknown[]> {
    return page.evaluate((id) => {
        const adapter = (window as Win<Api>).GeoLeaf.Core.getMap();
        const map = adapter.getNativeMap();
        const subs = adapter.getLayerRegistry().getSubLayerIds(id) ?? [];
        if (subs.length === 0) return [];
        return [
            ...new Set(
                map
                    .queryRenderedFeatures({ layers: subs })
                    .map((f): unknown => f.properties?.["kind"])
            ),
        ].sort();
    }, layerId);
}

test.beforeEach(async ({ context }) => {
    // The basemap is not this spec's subject: its third-party latency must not decide it.
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

const FORMS: { name: string; id: string; url: (origin: string) => string }[] = [
    { name: "https://….pmtiles", id: "e2e_vt_pmtiles_https", url: (o) => `${o}${ARCHIVE_PATH}` },
    {
        name: "pmtiles://https://….pmtiles",
        id: "e2e_vt_pmtiles_scheme",
        url: (o) => `pmtiles://${o}${ARCHIVE_PATH}`,
    },
];

for (const form of FORMS) {
    test(`[vector-tiles] une couche sur une archive PMTiles (${form.name}) dessine ses entités`, async ({
        page,
        context,
    }) => {
        const ranges = serveArchive(context);
        await bootWithArchiveLayer(page, form.id, form.url);

        await expect
            .poll(() => rendered(page, form.id), {
                timeout: WAIT_MS,
                message: "le polygone et le point de l'archive sont dessinés",
            })
            .toEqual(["point", "polygon"]);
        // The archive is read by range, never fetched whole: a tile-template reading would ask
        // for the full file once per tile.
        expect(ranges.length, "l'archive a été lue").toBeGreaterThan(0);
        expect(ranges, "chaque lecture porte une plage d'octets").not.toContain(null);
    });
}
