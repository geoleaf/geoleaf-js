/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description GeoLeaf PWA Manager — orchestrates the install prompt experience.
 *
 * Activated by `GeoLeaf.PWA.init(config)` after the application config is loaded.
 * The install prompt is **opt-in**: it only activates when
 * `modules.pwa.installPrompt.enabled` is `true` in the configuration.
 *
 * Platform routing:
 * - **iOS Safari** → `IosBanner` (manual instructions — `beforeinstallprompt` not available on iOS)
 * - **Android / Chrome / Edge** → `InstallPrompt` (native `beforeinstallprompt` banner)
 *
 * @example
 * // geoleaf.config.json
 * {
 *   "modules": {
 *     "pwa": {
 *       "enabled": true,
 *       "name": "My App",
 *       "short_name": "MyApp",
 *       "theme_color": "#2d6a4f",
 *       "background_color": "#ffffff",
 *       "installPrompt": { "enabled": true }
 *     }
 *   }
 * }
 */

import { SWRegister } from "../../kernel/storage/index.js";
import { InstallPrompt } from "./install-prompt.js";
import { IosBanner } from "./ios-banner.js";
import { isIOS, isIOSInstallable } from "./platform.js";

/**
 * Configuration for the PWA install prompt behaviour.
 */
export interface InstallPromptConfig {
    /**
     * Set to `true` to enable the install banner.
     * @defaultValue false
     */
    enabled?: boolean;
}

/**
 * The `modules.pwa` configuration block.
 *
 * **Canonical shape** — this is the single declaration of the block. `lifecycle.ts` and
 * `install.ts` derive their own narrower views from it with `Pick<>` rather than
 * redeclaring it (they used to, and the three copies had already drifted apart: neither
 * carried the manifest fields, and this one carried neither `enabled` nor
 * `offlineDetector`). The authoritative runtime schema is `pwa-capability.ts` — keep the
 * two in sync.
 *
 * @example
 * // profiles/geoleaf.config.json
 * {
 *   "modules": {
 *     "pwa": {
 *       "enabled": true,
 *       "name": "My App",
 *       "short_name": "MyApp",
 *       "theme_color": "#2d6a4f",
 *       "background_color": "#ffffff",
 *       "installPrompt": { "enabled": true },
 *       "offlineDetector": { "enabled": true }
 *     }
 *   }
 * }
 */
export interface PWAConfig {
    /**
     * Master gate (**opt-in**, defaults to `false`): registers the service worker, enables
     * the install prompt and emits the manifest. Everything below is inert without it.
     */
    enabled?: boolean;
    /** Full application name — used in the generated `manifest.json`. */
    name?: string;
    /** Short name displayed under the home-screen icon. */
    short_name?: string;
    /** Description of the application. */
    description?: string;
    /** Theme color for the browser chrome and splash screen (hex, e.g. `"#2d6a4f"`). */
    theme_color?: string;
    /** Background color for the PWA splash screen (hex, e.g. `"#ffffff"`). */
    background_color?: string;
    /** Install prompt / iOS banner configuration. */
    installPrompt?: InstallPromptConfig;
    /** Online/offline connectivity badge. */
    offlineDetector?: { enabled?: boolean };
}

/** Name shown to the user who installs. Set by `init`. */
let _appName = "GeoLeaf";

/**
 * GeoLeaf PWA Manager.
 * Initializes the appropriate install prompt experience based on the platform.
 */
