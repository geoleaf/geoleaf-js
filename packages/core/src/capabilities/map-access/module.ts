/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * MapAccessModule — `ICoreModule` wrapper for the in-core `map-access` capability.
 *
 * Declares the toolbar action « Entities of the map » (mobile pill and desktop tab strip)
 * and wires the lifecycle, which opens the list panel on that action. The panel and the
 * keyboard pointer are loaded on first use: nothing but this module, the lifecycle and the
 * public API sits in the boot payload.
 */

import type { ILifecycleModule, IModuleUISlot } from "../../contracts/core-module.contract.ts";
import type { IMapAdapter } from "../../contracts/map-adapter.contract.ts";
import type { IGeoLeafConfig } from "../../contracts/config.contract.ts";
import { MapAccessLifecycle, MAP_ACCESS_ACTION } from "./lifecycle.js";

/** List icon with a map pin — static markup, never user-supplied. */
const ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 6h10M10 12h10M10 18h10"/><circle cx="5" cy="6" r="1.5"/><circle cx="5" cy="12" r="1.5"/><circle cx="5" cy="18" r="1.5"/></svg>';

/**
 * Represents keyboard access to the map. Depends on `geojson`: the list reads the layers it
 * registers.
 */
export class MapAccessModule implements ILifecycleModule {
    readonly id = "map-access" as const;
    readonly dependencies = ["geojson"] as const;

    readonly ui: IModuleUISlot = {
        mobileIcon: {
            icon: ICON,
            labelKey: "aria.toolbar.map_access",
            profileKey: "modules.map-access.enabled",
            defaultVisible: true,
            action: MAP_ACCESS_ACTION,
            // After legend (10) and share (20): the new button moves none of the others.
            order: 30,
        },
        desktopTabButton: {
            icon: ICON,
            labelKey: "aria.toolbar.map_access",
            profileKey: "modules.map-access.enabled",
            defaultVisible: true,
            action: MAP_ACCESS_ACTION,
        },
    };

    init(adapter: IMapAdapter, _config: IGeoLeafConfig): void {
        MapAccessLifecycle.init(adapter);
    }

    destroy(): void {
        MapAccessLifecycle._reset();
    }
}
