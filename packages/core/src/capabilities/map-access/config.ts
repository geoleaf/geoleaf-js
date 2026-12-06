/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Map-access capability — config reader.
 *
 * Reads `modules.map-access.*` from the core Config singleton and merges it over the
 * built-in defaults. Opt-out (`enableWhenAbsent: true`): active unless a profile sets
 * `modules.map-access.enabled: false`.
 */

import { Config } from "../../kernel/config/config-primitives.js";

/** Subset of `Config` consumed here (`get` is augmented onto Config at runtime). */
interface ConfigLike {
    get?<T = unknown>(path: string, defaultValue?: T): T;
}
const _Config = Config as ConfigLike;

/** The `modules.map-access` capability config block. */
export interface MapAccessCapabilityConfig {
    /** Capability gate — inert when `false`. Opt-out (absent → active). */
    enabled: boolean;
    /** Most entities the list shows at once; beyond, it asks to zoom in. */
    maxListed: number;
    /** Pixels the keyboard pointer moves the map per arrow key (×4 with Shift). */
    panStepPx: number;
}

/** Built-in defaults. */
const DEFAULTS: MapAccessCapabilityConfig = {
    enabled: true,
    maxListed: 200,
    panStepPx: 100,
};

/** A positive finite number, else the default — a profile typo must not freeze the list. */
function _positive(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Reads `modules.map-access.*` from the running core config and merges it over the
 * built-in defaults.
 */
export function getMapAccessConfig(): MapAccessCapabilityConfig {
    const raw = _Config.get?.<Partial<MapAccessCapabilityConfig>>("modules.map-access", {}) ?? {};
    return {
        enabled: raw.enabled !== false,
        maxListed: _positive(raw.maxListed, DEFAULTS.maxListed),
        panStepPx: _positive(raw.panStepPx, DEFAULTS.panStepPx),
    };
}
