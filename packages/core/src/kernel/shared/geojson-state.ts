/*!
 * GeoLeaf Core – Shared / GeoJSON State
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/** The shared state of the GeoJSON layers, and what is asked of it from outside the loader. */

import { GeoJSONShared } from "../geojson/shared.js";

/**
 * @description ESM singleton store for GeoJSON shared state — Phase 10-B Pattern D
 *
 * Re-exports GeoJSONShared from geojson/shared.js as the canonical ESM reference.
 * Consumers import from this module — canonical ESM reference for GeoJSON shared state.
 *
 * Available API:
 *   GeoJSONShared.getLayers()        → Map<layerId, layerData>
 *   GeoJSONShared.getLayerById(id)   → layerData | undefined
 *   GeoJSONShared.state.layers       → Map<layerId, layerData>
 *   GeoJSONShared.state.map          → Map | null
 *
 * @example
 * import { GeoJSONShared } from './geojson-state.js';
 * const layers = GeoJSONShared.getLayers();
 */
export { GeoJSONShared };

/**
 * Whether a loaded layer holds nothing to draw yet: a layer a plugin fills later — a computed
 * itinerary, a selection — is on the map from the start, and empty until then. It counts among
 * the visible layers, and in the legend, once it has something to show.
 *
 * @param layerId - The layer.
 * @returns `false` for a layer that is not loaded, or whose features are not held in memory
 *   (vector tiles, images, a layer a plugin draws): nothing says it is empty.
 */
export function isLayerEmpty(layerId: string): boolean {
    const entry = GeoJSONShared.state.layers.get(layerId);
    if (!entry || entry.isVectorTile || entry.isRaster || entry.config?.plugin) return false;
    return Array.isArray(entry.features) && entry.features.length === 0;
}
