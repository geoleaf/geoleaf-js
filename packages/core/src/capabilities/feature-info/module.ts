/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * FeatureInfoModule — `ICoreModule` wrapper for the in-core Feature-Info capability.
 *
 * Represents: `GeoLeaf.FeatureInfo` (attribute rendering — tooltip / popup /
 * side-panel). Reclassified from `@geoleaf-plugins/feature-info` (SR0).
 *
 * Always registered; the preset wraps it so that `init()` runs only when
 * `modules.feature-info.enabled` is not `false` at boot — the gate is read once, there.
 * `init()` wires the capability lifecycle (the `geoleaf:feature:click/hover` seam
 * listeners); `destroy()` detaches them and tears down the surfaces. Switched off at boot,
 * the capability never listens: setting `enabled` back to `true` later does not start it.
 */

import type { ILifecycleModule } from "../../contracts/core-module.contract.ts";
import type { IMapAdapter } from "../../contracts/map-adapter.contract.ts";
import type { IGeoLeafConfig } from "../../contracts/config.contract.ts";
import { FeatureInfoLifecycle } from "./lifecycle.js";

/**
 * Represents the GeoLeaf Feature-Info subsystem (attribute rendering surfaces).
 * Depends on `geojson` (emitter of the `geoleaf:feature:click/hover` seam).
 */
export class FeatureInfoModule implements ILifecycleModule {
    readonly id = "feature-info" as const;
    readonly dependencies = ["geojson"] as const;

    init(_adapter: IMapAdapter, _config: IGeoLeafConfig): void {
        FeatureInfoLifecycle.init();
    }

    destroy(): void {
        FeatureInfoLifecycle._reset();
    }
}
