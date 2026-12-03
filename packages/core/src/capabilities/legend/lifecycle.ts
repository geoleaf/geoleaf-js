/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Legend capability — lifecycle / init wiring (S10, F1).
 *
 * Consolidates the legend init that was previously scattered across two external
 * amorces (`initLegendSafe` in the map factory + a block in `init-deferred-ui`)
 * into a single mount deferred to `geoleaf:app:ready`, mirroring the
 * filter / theme-selector pattern. The subscription goes through `whenAppReady()`: an
 * init that runs after the reveal mounts at once, instead of waiting for an event that
 * already fired.
 *
 * On ready it late-gates on the merged `modules.legend.enabled` (repeating the
 * capability gate, which `gatedModule` already evaluates on the merged config), then initialises `Legend` with the active map
 * adapter — options are read from `modules.legend` inside `Legend.init` (S10 F2, no
 * hardcoded bag) — and loads the legends of the layers active in the current theme
 * (atomic, `init` first).
 *
 * Invoked by `LegendModule` (registered by the capability's `install.ts`, gated on
 * `modules.legend.enabled`, opt-out). `LegendModule` depends on `geojson` only (NOT `ui`), so it is dequeued
 * BEFORE `ThemeEngineModule` — the dispatcher of `geoleaf:app:ready` on the themed
 * path.
 *
 * 🛑 That ordering was the ONLY thing that made the listener arrive in time, and it held on
 * the themed path alone: a profile without a default theme revealed from inside
 * `UIModule.init()`, which the registry runs BEFORE this module, and the legend stayed empty.
 * The reveal now waits for the end of `registry.init()`, and `whenAppReady()` no longer needs
 * the listener to arrive first.
 */

// B.28 — the IMPLEMENTATION, not the facade. This import used to point at
// `./public-api.js`, which made legend the only capability whose lifecycle depended
// on its own public API instead of the reverse.
import { Legend } from "./legend.js";
import {
    getAllLayerConfigs,
    registerLifecycleTeardown,
    whenAppReady,
} from "../../kernel/shared/index.js";
import { getLegendConfig } from "./config.js";
import { Core } from "../../api/geoleaf.core.js";
import { Log } from "../../utils/log/index.js";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { asArray, asObject } from "../../utils/general/type-guards.js";

/** Narrows `unknown` to a callable (local — avoids a `capabilities → app` import). */
function _asFn(value: unknown): ((...args: unknown[]) => unknown) | undefined {
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown) : undefined;
}

let _started = false;

/**
 * Loads the legend of every configured layer via the GeoJSON layer manager's
 * `_loadLayerLegend`. Must run after `Legend.init` so the module's `_map` is set.
 * Relocated verbatim from `init-deferred-ui.ts`.
 *
 * Originally filtered to the layers listed by the active theme, but `ThemeSelector`
 * never exposed a `getActiveTheme()` method (only `getCurrentTheme()`) — that read
 * was always `undefined`, so the filter always fell back to "load everything".
 * The dead theme-filtering branch was removed (roadmap nettoyage, PB-2, 2026-07-15) —
 * behavior is unchanged, this only removes code that could never do anything else.
 */
function _loadActiveThemeLayerLegends(): void {
    const g = asObject(getGeoLeaf());
    const layerManager = asObject(g?._GeoJSONLayerManager);
    const loadLayerLegend = _asFn(layerManager?._loadLayerLegend);
    // Through the `kernel/shared` BARREL, not a deep import: the boundary rule
    // forbids `capabilities/**` to reach `kernel/<dir>/<file>` directly.
    const layerConfigs = asArray(getAllLayerConfigs());
    if (!loadLayerLegend || !layerConfigs) return;

    layerConfigs.forEach((config) => {
        const configId = asObject(config)?.id;
        loadLayerLegend.call(layerManager, configId, { config });
    });
}

/** Mounts the legend once the app (map + theme layers) is ready. */
function _onAppReady(): void {
    // Late gate on the merged config. The capability gate already reads the merged
    // config at `init()`; this repeats the on/off decision (modules.legend.enabled).
    // Read inline off `getLegendConfig()`, like every sibling capability's late gate
    // (B.29 — the `isLegendEnabled()` alias was legend's alone and is resorbed).
    if (getLegendConfig().enabled === false) return;
    // Legend must be initialised before its layer legends are loaded. Options are
    // read from `modules.legend` inside Legend.init (S10 F2 — no hardcoded bag).
    try {
        Legend.init(Core.getMap());
    } catch (e) {
        Log?.warn?.("[Legend] Error during Legend module initialization:", e);
    }
    try {
        _loadActiveThemeLayerLegends();
    } catch (e) {
        Log?.warn?.("[Legend] Error loading initial layer legends:", e);
    }
}

/** Idempotent event wiring for the Legend capability. Safe to call multiple times. */
export const LegendLifecycle = {
    init(): void {
        if (_started || typeof document === "undefined") return;
        _started = true;
        // Deferred to app:ready (map + theme layers ready) — at once if the app is already.
        whenAppReady(_onAppReady);
        // 🛑 `Core.destroy()` runs the lifecycle seam and nothing else; `LegendModule.destroy()` is
        // reached only by `ModuleRegistry.destroy()`, which `Core.destroy()` does not call — only
        // the unmount of `GeoLeaf.mount()` does. Without this line a destroy landing in the legend's
        // debounced rebuild (150 ms after app:ready) let the timer mount the control on the
        // destroyed map: "map is not ready", uncaught. Registered once (the seam is a Set).
        registerLifecycleTeardown(_teardownOnDestroy);
    },

    /** Detaches the listener and tears down the legend (module destroy / test). */
    _reset(): void {
        // `_started` resets whatever the teardown throws: left `true`, the next `init()` —
        // an application mounted again — would return at once, and this capability would
        // never come back.
        try {
            if (typeof document !== "undefined") {
                document.removeEventListener("geoleaf:app:ready", _onAppReady);
            }
            Legend._reset();
        } finally {
            _started = false;
        }
    },
};

/** The legend's teardown as the lifecycle seam runs it (see `LegendLifecycle.init`). */
function _teardownOnDestroy(): void {
    LegendLifecycle._reset();
}
