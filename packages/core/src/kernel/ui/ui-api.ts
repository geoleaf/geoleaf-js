/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/** GeoLeaf UI API - implementation moved out of geoleaf.ui.js */
/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf UI Module - Main Orchestrator
 * Main UI orchestrator — delegates entirely to the sub-modules
 *
 * @author Assistant
 * @version 1.2.0 - Modular Architecture
 *
 * RESPONSIBILITIES:
 * - Unified public API surface
 * - Delegation to the specialised sub-modules
 * - Initialization and coordination of the components
 * - Compatibility layer for legacy code
 *
 * DELEGATED MODULES:
 * - Theme Management    -> _UITheme (ui/theme.js)
 * - Notifications       -> _UINotifications (ui/notifications.js)
 */

import { Log } from "../../utils/log/index.js";

// ─── GeoLeaf global namespace shape ──────────────────────────────────────────
// The namespace shape (incl. the `_UI*` sub-APIs below) is now declared canonically
// as `GeoLeafGlobal` in `src/global.d.ts`.

interface UIInitOptions {
    map?: unknown;
    mapContainer?: HTMLElement;
    filterContainer?: HTMLElement;
    buttonSelector?: string;
    autoInitOnDomReady?: boolean;
    config?: unknown;
}

interface ModuleAvailabilityStatus {
    modules: Record<string, boolean>;
    missing: string[];
    allAvailable: boolean;
}
const _g = (
    typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : {}
) as typeof globalThis & { GeoLeaf: GeoLeafGlobal & { UI: Record<string, unknown> } };
_g.GeoLeaf = _g.GeoLeaf || {};

// ========================================
//   NAMESPACE & DEPENDENCIES
// ========================================

_g.GeoLeaf.UI = _g.GeoLeaf.UI || {};

// ========================================
//   MODULE AVAILABILITY CHECKS
// ========================================

/**
 * Checks whether the required modules are available
 * @returns {Object} Per-module availability report
 */
function checkModuleAvailability(): ModuleAvailabilityStatus {
    const modules = {
        theme: !!_g.GeoLeaf._UITheme,
        // The filter panel is owned by the in-core `filter` capability (mounted on
        // `geoleaf:app:ready`) and is intentionally not probed here. Consumers read the
        // `GeoLeaf.Filter` contract (S13 — the former filter-panel shims were removed).
        notifications: !!_g.GeoLeaf._UINotifications,
    };

    const missing = Object.entries(modules)
        .filter(([_name, available]) => !available)
        .map(([name]) => name);

    if (missing.length > 0 && Log) {
        Log.warn("[UI.Orchestrator] Missing modules:", missing.join(", "));
    }

    return { modules, missing, allAvailable: missing.length === 0 };
}

// ========================================
//   API DELEGATION — REMOVED
// ========================================
//
// Two blocks lived here: `UI.initThemeToggle`/`applyTheme`/… behind
// `if (_g.GeoLeaf._UITheme)`, and `UI.Notifications` + the six `UI.show*` behind
// `if (_g.GeoLeaf._UINotifications)`. Both conditions were evaluated at MODULE
// BODY; their two writers (`globals.ui.ts` for the theme, the `toast-renderer`
// installer for the notifications) only write AT BOOT, strictly after. Both
// conditions were therefore **always false**, and neither block ever mounted
// anything.
//
// ⚠️ The theme block had already been caught up in `globals.ui.ts` — and that
// catch-up is what masked the other for months: `UI.applyTheme` worked, so nothing
// suggested a twin block stayed dead just below. Both surfaces are now wired in
// the same place, as lazy delegation.

// ========================================
//   MAIN INITIALIZATION HELPERS
// ========================================

function _checkAndLogModules() {
    const { missing, allAvailable } = checkModuleAvailability();
    if (!allAvailable) {
        Log.warn("[UI.Orchestrator] Initialization with missing modules:", missing);
    }
}

function _initThemeControl(config: Record<string, unknown>): void {
    // Apply auto-detection / explicit theme BEFORE the toggle button is initialised
    const uiConfig = (_g.GeoLeaf.Config?.get?.("ui") as Record<string, unknown> | undefined) ?? {};
    const themeConfig = (uiConfig.theme as string | undefined) ?? "auto";
    const autoFn = _g.GeoLeaf.UI.initAutoTheme as ((theme: string) => unknown) | undefined;
    if (typeof autoFn === "function") {
        try {
            autoFn(themeConfig);
        } catch (error) {
            Log.error("[UI.Orchestrator] initAutoTheme error:", error);
        }
    }
    const fn = _g.GeoLeaf.UI.initThemeToggle as
        ((config: Record<string, unknown>) => unknown) | undefined;
    if (typeof fn !== "function") return;
    try {
        fn(config);
    } catch (error) {
        Log.error("[UI.Orchestrator] Theme init error:", error);
    }
}

// ========================================
//   MAIN INITIALIZATION
// ========================================

/**
 * Main entry point for UI initialization
 * @param {Object} options - Options d'initialization
 * @param {HTMLElement} options.map - Instance de carte MapLibre
 * @param {HTMLElement} options.mapContainer - Map DOM container
 * @param {HTMLElement} options.filterContainer - Filter container
 * @param {string} options.buttonSelector - Theme button selector
 * @param {boolean} options.autoInitOnDomReady - Auto-init on DOMContentLoaded
 */
_g.GeoLeaf.UI.init = function (options: UIInitOptions = {}) {
    const config = {
        buttonSelector: options.buttonSelector || '[data-gl-role="theme-toggle"]',
        autoInitOnDomReady: !!options.autoInitOnDomReady,
    };

    _checkAndLogModules();
    _initThemeControl(config);

    if (Log) {
        Log.info(
            `[UI.Orchestrator] Initialisation complete (modules: ${Object.keys(checkModuleAvailability().modules).length})`
        );
    }
};

// ========================================
//   UTILITY & DEBUG FUNCTIONS
// ========================================

/**
 * Debug information about module state
 * @returns {Object} Detailed module status
 */
_g.GeoLeaf.UI.getModuleStatus = function () {
    return checkModuleAvailability();
};

// Version info
_g.GeoLeaf.UI.VERSION = "4.4.1";
_g.GeoLeaf.UI.BUILD = "Sprint-4.4-Modular";

if (Log) {
    Log.info(`[UI.Orchestrator] Module initialise v${_g.GeoLeaf.UI.VERSION}`);
}

const UI = _g.GeoLeaf.UI;
export { UI };
