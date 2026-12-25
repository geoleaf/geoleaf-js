/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The legend of a raster layer: one image, the one its definition names in `data.raster.legendUrl`
 * — or, with `"auto"` on a WMS source, the legend the server draws itself (`GetLegendGraphic`).
 *
 * The URL is checked against the allowed protocols before it reaches the DOM, and the image is
 * set as a property, never as markup. An image that fails to load removes its own entry: the
 * other layers' legends are left as they are.
 */

import { validateUrl } from "../../kernel/security/index.js";
import { ownFolderAddress } from "../../utils/general/own-folder-address.js";
import type { LegendData } from "./types.js";

/** The members of a layer definition's `data.raster` block the legend reads. */
interface RasterLegendSource {
    kind?: string;
    url?: string;
    layers?: string;
    version?: string;
    legendUrl?: string;
}

/** WMS version asked for when the source declares none — the one the basemaps default to. */
const _DEFAULT_WMS_VERSION = "1.3.0";

function _rasterOf(layerConfig: unknown): RasterLegendSource | null {
    const raster = (layerConfig as { data?: { raster?: unknown } } | null)?.data?.raster;
    return raster && typeof raster === "object" ? raster : null;
}

/**
 * The `GetLegendGraphic` request of a WMS source, for its first layer.
 *
 * @param source - The `data.raster` block of a WMS layer.
 * @returns The request URL, or `null` when the source names no service URL or no layer.
 */
function wmsLegendUrl(source: RasterLegendSource): string | null {
    const layer = source.layers?.split(",")[0]?.trim();
    if (!source.url || !layer) return null;
    const params = new URLSearchParams({
        SERVICE: "WMS",
        REQUEST: "GetLegendGraphic",
        VERSION: source.version ?? _DEFAULT_WMS_VERSION,
        // Required by the SLD profile of WMS 1.3.0, ignored by older servers: without it a
        // strict server answers an XML error, which the browser refuses to load as an image.
        SLD_VERSION: "1.1.0",
        FORMAT: "image/png",
        LAYER: layer,
    });
    const glue = source.url.includes("?") ? (source.url.endsWith("?") ? "" : "&") : "?";
    return `${source.url}${glue}${params.toString()}`;
}

/**
 * The URL of a raster layer's legend image: the declared one, or the WMS server's for `"auto"`.
 * An image of the profile's own folder is read from where the profile is served.
 *
 * @param source - The layer's `data.raster` block.
 * @returns The checked absolute URL, or `null` when the layer declares no legend, or one whose
 *   protocol is not allowed.
 */
function rasterLegendUrl(source: RasterLegendSource): string | null {
    const declared = source.legendUrl;
    if (typeof declared !== "string" || declared === "") return null;
    const raw =
        declared === "auto" ? (source.kind === "wms" ? wmsLegendUrl(source) : null) : declared;
    if (!raw) return null;
    try {
        return validateUrl(ownFolderAddress(raw));
    } catch {
        return null;
    }
}

/**
 * The legend of a layer that declares `data.raster`: one section, one item, whose symbol is the
 * legend image.
 *
 * @param layerConfig - A layer definition.
 * @param label - The layer's label, given to the item.
 * @returns `undefined` for a layer that is not a raster layer — its legend comes from its style;
 *   `null` for a raster layer that declares no usable legend; the legend otherwise.
 *
 * @example
 * ```ts
 * rasterLegendData(
 *     { data: { raster: { kind: "wms", url: "https://wms.example.org/wms", layers: "relief", legendUrl: "auto" } } },
 *     "Relief"
 * )?.sections[0]?.items[0]?.symbol;
 * // → { type: "image", url: "https://wms.example.org/wms?SERVICE=WMS&REQUEST=GetLegendGraphic&…" }
 * ```
 */
export function rasterLegendData(
    layerConfig: unknown,
    label: string
): LegendData | null | undefined {
    const source = _rasterOf(layerConfig);
    if (!source) return undefined;
    const url = rasterLegendUrl(source);
    if (!url) return null;
    return {
        version: "1.0",
        title: label,
        description: "",
        sections: [{ title: "", items: [{ label, order: 1, symbol: { type: "image", url } }] }],
    };
}
