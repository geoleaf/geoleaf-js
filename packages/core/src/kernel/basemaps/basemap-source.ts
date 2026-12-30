/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The engine source a basemap made of images is drawn from, without drawing it — for a plugin that
 * prepares a basemap before it is shown.
 */
import { _buildRasterSourceSpec, _resolveBasemapType } from "./basemaps-apply.js";
import type { BasemapDefinition } from "./basemaps-types.js";
import { buildImageSourceSpec } from "./image-source.js";
import { buildWmsUrl, resolveWmtsTilesUrl } from "./wmts-resolver.js";

/** The source of a WMS or WMTS service, or `null` when its address does not resolve. */
async function _serviceSource(
    definition: BasemapDefinition
): Promise<Record<string, unknown> | null> {
    const isWms = definition.type === "wms";
    const url = isWms ? buildWmsUrl(definition) : await resolveWmtsTilesUrl(definition);
    if (!url) return null;
    const { sourceSpec } = _buildRasterSourceSpec({ ...definition, tiles: [url] });
    const size = isWms ? definition.wms?.tileSize : undefined;
    return typeof size === "number" ? { ...sourceSpec, tileSize: size } : sourceSpec;
}

/**
 * Resolves a basemap definition into its engine source.
 *
 * @param definition - The definition, as declared.
 * @returns A `raster` or `image` source; `null` for a vector style, a hillshade, or an address
 *   that does not resolve.
 */
export async function basemapSource(
    definition: BasemapDefinition
): Promise<Record<string, unknown> | null> {
    if (definition.type === "hillshade" || _resolveBasemapType(definition) !== "raster") {
        return null;
    }
    if (definition.type === "image") {
        return buildImageSourceSpec(definition, "", "")?.sourceSpec ?? null;
    }
    if (definition.type === "wms" || definition.type === "wmts") {
        return _serviceSource(definition);
    }
    return _buildRasterSourceSpec(definition).sourceSpec;
}
