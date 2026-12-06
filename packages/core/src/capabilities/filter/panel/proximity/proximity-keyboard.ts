/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Proximity — the centre designated with the keyboard.
 *
 * Manual mode waits for a click on the map. This places the same centre through the keyboard
 * pointer of the `map-access` capability (`GeoLeaf.MapAccess.pickPoint`), read off the global
 * at call time: capabilities do not import each other. The point then goes through the very
 * handler a click runs, so circle, marker, attributes and `onPointPlaced` are those of a click.
 *
 * Without `map-access` (turned off by the profile), the click and the GPS keep working; this
 * says so once in the console and answers `false`.
 */

import { getGeoLeaf } from "../../../../utils/general/geoleaf-global.js";
import { getLog } from "../../../../utils/general/di-accessors.js";
import { getLabel } from "../../../../utils/i18n/i18n.js";
import { ProximityState } from "./proximity-state.js";

/** The slice of `GeoLeaf.MapAccess` read here. */
interface PointPicker {
    pickPoint(options?: { prompt?: string }): Promise<{ lng: number; lat: number } | null>;
}

let _warned = false;

/** The keyboard pointer, when the capability is mounted. */
function _picker(): PointPicker | null {
    const ma = (getGeoLeaf() as { MapAccess?: Partial<PointPicker> } | undefined)?.MapAccess;
    return typeof ma?.pickPoint === "function" ? (ma as PointPicker) : null;
}

/** `true` when a keyboard designation is possible (the `map-access` capability is mounted). */
export function canPickProximityWithKeyboard(): boolean {
    return _picker() !== null;
}

/**
 * Designates the proximity centre with the keyboard pointer, while manual mode waits for it.
 *
 * @returns `true` when a centre was placed; `false` when the user cancelled, manual mode is not
 *   waiting, or the `map-access` capability is absent.
 */
export async function pickProximityPointWithKeyboard(): Promise<boolean> {
    const picker = _picker();
    if (!picker) {
        if (!_warned) {
            _warned = true;
            getLog().warn(
                "[GeoLeaf.Proximity] map-access is off: the centre is placed by a click or the GPS only"
            );
        }
        return false;
    }
    if (!ProximityState.clickHandler) return false;
    const lngLat = await picker.pickPoint({ prompt: getLabel("ui.proximity.keyboard_prompt") });
    const handler = ProximityState.clickHandler;
    if (!lngLat || !handler) return false;
    handler({ latlng: { lat: lngLat.lat, lng: lngLat.lng } });
    return true;
}
