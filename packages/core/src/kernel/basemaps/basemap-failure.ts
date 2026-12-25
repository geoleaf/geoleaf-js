/*!
 * GeoLeaf Core – Baselayers / A basemap that does not come
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 *
 * Tells the user that the basemap could not be loaded. The engine reports every failure on the
 * map's `error` event and goes on: the layers were then drawn on nothing, without a word.
 *
 * Two failures are said, once per activation of the basemap:
 *   · the whole basemap — its style document refused, its capabilities unresolved;
 *   · one of its sources that gives nothing at all: its description refused, or every tile
 *     asked for refused while none came.
 *
 * A basemap whose server answers « not found » to every tile is said too, in other words: nothing
 * came for the area shown, which the engine reads as « nothing here ». Only when none of its
 * sources gave a tile — a relief that stops at the coast is not a missing basemap.
 *
 * A tile missing among others says nothing: the map shows it, and there is nothing to do. The
 * count is `kernel/map/source-yield.ts`'s.
 * https://geoleaf.dev
 */

import { getLabel } from "../../utils/i18n/i18n.js";
import { notifyPrimitive } from "../../utils/notify/notify.primitive.js";
import { watchSourceYield } from "../map/source-yield.js";
import { _activeType, _landedStyleLandmarks } from "./basemaps-state.js";
import { BASEMAP_SOURCE_ID } from "./basemaps-apply.js";
import type { BasemapDefinition, NativeMap } from "./basemaps-types.js";

let _stop: (() => void) | null = null;

/** Says that a basemap could not be loaded, by the label the selector shows for it. */
export function notifyBasemapFailed(key: string, definition: BasemapDefinition | null): void {
    _warn("toast.basemap.load_failed", key, definition);
}

function _warn(message: string, key: string, definition: BasemapDefinition | null): void {
    notifyPrimitive.notify(getLabel(message, definition?.label || key), "warning");
}

/** Drops the watch in place: the basemap left, or its failure was said. */
export function stopBasemapWatch(): void {
    _stop?.();
    _stop = null;
}

/** Whether a source belongs to the active basemap, and not to a layer drawn over it. */
function _isBasemapSource(id: string): boolean {
    if (_activeType === "raster") return id === BASEMAP_SOURCE_ID;
    return _landedStyleLandmarks?.sourceIds?.includes(id) === true;
}

/**
 * Watches the sources of the basemap that has just been applied, in place of the previous one's.
 *
 * @param map - The native map the basemap was applied on.
 * @param key - The basemap's key.
 * @param definition - Its definition, read for its label.
 */
export function watchBasemapSources(
    map: NativeMap,
    key: string,
    definition: BasemapDefinition
): void {
    stopBasemapWatch();
    _stop = watchSourceYield(map, {
        watches: _isBasemapSource,
        onVerdicts: (verdicts, hasLive) => {
            if ([...verdicts.values()].includes("refused")) {
                stopBasemapWatch();
                notifyBasemapFailed(key, definition);
            } else if (!hasLive) {
                stopBasemapWatch();
                _warn("toast.basemap.nothing_here", key, definition);
            }
        },
    });
}
