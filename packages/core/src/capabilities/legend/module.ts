/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * LegendModule — `ICoreModule` wrapper for the in-core `legend` capability (S10/F1).
 * Thin: delegates to `LegendLifecycle`, which mounts the legend on
 * `geoleaf:app:ready` (map + theme layers ready) and loads the active theme's
 * layer legends.
 *
 * Depends on `geojson` only (NOT `ui`): it is dequeued BEFORE
 * ThemeEngineModule (deps `["geojson","ui"]`), so its `app:ready` listener is
 * registered before the engine dispatches `geoleaf:theme:applied` → `app:ready`. That rank
 * no longer carries the mount on its own: `LegendLifecycle` subscribes through
 * `whenAppReady()`, which mounts at once after the reveal.
 * The `app:ready` handler runs after `ui.init()` regardless (UI precedes every
 * geojson-gated module), so the panel DOM is present when the legend mounts.
 *
 * Registered by the capability's `install.ts`, gated on `modules.legend.enabled` (opt-out via
 * CapabilityRegistry, S10 F2). Declares the function « Legend » of the menu.
 */

import type { ILifecycleModule, IModuleUISlot } from "../../contracts/core-module.contract.ts";
import type { IMapAdapter } from "../../contracts/map-adapter.contract.ts";
import type { IGeoLeafConfig } from "../../contracts/config.contract.ts";
import { LegendLifecycle } from "./lifecycle.js";

/**
 * Represents the GeoLeaf Legend subsystem (legend control, generator, renderer).
 * Depends on `geojson` (layer styles); see the module doc for the ordering rule.
 */
export class LegendModule implements ILifecycleModule {
    readonly id = "legend" as const;
    readonly dependencies = ["geojson"] as const;

    readonly ui: IModuleUISlot = {
        functions: [
            {
                id: "legend.panel",
                labelKey: "aria.toolbar.legend",
                icon: "legend",
                kind: "panel",
                zone: "explore",
                order: 30,
                opens: "legend",
                profileKey: "modules.legend.enabled",
            },
        ],
    };

    init(_adapter: IMapAdapter, _config: IGeoLeafConfig): void {
        LegendLifecycle.init();
    }

    destroy(): void {
        LegendLifecycle._reset();
    }
}
