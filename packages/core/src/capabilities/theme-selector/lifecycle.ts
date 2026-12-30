/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Theme-selector capability — lifecycle / event wiring (S8/F2).
 *
 * Hands the interface the themes to choose from and says which one is active. It waits for
 * `geoleaf:app:ready` (layers loaded, default theme applied by ThemeEngineModule), through
 * `whenAppReady()`: an init that runs after the reveal reads them at once.
 *
 * The DEFAULT theme is applied by ThemeEngineModule (kernel), never here.
 * Registered by `ThemeSelectorModule` when the `theme-selector` capability is enabled
 * (`modules.theme-selector.enabled === true`, **opt-in** — S8/F3).
 *
 * `ThemeSelectorModule` depends on `geojson` (not `ui`/`theme-engine`) so this init()
 * — and thus the `app:ready` subscription below — runs BEFORE ThemeEngineModule
 * dispatches `geoleaf:theme:applied` → `geoleaf:app:ready`.
 */

import { ThemeSelector } from "./theme-selector.js";
import { Log } from "../../utils/log/index.js";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { whenAppReady } from "../../kernel/shared/index.js";
import { errorMessage } from "../../utils/errors/error-message.js";

let _started = false;

/**
 * Reads the themes once the app (data) is ready. Without an active profile there is none to read.
 */
function _onAppReady(): void {
    if (typeof document === "undefined") return;

    const config = getGeoLeaf()?.Config as { getActiveProfileId?: () => unknown } | undefined;
    const profileId =
        typeof config?.getActiveProfileId === "function" ? config.getActiveProfileId() : null;

    if (typeof profileId !== "string" || !profileId) return;

    ThemeSelector.init({ profileId }).catch((e: unknown) => {
        Log.warn("[ThemeSelector] init failed:", errorMessage(e));
    });
}

/** Idempotent event wiring for the theme-selector capability. Safe to call twice. */
export const ThemeSelectorLifecycle = {
    init(): void {
        if (_started || typeof document === "undefined") return;
        _started = true;
        // Deferred to app:ready (layers + default theme ready) — at once if the app is already.
        whenAppReady(_onAppReady);
    },

    /** Detaches the listener and tears down the selector (module destroy / test). */
    _reset(): void {
        // `_started` resets whatever the teardown throws: left `true`, the next `init()` —
        // an application mounted again — would return at once, and this capability would
        // never come back.
        try {
            if (typeof document !== "undefined") {
                document.removeEventListener("geoleaf:app:ready", _onAppReady);
            }
            ThemeSelector.destroy();
        } finally {
            _started = false;
        }
    },
};
