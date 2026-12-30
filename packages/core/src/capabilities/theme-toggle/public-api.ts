/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Theme-toggle capability — public API surface.
 *
 * Exposes capability read helpers (`isEnabled` / `getConfig`) on
 * `GeoLeaf.ThemeToggle`. The interface draws the switch in its
 * settings; changing the theme from the host is `GeoLeaf.UI.setTheme()`.
 */

import { getThemeToggleConfig, type ThemeToggleCapabilityConfig } from "./config.js";

/** The object mounted on `GeoLeaf.ThemeToggle`. */
export interface ThemeTogglePublicApi {
    /** Returns `true` when the switch is offered (`modules.theme-toggle.enabled === true`). */
    isEnabled(): boolean;
    /** Returns the resolved `modules.theme-toggle` config (merged over the built-in defaults). */
    getConfig(): ThemeToggleCapabilityConfig;
}

/** Builds the object mounted on `GeoLeaf.ThemeToggle`. */
export function buildPublicApi(): ThemeTogglePublicApi {
    return {
        isEnabled: (): boolean => getThemeToggleConfig().enabled === true,
        getConfig: (): ThemeToggleCapabilityConfig => getThemeToggleConfig(),
    };
}
