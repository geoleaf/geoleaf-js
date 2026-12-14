/**
 * Unit tests — `kernel/basemaps/raster-source.ts`: a raster LAYER's declared source resolves
 * through the basemaps' resolvers into the spec the adapter draws.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveRasterLayerSpec } from "../../src/kernel/basemaps/raster-source.js";
import { _clearWmtsCache } from "../../src/kernel/basemaps/wmts-resolver.js";
import { Log } from "../../src/utils/log/index.js";

const CAPS = `<?xml version="1.0"?>
<Capabilities xmlns="http://www.opengis.net/wmts/1.0" xmlns:ows="http://www.opengis.net/ows/1.1">
  <Contents>
    <Layer>
      <ows:Identifier>ortho</ows:Identifier>
      <Style isDefault="true"><ows:Identifier>normal</ows:Identifier></Style>
      <TileMatrixSetLink><TileMatrixSet>PM</TileMatrixSet></TileMatrixSetLink>
      <ResourceURL format="image/png" resourceType="tile"
        template="https://wmts.example.test/tiles/{TileMatrix}/{TileRow}/{TileCol}.png"/>
    </Layer>
    <TileMatrixSet>
      <ows:Identifier>PM</ows:Identifier>
      <ows:SupportedCRS>urn:ogc:def:crs:EPSG::3857</ows:SupportedCRS>
    </TileMatrixSet>
  </Contents>
</Capabilities>`;

afterEach(() => {
    vi.unstubAllGlobals();
    _clearWmtsCache();
});

describe("resolveRasterLayerSpec", () => {
    it("expands an xyz template over its subdomains, with rank, size and scheme", async () => {
        const spec = await resolveRasterLayerSpec(
            {
                kind: "xyz",
                url: "https://{s}.t.example.test/{z}/{x}/{y}.png",
                subdomains: "ab",
                scheme: "tms",
                tileSize: 512,
            },
            12
        );
        expect(spec).toEqual({
            zIndex: 12,
            opacity: 1,
            source: "tiles",
            tiles: [
                "https://a.t.example.test/{z}/{x}/{y}.png",
                "https://b.t.example.test/{z}/{x}/{y}.png",
            ],
            tileSize: 512,
            scheme: "tms",
        });
    });

    it("builds a WMS GetMap template that MapLibre fills tile by tile", async () => {
        const spec = await resolveRasterLayerSpec(
            { kind: "wms", url: "https://w.example.test/wms", layers: "zones", opacity: 0.4 },
            3
        );
        expect(spec?.source).toBe("tiles");
        const [url] = spec?.source === "tiles" ? spec.tiles : [];
        expect(url).toContain("REQUEST=GetMap");
        expect(url).toContain("LAYERS=zones");
        expect(url).toContain("BBOX={bbox-epsg-3857}");
        expect(spec?.opacity).toBe(0.4);
    });

    it("resolves a WMTS source from its GetCapabilities document", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => new Response(CAPS, { status: 200 }))
        );
        const spec = await resolveRasterLayerSpec(
            { kind: "wmts", getCapabilitiesUrl: "https://wmts.example.test/caps", layer: "ortho" },
            1
        );
        expect(spec?.source === "tiles" && spec.tiles[0]).toContain("{z}");
    });

    it("places an image by its corners", async () => {
        const coordinates: [
            [number, number],
            [number, number],
            [number, number],
            [number, number],
        ] = [
            [0, 1],
            [1, 1],
            [1, 0],
            [0, 0],
        ];
        const spec = await resolveRasterLayerSpec(
            { kind: "image", url: "https://i.example.test/p.png", coordinates, minZoom: 4 },
            2
        );
        expect(spec).toEqual({
            zIndex: 2,
            opacity: 1,
            minZoom: 4,
            source: "image",
            url: "https://i.example.test/p.png",
            coordinates,
        });
    });

    it("bounds the opacity to 0..1", async () => {
        const spec = await resolveRasterLayerSpec(
            { kind: "xyz", url: "https://t.example.test/{z}/{x}/{y}.png", opacity: 3 },
            0
        );
        expect(spec?.opacity).toBe(1);
    });

    it("resolves to null when the source does not resolve", async () => {
        expect(await resolveRasterLayerSpec({ kind: "xyz" }, 0)).toBeNull();
        expect(
            await resolveRasterLayerSpec({ kind: "wms", url: "https://w.example.test" }, 0)
        ).toBeNull();
        expect(
            await resolveRasterLayerSpec({ kind: "image", url: "javascript:alert(1)" }, 0)
        ).toBeNull();
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => new Response("", { status: 500 }))
        );
        expect(
            await resolveRasterLayerSpec(
                { kind: "wmts", getCapabilitiesUrl: "https://x.test/c" },
                0
            )
        ).toBeNull();
        expect(
            await resolveRasterLayerSpec({ kind: "cog" } as unknown as { kind: "xyz" }, 0)
        ).toBeNull();
    });

    it("takes an image a plugin hands the engine under a geoleaf- protocol, and no other scheme", async () => {
        const coordinates: [
            [number, number],
            [number, number],
            [number, number],
            [number, number],
        ] = [
            [0, 1],
            [1, 1],
            [1, 0],
            [0, 0],
        ];
        const image = (url: string) =>
            resolveRasterLayerSpec({ kind: "image", url, coordinates }, 0);
        expect(await image("geoleaf-cog://cog-1/1")).toMatchObject({
            source: "image",
            url: "geoleaf-cog://cog-1/1",
        });
        expect(await image("evil-cog://cog-1/1")).toBeNull();
        expect(await image("file:///etc/passwd")).toBeNull();
        expect(await image("geoleaf-cog:alert(1)")).toBeNull();
    });
});

describe("resolveRasterLayerSpec — the blend mode", () => {
    it("🔴 carries a known blend mode into the spec (mutation: blend dropped)", async () => {
        const spec = await resolveRasterLayerSpec(
            { kind: "xyz", url: "https://t.example.test/{z}/{x}/{y}.png", blend: "multiply" },
            3
        );
        expect(spec?.blend).toBe("multiply");
    });

    it("leaves the spec without blend when none is declared", async () => {
        const spec = await resolveRasterLayerSpec(
            { kind: "xyz", url: "https://t.example.test/{z}/{x}/{y}.png" },
            3
        );
        expect(spec).not.toHaveProperty("blend");
    });

    it("🔴 drops an unknown mode with a warning, so the engine never refuses the layer (mutation: no check)", async () => {
        const warn = vi.spyOn(Log, "warn").mockImplementation(() => {});
        const spec = await resolveRasterLayerSpec(
            {
                kind: "xyz",
                url: "https://t.example.test/{z}/{x}/{y}.png",
                blend: "burn" as never,
            },
            3
        );
        expect(spec).not.toBeNull();
        expect(spec).not.toHaveProperty("blend");
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"burn"'));
        warn.mockRestore();
    });
});
