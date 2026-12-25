/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * What the core gives every map it has just built, before any layer exists.
 */

import type { Map as MaplibreMap } from "maplibre-gl";
import { watchAttributionClearance } from "./maplibre-attribution-clearance.js";
import { CoreAttributionControl } from "./maplibre-attribution-control.js";
import { handFocusToCanvas } from "./maplibre-canvas-focus.js";
import { installSpriteImageResolver } from "./maplibre-poi-icons.js";

/**
 * Installs the icon resolver, the credits and the focus hand-over on a new map.
 *
 * @param map - The native MapLibre map, right after its construction.
 */
export function setUpMap(map: MaplibreMap): void {
    // The engine asks this before it reports a profile icon missing.
    installSpriteImageResolver(map);
    // First control of the bottom-right corner, as the engine's own was: added before any
    // other, it stays the bottom-most there.
    map.addControl(new CoreAttributionControl(), "bottom-right");
    // On a phone the expanded basemap credit covered the bottom-left controls.
    watchAttributionClearance(map);
    handFocusToCanvas(map);
}
