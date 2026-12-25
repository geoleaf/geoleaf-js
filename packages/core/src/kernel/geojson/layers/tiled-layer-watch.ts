/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @file tiled-layer-watch.ts
 * @description Tells the user that a layer drawn from tiles, or from one image, gave nothing.
 *
 * Such a layer is « loaded » as soon as its source is on the map: what comes next is the engine's
 * business, and a source that refuses everything left a layer switched on and an empty map. The
 * verdicts are `kernel/map/source-yield.ts`'s; the sentences, and « once per layer », are the
 * layer loader's (`loader/load-failures.ts`).
 */

import { watchSourceYield } from "../../map/source-yield.js";
import {
    announceEmptyLayers,
    announceLayerFailures,
    recordLayerLoad,
} from "../loader/load-failures.js";
import { GeoJSONShared } from "../shared.js";
import type { GeoJSONLayerEntry, GeoJSONNativeMap } from "../core-types.js";

/** Prefix of a layer's source on the map (`maplibre-layer-registry.ts`). */
const SOURCE_PREFIX = "gl-src-";

/** The layer a source draws, when it is a tiled one and shown. */
function _shownTiledLayer(sourceId: string): GeoJSONLayerEntry | null {
    if (!sourceId.startsWith(SOURCE_PREFIX)) return null;
    const entry = GeoJSONShared.state.layers.get(sourceId.slice(SOURCE_PREFIX.length));
    if (!entry || !(entry.isRaster || entry.isVectorTile)) return null;
    return entry._visibility?.current === false ? null : entry;
}

/** Records how a layer's source ended, under the layer's label. */
function _record(sourceId: string, isLoaded: boolean): string {
    const layerId = sourceId.slice(SOURCE_PREFIX.length);
    recordLayerLoad(layerId, _shownTiledLayer(sourceId)?.label || layerId, isLoaded);
    return layerId;
}

let _stop: (() => void) | null = null;

/**
 * Watches the tiled layers of a map, in place of the previous map's.
 *
 * @param map - The native map the layers are drawn on.
 */
export function bindTiledLayerWatch(map: GeoJSONNativeMap): void {
    _stop?.();
    _stop = watchSourceYield(map, {
        watches: (id) => _shownTiledLayer(id) !== null,
        onLive: (id) => void _record(id, true),
        onVerdicts: (verdicts) => {
            const refused: string[] = [];
            const empty: string[] = [];
            for (const [id, verdict] of verdicts) {
                if (verdict === "refused") refused.push(_record(id, false));
                else empty.push(id.slice(SOURCE_PREFIX.length));
            }
            announceLayerFailures(refused);
            announceEmptyLayers(
                empty.map((id) => [id, GeoJSONShared.state.layers.get(id)?.label || id])
            );
        },
    });
}
