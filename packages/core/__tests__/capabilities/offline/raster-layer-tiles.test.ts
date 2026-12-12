/**
 * A raster layer that declares `data.raster.offline` has its tiles prepared over its declared
 * extent — each under the address the map asks for it, since the cache answers an address: the
 * same template for the same tile, `{y}` flipped for TMS, and the map's own bbox for WMS.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const config = vi.hoisted(() => ({ values: {} as Record<string, unknown> }));

vi.mock("../../../src/capabilities/offline/config-seam.js", () => ({
    coreConfigGet: vi.fn((key: string, fallback: unknown) =>
        key in config.values ? config.values[key] : fallback
    ),
}));
vi.mock("../../../src/capabilities/offline/cache/storage.js", () => ({
    CacheStorage: { loadLayerSelection: vi.fn(async () => null) },
}));

const { enumerateRasterLayerTiles } =
    await import("../../../src/capabilities/offline/cache/raster-layer-tiles.js");
const { ResourceEnumerator } =
    await import("../../../src/capabilities/offline/cache/resource-enumerator.js");

/** One tile at zoom 1 over the north-west quarter of the world: x 0, y 0. */
const NW_QUARTER = { north: 80, south: 10, east: -10, west: -170 };

function layer(raster: Record<string, unknown>): Record<string, unknown> {
    return {
        data: {
            raster: {
                offline: true,
                offlineBounds: NW_QUARTER,
                cacheMinZoom: 1,
                cacheMaxZoom: 1,
                ...raster,
            },
        },
    };
}

async function urls(raster: Record<string, unknown>): Promise<string[]> {
    return (await enumerateRasterLayerTiles(layer(raster), "l1")).map((t) => t.url);
}

describe("enumerateRasterLayerTiles", () => {
    it("forms an XYZ tile's address", async () => {
        expect(await urls({ kind: "xyz", url: "https://t.example.org/{z}/{x}/{y}.png" })).toEqual([
            "https://t.example.org/1/0/0.png",
        ]);
    });

    it("flips the row of a TMS source, as the map does", async () => {
        expect(
            await urls({ kind: "xyz", url: "https://t.example.org/{z}/{x}/{y}.png", scheme: "tms" })
        ).toEqual(["https://t.example.org/1/0/1.png"]);
    });

    it("picks the template of each tile by (x + y), as the map does", async () => {
        const got = await enumerateRasterLayerTiles(
            layer({
                kind: "xyz",
                url: "https://{s}.t.example.org/{z}/{x}/{y}.png",
                subdomains: ["a", "b"],
                offlineBounds: { north: 80, south: -80, east: 170, west: -170 },
            }),
            "l1"
        );
        for (const t of got) {
            expect(t.url.startsWith(`https://${"ab"[(t.x + t.y) % 2]}.t.example.org/`)).toBe(true);
        }
        expect(got).toHaveLength(4);
    });

    it("fills a WMS tile's bbox with the map's own Web Mercator extent", async () => {
        const [url] = await urls({
            kind: "wms",
            url: "https://wms.example.org/wms",
            layers: "relief",
        });
        const half = Math.PI * 6378137;
        const bbox = new URL(url as string).searchParams.get("BBOX") ?? "";
        expect(bbox).toBe(`${-half},0,0,${half}`);
    });

    it("prepares nothing for a layer that does not declare offline", async () => {
        expect(
            await urls({
                kind: "xyz",
                url: "https://t.example.org/{z}/{x}/{y}.png",
                offline: false,
            })
        ).toEqual([]);
    });

    it("prepares nothing for a single image", async () => {
        expect(
            await urls({
                kind: "image",
                url: "https://example.org/plan.png",
                coordinates: [
                    [0, 1],
                    [1, 1],
                    [1, 0],
                    [0, 0],
                ],
            })
        ).toEqual([]);
    });

    it("prepares nothing for a layer that is not a raster layer", async () => {
        expect(await enumerateRasterLayerTiles({ data: { file: "a.geojson" } }, "l1")).toEqual([]);
    });
});

describe("the enumerator prepares a raster layer's tiles", () => {
    beforeEach(() => {
        config.values = {
            "modules.offline.cache.enableTileCache": true,
            "modules.offline.dataOrigins": [
                {
                    origin: "https://t.example.org",
                    roles: ["tiles"],
                    cacheable: true,
                    prefetch: true,
                },
            ],
        };
    });

    it("declared inline, by a layer template", async () => {
        const resources: { url: string; type: string }[] = [];
        await ResourceEnumerator._addLayerResources(
            resources,
            {
                layers: [
                    {
                        id: "relief",
                        inlineConfig: layer({
                            kind: "xyz",
                            url: "https://t.example.org/{z}/{x}/{y}.png",
                        }),
                    },
                ],
            },
            "p",
            "../profiles",
            null
        );
        expect(resources.filter((r) => r.type === "tile").map((r) => r.url)).toEqual([
            "https://t.example.org/1/0/0.png",
        ]);
    });

    it("not when the preparation leaves the tiles out", async () => {
        config.values["modules.offline.cache.enableTileCache"] = false;
        const resources: { url: string; type: string }[] = [];
        await ResourceEnumerator._addLayerResources(
            resources,
            {
                layers: [
                    {
                        id: "relief",
                        inlineConfig: layer({
                            kind: "xyz",
                            url: "https://t.example.org/{z}/{x}/{y}.png",
                        }),
                    },
                ],
            },
            "p",
            "../profiles",
            null
        );
        expect(resources.filter((r) => r.type === "tile")).toEqual([]);
    });
});
