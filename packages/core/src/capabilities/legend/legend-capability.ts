/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `legend` capability.
 *
 * Registered by the preset loop (Pass 1) before the optional module gate so
 * that `LegendModule` is registered through the SAME `CapabilityRegistry` path as
 * every other in-core capability (labels / filter / theme-selector / …) — no
 * inline gate. S10 F2 — migrated from the former `ui.showLegend` UI flag +
 * `legendConfig` block. See `CDC_capacite-legend.md`.
 *
 * Config gate: `modules.legend.enabled`. `enableWhenAbsent: true` — opt-out
 * (active unless a profile sets it to `false`). The boot gate runs against the
 * pre-merge `baseCfg` (profile config not yet loaded by `loadActiveProfileResources`),
 * so it MUST stay opt-out; an opt-in `=== true` would read `undefined` and never
 * register. The legend is gated again late by `LegendLifecycle._onAppReady` on the
 * merged `modules.legend.enabled` (read off `getLegendConfig()`).
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

/** In-core capability declaration for the cartographic legend. */
export const LEGEND_CAPABILITY: ICapabilityDeclaration = {
    id: "legend",
    label: "Legend",
    description: "Cartographic multi-layer legend (one accordion per layer, in a panel).",
    gate: { configPath: "modules.legend.enabled", enableWhenAbsent: true },
    configSchema: {
        enabled: {
            type: "boolean",
            default: true,
            description: "Enable or disable the legend (opt-out).",
        },
    },
    // No loader: the legend ships with the eager bundle (Full and Lite). Gated via config.
};
