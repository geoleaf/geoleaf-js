/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * MapAccessModule — `ICoreModule` wrapper for the in-core `map-access` capability.
 *
 * Declares the function « Entities of the map » and wires the lifecycle, which declares its pane.
 * The list and the keyboard pointer are loaded on first use: nothing but this module, the
 * lifecycle and the public API sits in the boot payload.
 */

import type { ILifecycleModule, IModuleUISlot } from "../../contracts/core-module.contract.ts";
import type { IMapAdapter } from "../../contracts/map-adapter.contract.ts";
import type { IGeoLeafConfig } from "../../contracts/config.contract.ts";
import { MapAccessLifecycle, MAP_ACCESS_PANE } from "./lifecycle.js";

/**
 * Represents keyboard access to the map. Depends on `geojson`: the list reads the layers it
 * registers.
 */
export class MapAccessModule implements ILifecycleModule {
    readonly id = "map-access" as const;
    readonly dependencies = ["geojson"] as const;

    readonly ui: IModuleUISlot = {
        functions: [
            {
                id: "map-access.list",
                labelKey: "aria.toolbar.map_access",
                icon: "list",
                kind: "panel",
                zone: "explore",
                order: 60,
                opens: MAP_ACCESS_PANE,
                profileKey: "modules.map-access.enabled",
            },
        ],
    };

    init(adapter: IMapAdapter, _config: IGeoLeafConfig): void {
        MapAccessLifecycle.init(adapter);
    }

    destroy(): void {
        MapAccessLifecycle._reset();
    }
}
