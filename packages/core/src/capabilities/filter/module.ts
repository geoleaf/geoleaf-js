/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * FilterModule — `ICoreModule` wrapper for the in-core Filter capability.
 *
 * Represents: `GeoLeaf.Filter` (generic attribute filter panel). Always
 * registered; `init()` is skipped when `modules.filter.enabled` is `false` (opt-out). `init()`
 * wires the capability lifecycle (panel mount on `geoleaf:app:ready` + its
 * following of the map); `destroy()` tears it down.
 *
 * Depends on `geojson` (the layers it filters + the data it reads at mount).
 */

import type { ILifecycleModule, IModuleUISlot } from "../../contracts/core-module.contract.ts";
import type { IMapAdapter } from "../../contracts/map-adapter.contract.ts";
import type { IGeoLeafConfig } from "../../contracts/config.contract.ts";
import { FilterLifecycle } from "./lifecycle.js";

/**
 * Represents the GeoLeaf Filter subsystem (generic attribute filter panel).
 * Depends on `geojson` (the layers it filters + the data it reads at mount).
 */
export class FilterModule implements ILifecycleModule {
    readonly id = "filter" as const;
    readonly dependencies = ["geojson"] as const;

    readonly ui: IModuleUISlot = {
        functions: [
            {
                id: "filter.panel",
                labelKey: "aria.toolbar.filters",
                icon: "filter",
                kind: "panel",
                zone: "explore",
                order: 40,
                opens: "filters",
                profileKey: "modules.filter.enabled",
            },
        ],
    };

    init(_adapter: IMapAdapter, _config: IGeoLeafConfig): void {
        FilterLifecycle.init();
    }

    destroy(): void {
        FilterLifecycle._reset();
    }
}
