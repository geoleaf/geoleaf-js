/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Taxonomy capability — config reader.
 *
 * Reads `modules.taxonomy.*` from the core Config singleton (typed import —
 * the in-core equivalent of the former `GeoLeaf.Config.get` runtime seam) and
 * merges it over the built-in defaults.
 */

import type { TaxonomyConfig } from "./types.js";
import { Config } from "../../kernel/config/config-primitives.js";

/** Subset of `Config` consumed here (`get` is augmented onto Config at runtime). */
interface ConfigLike {
    get?<T = unknown>(path: string, defaultValue?: T): T;
}
const _Config = Config as ConfigLike;

/**
 * Built-in defaults. `enabled` is `true` — the capability is OPT-OUT.
 *
 * A profile that declares taxonomies expects them drawn: requiring a second key to switch the
 * capability on would leave its categories silent.
 *
 * Only an explicit `enabled: false` silences taxonomy.
 */
const DEFAULTS: TaxonomyConfig = { enabled: true };

/**
 * Reads `modules.taxonomy.*` from the running core config and merges it over the
 * built-in defaults.
 */
export function getTaxonomyConfig(): TaxonomyConfig {
    const raw = _Config.get?.<Partial<TaxonomyConfig>>("modules.taxonomy", {}) ?? {};
    return { ...DEFAULTS, ...raw };
}
