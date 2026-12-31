/*!
 * GeoLeaf Core – App / Helpers
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Application Helpers
 * Production logging, path detection, plugin verification,
 * and notification helper.
 *
 * This file creates the shared GeoLeaf._app namespace used by
 * app/boot.js and the boot module classes (app/boot-modules/*.js).
 */
import { ensureGeoLeaf } from "../utils/general/geoleaf-global.js";
import type { AppNamespace } from "./app-types.js";
import { recordLogEntry } from "../utils/log/log-record.js";
import { redactLogArgs } from "../utils/log/redact.js";
import { notifyPrimitive } from "../utils/notify/notify.primitive.js";
import { installRuntimeMetrics } from "../utils/performance/runtime-metrics.js";
import type { GeoLeafConfig } from "../kernel/config/geoleaf-config/config-types.js";

const GeoLeaf = ensureGeoLeaf();
// The runtime metrics readers: mounted HERE, where the namespace is known to exist — the metrics
// module is evaluated earlier in the shipped chunk order, and mounting there found no namespace.
installRuntimeMetrics(GeoLeaf);

/**
 * Internal namespace for the Application Bootstrap module.
 * Shared between app/app-namespace.js, app/boot.js and the boot module classes.
 * @namespace GeoLeaf._app
 * @private
 */
const _app = (GeoLeaf._app = GeoLeaf._app || {}) as AppNamespace;

// ============================================================
// Production logging system
// ============================================================
// Every line it prints also goes to the log's record (`GeoLeaf.Log.getEntries()`), with
// `source: "app"`: the boot's own messages are what a boot failure diagnostic needs most.
// The console receives what the record keeps — redacted: a boot message that quotes an address
// must not show its key to whoever opens the developer tools.
_app.AppLog = {
    log(...args: unknown[]) {
        if (location.search.includes("debug=true")) {
            // eslint-disable-next-line no-console -- intentional debug output when ?debug=true
            console.debug("[GeoLeaf]", ...redactLogArgs(args));
            recordLogEntry("debug", "app", args);
        }
    },
    info(...args: unknown[]) {
        console.info("[GeoLeaf]", ...redactLogArgs(args));
        recordLogEntry("info", "app", args);
    },
    error(...args: unknown[]) {
        console.error("[GeoLeaf]", ...redactLogArgs(args));
        recordLogEntry("error", "app", args);
    },
    warn(...args: unknown[]) {
        console.warn("[GeoLeaf]", ...redactLogArgs(args));
        recordLogEntry("warn", "app", args);
    },
};

// ============================================================
// Automatic path detection for profiles/
// ============================================================
/**
 * Automatically detects the base path to the profiles/ folder
 * based on the current URL.
 * @returns {string} Relative path to profiles/
 */
_app.getProfilesBasePath = function () {
    const currentPath = location.pathname;
    if (currentPath.includes("/demo/")) {
        return "../profiles/";
    }
    return "./profiles/";
};

// ============================================================
// Plugin verification at boot
// ============================================================
/**
 * Warns when the configuration carries a `modules.storage` block and the namespace has no storage
 * facade. No plugin is checked here: a missing one is said by the plugin registry.
 * @param {Object} cfg - Active profile configuration
 */

_app.checkPlugins = function (cfg: GeoLeafConfig) {
    const AppLog = _app.AppLog;

    // Speaks only on a namespace built without `globals.storage.ts`: the storage facade is part
    // of the kernel, so an application assembled by `globals.ts` always has it. The offline
    // engine is the in-core `offline` capability (`modules.offline`), not a plugin.
    const storageConfig = cfg?.modules?.storage;
    if (storageConfig) {
        if (!GeoLeaf.Storage) {
            AppLog.warn(
                "⚠️ Config references storage but Storage plugin is not loaded. " +
                    "Advanced features (IndexedDB, CacheManager, sync) require geoleaf-offline-ui.plugin.js. " +
                    "Basic offline caching via SW core is always available without the plugin."
            );
        }

        // ⚠️ A SECOND GUARD LIVED HERE, on `storageConfig.enableServiceWorker` —
        // removed. It NEVER fired: `grep -rl enableServiceWorker profiles/` yields
        // 0, no profile sets the key. And its message was false twice — it cited a
        // `sw.js` that no longer exists, and promised a "background sync" the
        // worker never had (no `registration.sync.register` in the repo, and the
        // path was removed by the same fix).
    }

    // The `ui.showAddPoi && !GeoLeaf.AddPOI` guard is removed with the flag it
    // read. It advised including `geoleaf-addpoi.plugin.js`, a file that no longer
    // exists; and the button it covered goes through a lazy slot, where a missing
    // plugin is a NORMAL state until the first click.
};

// ============================================================
// Helper: display a notification
// ============================================================
/**
 * Displays a user-facing notification via the notify primitive.
 * Always succeeds: buffers the message before the renderer is ready, then
 * forwards it when the toast system registers via `notifyPrimitive.registerRenderer()`.
 * @param {string} message - Message to display.
 * @returns {boolean} Always `true` — the primitive guarantees delivery.
 */
_app.showNotification = function (message: string) {
    notifyPrimitive.notify(message, "success");
    return true;
};

// `_app._ensureModule` (a lazy-loading helper) was removed along with the rest of
// the lazy machinery. It had zero production callers, and the chunk names its tests passed
// ("poi", "route") had been deleted two sprints earlier.

export { _app };
