/*!
 * GeoLeaf Core – Basemaps / Terrain failure
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Says that the elevations of a terrain could not be loaded.
 *
 * Without them the relief is drawn flat and nothing tells it from a flat country: only the console
 * knew. It is said once for an elevation server, not once per tile nor each time the terrain is put
 * back — and only when nothing came at all (`kernel/map/source-yield.ts`): a tile missing among
 * others is a hole at sea, and there is nothing to do about it.
 */

import { getLabel } from "../../utils/i18n/i18n.js";
import { notifyPrimitive } from "../../utils/notify/notify.primitive.js";
import { watchSourceYield } from "../map/source-yield.js";
import type { NativeMap } from "./basemaps-types.js";

/** The watch in place, and the map it reads. */
let _watch: { map: NativeMap; stop: () => void } | null = null;

/** The elevation servers whose silence was said, until they give a tile. */
const _said = new Set<string>();

/**
 * Watches the elevations of the terrain just put on the map; does nothing more when it already is.
 *
 * @param map - The native map.
 * @param sourceId - The terrain's elevation source.
 * @param url - The address of its tiles, which names the server.
 */
export function watchElevations(map: NativeMap, sourceId: string, url: string): void {
    if (_watch?.map === map) return;
    stopElevationWatch();
    const stop = watchSourceYield(map, {
        watches: (id) => id === sourceId,
        onLive: () => _said.delete(url),
        onVerdicts: (verdicts) => {
            if (verdicts.get(sourceId) !== "refused" || _said.has(url)) return;
            _said.add(url);
            notifyPrimitive.notify(getLabel("toast.terrain.load_failed"), "warning");
        },
    });
    _watch = { map, stop };
}

/** Stops the watch: the terrain is no longer ours to follow. */
export function stopElevationWatch(): void {
    _watch?.stop();
    _watch = null;
}
