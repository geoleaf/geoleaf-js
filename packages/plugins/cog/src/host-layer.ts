/*!
 * GeoLeaf COG Plugin — the image as a layer of the GeoLeaf map
 * © 2026 Mattieu Pottier — MIT License
 *
 * When the map given to `addLayer()` is the one the GeoLeaf core drives, and that core can hold
 * an image layer, the decoded image is created through `GeoLeaf.Layers.create` with a
 * `data.raster` block of kind `image`: it takes its rank among the data layers, has its row in
 * the layer manager, follows the themes and survives a basemap switch, as any layer does.
 * Otherwise the caller falls back to a direct injection on the map (`cog-renderer.ts`).
 * https://geoleaf.dev
 */

import type { GeoLeafHost } from "@geoleaf/host-runtime";
import type { CogLayerOptions } from "./types.js";

/** The core's `Layers.create`, as this module calls it. */
type CreateLayer = (def: Record<string, unknown>) => Promise<unknown>;

/** The host members this module reads beyond the typed ones. */
interface RasterHost extends GeoLeafHost {
    _RasterLayer?: unknown;
}

function _host(): RasterHost | undefined {
    return (globalThis as { GeoLeaf?: RasterHost }).GeoLeaf;
}

/**
 * The core's layer factory when `map` is the GeoLeaf map and the core holds image layers;
 * `null` otherwise (no core, a core without the raster-layer capability, or another map).
 *
 * @param map - The map handed to `addLayer()`.
 * @returns `GeoLeaf.Layers.create`, or `null`.
 */
export function hostLayerFactory(map: unknown): CreateLayer | null {
    const gl = _host();
    if (!gl?._RasterLayer) return null;
    if (gl.Core?.getMap?.()?.getNativeMap?.() !== map) return null;
    const create = gl.Layers?.["create"];
    return typeof create === "function" ? (create as CreateLayer) : null;
}

/** A non-blank text, as declared; `undefined` for anything else. */
function _text(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/**
 * Creates the decoded image as a raster layer of the GeoLeaf map.
 *
 * The credit and the licence go in the definition's `data` block, where every layer of the
 * map declares them: the core shows them in the map's attribution while the layer is drawn,
 * and cleans the credit on the way. They are handed as declared, never as markup of this
 * plugin's making.
 *
 * @param create - The factory {@link hostLayerFactory} returned.
 * @param layerId - The layer id.
 * @param url - The image URL (`geoleaf-cog://…` or `data:`).
 * @param bounds - Geographic bounds `[west, south, east, north]` in WGS84.
 * @param opts - Opacity, rank, label, credit and licence.
 * @throws {Error} When the core did not create the layer.
 */
export async function createHostImageLayer(
    create: CreateLayer,
    layerId: string,
    url: string,
    bounds: [number, number, number, number],
    opts: Pick<CogLayerOptions, "opacity" | "zIndex" | "label" | "attribution" | "licence">
): Promise<void> {
    const [west, south, east, north] = bounds;
    const attribution = _text(opts.attribution);
    const licence = _text(opts.licence);
    const created = await create({
        id: layerId,
        label: opts.label ?? layerId,
        ...(opts.zIndex !== undefined && { zIndex: opts.zIndex }),
        data: {
            raster: {
                kind: "image",
                url,
                coordinates: [
                    [west, north],
                    [east, north],
                    [east, south],
                    [west, south],
                ],
                opacity: opts.opacity ?? 1,
            },
            ...(attribution !== undefined && { attribution }),
            ...(licence !== undefined && { licence }),
        },
    });
    if (!created) throw new Error(`[GeoLeaf COG] The core did not create layer "${layerId}".`);
}

/**
 * Removes the layer from the GeoLeaf map when the core holds it.
 *
 * @param layerId - The layer id.
 * @returns `true` when the core held the layer and removed it.
 */
export function removeHostLayer(layerId: string): boolean {
    const gl = _host();
    if (!gl?.Layers?.hasLayer?.(layerId)) return false;
    gl.GeoJSON?.removeLayer?.(layerId);
    return true;
}
