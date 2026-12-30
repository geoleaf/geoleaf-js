/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Legend capability — config reader.
 *
 * Reads `modules.legend.*` from the core Config singleton (typed import — the
 * in-core equivalent of the former `GeoLeaf.Config.get` runtime seam) and merges
 * it over the built-in defaults.
 */

import type { LegendModuleConfig } from "./types.js";
import { Config } from "../../kernel/config/config-primitives.js";

/** Subset of `Config` consumed here (`get` is augmented onto Config at runtime). */
interface ConfigLike {
    get?<T = unknown>(path: string, defaultValue?: T): T;
}
const _Config = Config as ConfigLike;

/** Built-in defaults: the legend is there unless a profile sets `modules.legend.enabled: false`. */
const DEFAULTS: LegendModuleConfig = { enabled: true };

/**
 * Reads `modules.legend.*` from the running core config and merges it over the
 * built-in defaults.
 *
 * **Single accessor.** This module used to export a second, boolean one —
 * `isLegendEnabled()`, `getLegendConfig().enabled !== false` under another name.
 * Legend was the ONLY capability doing so: every sibling late-gate reads its own
 * `getXConfig()` inline (`scale/lifecycle.ts`, `coordinates/lifecycle.ts`,
 * `geolocation/lifecycle.ts`, `theme-toggle/module.ts`,
 * `toast-renderer/lifecycle.ts`, `filter/lifecycle.ts`,
 * `route/lifecycle.ts`, `feature-info/lifecycle.ts`). The late re-gate
 * legend needs is real — the boot gate runs on the pre-merge `baseCfg` — but it is
 * not specific to legend, and naming it bought a second spelling of one predicate for two
 * call sites, both inside this capability.
 */
export function getLegendConfig(): LegendModuleConfig {
    const raw = _Config.get?.<Partial<LegendModuleConfig>>("modules.legend", {}) ?? {};
    return { ...DEFAULTS, ...raw };
}