export const PWAManager = {
    /**
     * Initializes the PWA install prompt for the current platform.
     *
     * - **Opt-in**: does nothing unless `config.installPrompt.enabled === true`.
     * - **iOS Safari**: displays a bottom sheet with manual install instructions.
     * - **Other browsers**: listens for `beforeinstallprompt` and shows a custom banner.
     *
     * Call this method after the GeoLeaf config has been loaded (`PwaLifecycle` does, from
     * the `shared` module).
     *
     * @param config - PWA section from the loaded `geoleaf.config.json`.
     */
    init(config: PWAConfig): void {
        if (config?.installPrompt?.enabled !== true) return;

        // App name shown in the banners — prefers the short name (home-screen label),
        // falls back to the full name, then to the library default.
        _appName = config.short_name ?? config.name ?? "GeoLeaf";
        if (isIOS()) {
            IosBanner.init(_appName);
        } else {
            InstallPrompt.init(_appName);
        }
    },

    /**
     * `true` when the app can still be installed on this device — for integrators who
     * want to render their own install button instead of (or alongside) the built-in
     * banner.
     *
     * Mirrors the platform split of {@link PWAManager.init}:
     * - **iOS Safari** — never fires `beforeinstallprompt`; answers from the UA +
     *   `navigator.standalone` check (installable = iOS and not already installed).
     * - **Android / Chrome / Edge** — answers `true` once the browser has handed us a
     *   deferred `beforeinstallprompt` event.
     *
     * ⚠️ On Android this reports **"a prompt is available"**, not "the browser could
     * install this app": the deferred event is only captured if {@link PWAManager.init}
     * has run, which is gated on `modules.pwa.installPrompt.enabled === true`. With the
     * prompt disabled, it answers `false` even on an installable Chrome. iOS is
     * unaffected — its check needs no listener.
     *
     * @returns `true` if an install path is available right now.
     */
    isInstallable(): boolean {
        return isIOSInstallable() || InstallPrompt.isInstallable();
    },

    /**
     * Offers the installation now: the browser's own prompt, or the steps to follow on iOS,
     * where a page cannot ask for it. A no-op when {@link PWAManager.isInstallable} is `false`.
     *
     * @example
     * ```js
     * if (GeoLeaf.PWA.isInstallable()) GeoLeaf.PWA.promptInstall();
     * ```
     */
    promptInstall(): void {
        if (isIOSInstallable()) IosBanner.show(_appName);
        else InstallPrompt.prompt();
    },

    /**
     * `true` when a newer version of the application is installed and this page has not
     * been reloaded onto it.
     *
     * A new service worker no longer takes a page that is in use: it waits, and
     * `geoleaf:sw:update-waiting` says so. This reads the same fact at any time — a
     * listener set after the boot may have missed the event. It also answers `true` when
     * the update was applied from another tab: the worker changed under this page, which
     * still runs the previous version's code.
     *
     * Always `false` at a first install, when `modules.pwa.enabled` is not `true`, and
     * before the service worker has been registered (it is registered at idle, up to three
     * seconds after the boot).
     *
     * @returns `true` if {@link PWAManager.applyUpdate} has something to apply.
     * @example
     * document.addEventListener("geoleaf:sw:update-waiting", showMyReloadButton);
     * if (GeoLeaf?.PWA?.isUpdateWaiting?.()) showMyReloadButton();
     */
    isUpdateWaiting(): boolean {
        return SWRegister.isUpdateWaiting();
    },

    /**
     * Applies the waiting update: the new service worker takes over, and **the page
     * reloads** once it does.
     *
     * Call it from a user gesture — unsaved input in the page is lost with the reload.
     * Captures already queued by the offline write cycle are not: they live in IndexedDB.
     * The reload is not instantaneous: the browser lets the new worker take over once the
     * previous one has finished the requests it is serving, and the page reloads then — once.
     *
     * ⚠️ Two delays are decided here. A call made within three seconds of the announcement —
     * the page still booting — is held back until then: passed on earlier, the browser may
     * leave the new worker waiting for minutes. And if the new worker takes the page more than
     * ten seconds after the gesture was passed on, the page does not reload under its user:
     * `geoleaf:sw:update-waiting` is emitted again, and the next call reloads at once.
     *
     * ⚠️ Without this call the new version stays installed and unused until every tab of
     * the application is closed. The offline plugin calls it from its « Reload » banner; an
     * application that does not embed that plugin has to offer the gesture itself.
     *
     * @returns `true` when an update is being applied — the page will reload, unless the new
     *   worker takes it too late and the update is offered again; `false` when nothing was
     *   waiting, and nothing happens.
     * @example
     * myReloadButton.addEventListener("click", () => GeoLeaf?.PWA?.applyUpdate?.());
     */
    applyUpdate(): boolean {
        return SWRegister.applyUpdate();
    },

    /**
     * Registry destroy / test seam: tears down both install sub-flows (the Android
     * install-prompt global listeners and the iOS banner timer/banner) so a re-init
     * starts clean (no listener / timer leak).
     */
    _reset(): void {
        InstallPrompt._reset();
        IosBanner._reset();
    },
};
