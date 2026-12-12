/*!
 * @geoleaf-plugins/spatial-join — Config reader
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Config reader for `@geoleaf-plugins/spatial-join`.
 *
 * Single door onto the plugin's branch of the profile: `DEFAULTS` states what the plugin does
 * when the profile says nothing, and `getPluginConfig()` merges any override over it. Every
 * other module reads the configuration through here, never through `coreConfigGet` directly —
 * a second reader is a second set of defaults, and the two diverge without a word.
 */

import { coreConfigGet } from "@geoleaf/host-runtime";

import type { AggregateSpec } from "./engine/aggregate.js";

/** One join, as the profile declares it. */
export interface JoinDeclaration {
    /** The join's id, unique in the profile: the key of its report. */
    id: string;
    /** The layer whose points are counted. */
    points: string;
    /** The layer whose polygons receive the computed fields. */
    contours: string;
    /** The fields written on the contours. */
    aggregates: AggregateSpec[];
}

const DEFAULTS = {
    enabled: true,
    joins: [] as JoinDeclaration[],
    worker: true,
    debounceMs: 150,
};

/**
 * The plugin's configuration, as read from `modules.spatial-join` in the active profile.
 *
 * ⚠️ This interface is the ORACLE of the plugin's README: `check-plugin-readme-config.cjs`
 * requires every member here to be documented there. Adding a key without documenting it
 * reddens that gate — deliberately, because a key read at runtime and written down nowhere is
 * a setting an integrator cannot find.
 */
export interface PluginConfig {
    /** Mounts the plugin when `true`. The profile may switch it off without unloading it. */
    enabled: boolean;
    /** The joins to compute. A join the plugin cannot run is reported, never silently dropped. */
    joins: JoinDeclaration[];
    /** Computes in a worker when the page allows one; `false` keeps the main thread. */
    worker: boolean;
    /** Quiet time, in milliseconds, after a write of either layer before computing again. */
    debounceMs: number;
    [key: string]: unknown;
}

/**
 * Reads the plugin configuration from the `modules.spatial-join` namespace of the running
 * core (Plugin Contract v1, INV-CONFIG), merged over the built-in defaults.
 *
 * ⚠️ `modules.spatial-join` is the plugin's ONLY branch of the profile — never open a
 * second one, whatever the key.
 *
 * @returns The merged configuration — built-in defaults under any profile override.
 * @example
 * getPluginConfig().joins.map((join) => join.id); // → ["sites-par-zone"]
 */
export function getPluginConfig(): PluginConfig {
    const raw = (coreConfigGet<Partial<PluginConfig>>("modules.spatial-join", {}) ??
        {}) as Partial<PluginConfig>;
    const merged = { ...DEFAULTS, ...raw } as PluginConfig;
    if (!Array.isArray(merged.joins)) merged.joins = [];
    if (!Number.isFinite(merged.debounceMs) || merged.debounceMs < 0) {
        merged.debounceMs = DEFAULTS.debounceMs;
    }
    return merged;
}
