/*!
 * GeoLeaf Core – MapLibre adapter / engine labels
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The engine's own labels, in the page's language: the map's accessible name, the popup's close
 * button, the attribution toggle, the navigation and other built-in controls.
 *
 * MapLibre writes them in English unless its `locale` option says otherwise, and it reads that
 * option at construction only. That is enough here: switching the language reloads the page.
 *
 * The keys live in the six core dictionaries as `maplibre.<engine key>`, flat. A key missing
 * from the dictionaries is left out of the option, so the engine keeps its own text rather than
 * showing a raw key.
 *
 * The map's name carries the profile's title when there is one: "Map — Tourism" says which map
 * a screen-reader user landed on; "Map" alone does not.
 */

import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { getLabel } from "../../utils/i18n/i18n.js";

/** The engine keys translated here (the scale units are symbols, left to the engine). */
export const MAPLIBRE_LOCALE_KEYS = [
    "AttributionControl.MapFeedback",
    "AttributionControl.ToggleAttribution",
    "CooperativeGesturesHandler.MacHelpText",
    "CooperativeGesturesHandler.MobileHelpText",
    "CooperativeGesturesHandler.WindowsHelpText",
    "FullscreenControl.Enter",
    "FullscreenControl.Exit",
    "GeolocateControl.FindMyLocation",
    "GeolocateControl.LocationNotAvailable",
    "GlobeControl.Disable",
    "GlobeControl.Enable",
    "LogoControl.Title",
    "Map.Title",
    "Marker.Title",
    "NavigationControl.ResetBearing",
    "NavigationControl.ZoomIn",
    "NavigationControl.ZoomOut",
    "Popup.Close",
    "TerrainControl.Disable",
    "TerrainControl.Enable",
] as const;

/** The active profile's display title, when it declares one. */
function _profileTitle(): string | null {
    const config = getGeoLeaf()?.Config as
        { getActiveProfile?: () => { displayLabel?: unknown; label?: unknown } | null } | undefined;
    const profile = config?.getActiveProfile?.();
    for (const v of [profile?.displayLabel, profile?.label]) {
        if (typeof v === "string" && v.trim() !== "") return v.trim();
    }
    return null;
}

/**
 * Builds MapLibre's `locale` option from the active dictionary.
 *
 * @returns Engine key → label, only for the keys the dictionaries define.
 */
export function buildMaplibreLocale(): Record<string, string> {
    // Pairs, then one `fromEntries`: no write through a computed key (the keys are the
    // hard-coded list above, but a computed write is what `check-dynamic-key-writes` refuses).
    const title = _profileTitle();
    const pairs: Array<[string, string]> = [];
    for (const key of MAPLIBRE_LOCALE_KEYS) {
        const dictKey = `maplibre.${key}`;
        const label =
            key === "Map.Title" && title
                ? getLabel("maplibre.Map.Title.profile", title)
                : getLabel(dictKey);
        if (label !== dictKey) pairs.push([key, label]);
    }
    return Object.fromEntries(pairs);
}
