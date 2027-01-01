/*!
 * @geoleaf-plugins/guided-tour — Config reader
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Single door onto the plugin's branch of the profile: every other module reads its settings
 * through here.
 */
import { coreConfigGet } from "@geoleaf/host-runtime";

const DEFAULTS = {
    enabled: true,
} as const;

/**
 * The plugin's configuration, as read from `modules.guided-tour` in the active profile.
 *
 * ⚠️ This interface is the ORACLE of the plugin's README: `check-plugin-readme-config.cjs`
 * requires every member here to be documented there.
 */
export interface PluginConfig {
    /** Offers the tour: the question of the first visit, and its function in the settings. */
    enabled: boolean;
}

/**
 * Reads the configuration from `modules.guided-tour`, over the built-in defaults.
 *
 * @returns The configuration.
 */
export function getPluginConfig(): PluginConfig {
    const cfg = coreConfigGet<{ enabled?: unknown } | null>("modules.guided-tour", null);
    return { enabled: (cfg?.enabled ?? DEFAULTS.enabled) !== false };
}
