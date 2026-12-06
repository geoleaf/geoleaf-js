/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Map-access capability — the map adapter the capability works on.
 *
 * Set by the module at `init()`, read by the list, the pointer and `openFeature`. Before
 * the module ran (or after its teardown) the live map is read from `GeoLeaf.Core.getMap()`
 * at call time, so a programmatic call made before the capability's own init still finds it.
 */

import type { IMapAdapter } from "../../contracts/map-adapter.contract.js";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";

let _adapter: IMapAdapter | null = null;

/** Records (or clears) the adapter the capability works on. */
export function setMapAdapter(adapter: IMapAdapter | null): void {
    _adapter = adapter;
}

/** The adapter the capability works on, or `null` when no map is mounted. */
export function getMapAdapter(): IMapAdapter | null {
    if (_adapter) return _adapter;
    const core = getGeoLeaf()?.Core as { getMap?: () => unknown } | undefined;
    const live = core?.getMap?.();
    return live && typeof live === "object" ? (live as IMapAdapter) : null;
}
