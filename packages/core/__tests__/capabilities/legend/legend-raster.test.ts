/**
 * The legend of a raster layer: the image its definition names, or the one a WMS server draws
 * (`legendUrl: "auto"`); an image that fails to load removes its own item and nothing else.
 */
import { describe, expect, it } from "vitest";

import { rasterLegendData } from "../../../src/capabilities/legend/legend-raster.js";
import { _LegendSymbols } from "../../../src/kernel/ui/legend-symbols.js";

const WMS = { kind: "wms", url: "https://wms.example.org/wms", layers: "relief,roads" };

function urlOf(raster: Record<string, unknown>): string | undefined {
    const data = rasterLegendData({ data: { raster } }, "Relief");
    return data?.sections[0]?.items[0]?.symbol.url as string | undefined;
}

describe("rasterLegendData", () => {
    it("leaves a layer without data.raster to its style", () => {
        expect(rasterLegendData({ data: { file: "a.geojson" } }, "A")).toBeUndefined();
    });

    it("gives no legend to a raster layer that declares none", () => {
        expect(rasterLegendData({ data: { raster: WMS } }, "Relief")).toBeNull();
    });

    it("draws the declared image, under the layer's label", () => {
        const data = rasterLegendData(
            { data: { raster: { ...WMS, legendUrl: "https://example.org/legend.png" } } },
            "Relief"
        );
        expect(data?.sections[0]?.items[0]).toEqual({
            label: "Relief",
            order: 1,
            symbol: { type: "image", url: "https://example.org/legend.png" },
        });
    });

    it("🛑 reads an image of the profile's own folder where the profile is served", () => {
        const g = globalThis as { GeoLeaf?: unknown };
        const before = g.GeoLeaf;
        const data = { activeProfile: "monde", profilesBasePath: "https://cdn.example.org/p/" };
        g.GeoLeaf = { Config: { get: (key: string) => (key === "data" ? data : undefined) } };
        try {
            const own = "profiles/monde/layers/relief/legend.svg";
            expect(urlOf({ ...WMS, legendUrl: own })).toBe(
                "https://cdn.example.org/p/monde/layers/relief/legend.svg"
            );
        } finally {
            g.GeoLeaf = before;
        }
    });

    it("asks a WMS server for the legend of its first layer, with the source's version", () => {
        const url = new URL(urlOf({ ...WMS, version: "1.1.1", legendUrl: "auto" }) as string);
        expect(url.origin + url.pathname).toBe("https://wms.example.org/wms");
        expect(url.searchParams.get("REQUEST")).toBe("GetLegendGraphic");
        expect(url.searchParams.get("LAYER")).toBe("relief");
        expect(url.searchParams.get("VERSION")).toBe("1.1.1");
        expect(url.searchParams.get("FORMAT")).toBe("image/png");
    });

    it("names the SLD version: a WMS 1.3.0 server answers an XML error without it", () => {
        const url = new URL(urlOf({ ...WMS, legendUrl: "auto" }) as string);
        expect(url.searchParams.get("SLD_VERSION")).toBe("1.1.0");
    });

    it("keeps the parameters a WMS URL already carries", () => {
        const url = new URL(
            urlOf({
                ...WMS,
                url: "https://wms.example.org/wms?map=relief",
                legendUrl: "auto",
            }) as string
        );
        expect(url.searchParams.get("map")).toBe("relief");
        expect(url.searchParams.get("REQUEST")).toBe("GetLegendGraphic");
    });

    it('builds no "auto" legend for a source that is not WMS', () => {
        expect(
            urlOf({ kind: "xyz", url: "https://t.example.org/{z}/{x}/{y}.png", legendUrl: "auto" })
        ).toBeUndefined();
    });

    it("refuses a legend address whose protocol is not allowed", () => {
        expect(urlOf({ ...WMS, legendUrl: "javascript:alert(1)" })).toBeUndefined();
    });
});

describe("the image symbol", () => {
    function item(url: string): { list: HTMLElement; img: HTMLImageElement } {
        const list = document.createElement("div");
        const itemEl = document.createElement("div");
        itemEl.className = "gl-legend__item";
        const symbol = document.createElement("div");
        itemEl.appendChild(symbol);
        list.appendChild(itemEl);
        const img = _LegendSymbols.renderSymbol(symbol, { type: "image", url }) as HTMLImageElement;
        return { list, img };
    }

    it("shows the image, without markup", () => {
        const { list, img } = item("https://example.org/legend.png");
        expect(img.tagName).toBe("IMG");
        expect(img.getAttribute("src")).toBe("https://example.org/legend.png");
        expect(list.querySelector(".gl-legend__item--image")).not.toBeNull();
    });

    it("removes its own item when the image fails, and leaves the others", () => {
        const { list, img } = item("https://example.org/broken.png");
        const other = document.createElement("div");
        other.className = "gl-legend__item";
        list.appendChild(other);
        img.dispatchEvent(new Event("error"));
        expect(list.querySelectorAll(".gl-legend__item")).toHaveLength(1);
        expect(list.firstElementChild).toBe(other);
    });
});
