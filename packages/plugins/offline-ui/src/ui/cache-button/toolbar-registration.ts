/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @fileoverview Cache toolbar registration
 * @description Declares the offline panel as a function of the menu, and opens it on its action.
 *
 * Extracted from entry.ts so the registration + event wiring can be unit-tested
 * in isolation (no heavy module graph).
 * @version 1.0.0
 */

import { onToolbarAction, registerPluginModule } from "@geoleaf/host-runtime";
import { removeSwUpdateBanner } from "../../core/sw-update-banner.js";
import { CachePane } from "./cache-pane.js";

/** Takes the offline panel down with the application it belonged to. The next opening builds it. */
function destroyCachePanel(): void {
    CachePane.destroy();
    // The « new version » banner is on `document.body`, outside everything the core removes:
    // it would stay over the page of a host that unmounted the application. The next boot
    // shows it again if the update still waits.
    removeSwUpdateBanner();
}

/**
 * Toolbar action id shared between the slot definition and the listener.
 *
 * ⚠️ Plugin rename — this is the id that goes into the DOM
 * (`data-gl-toolbar-action`) and that two E2E specs target. It follows the
 * plugin rename, unlike the i18n key prefix (`storage.*`), which stays: that one
 * is a PROFILE OVERRIDE surface (`_overrides[key]` in `utils/i18n/i18n.ts`),
 * hence a public contract wider than the plugin's identity. The two namespaces
 * are independent — `registerDict` only files into a bucket, resolution goes
 * through the flat key.
 */
const CACHE_TOOLBAR_ACTION = "offline-ui";

/**
 * Registers the plugin's lifecycle module — its teardown, and its menu entry when it loads
 * before the boot — and opens the panel on its action.
 * Offered only when the profile sets `modules.offline-ui.showButton`.
 */
export function registerCacheToolbar(): void {
    CachePane.register();
    registerPluginModule({
        id: "offline-ui",
        destroy: destroyCachePanel,
        // Not offered when the bundle does not embark the offline engine, or the profile
        // switches it (or `pwa`, its dependency) off: every gesture of the panel drives it,
        // and the download button could only wait forever.
        ui: {
            requiresCapability: "offline",
            functions: [
                {
                    id: "offline-ui.cache",
                    labelKey: "storage.toolbar.button",
                    icon: "offline",
                    kind: "panel",
                    zone: "share",
                    order: 60,
                    action: CACHE_TOOLBAR_ACTION,
                    profileKey: "modules.offline-ui.showButton",
                    legacyProfileKey: "ui.showCacheButton",
                    // Opt-in: absent unless the profile turns it on.
                    defaultVisible: false,
                },
            ],
        },
    });

    onToolbarAction(CACHE_TOOLBAR_ACTION, () => CachePane.openModal());
}
