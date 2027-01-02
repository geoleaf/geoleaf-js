/*!
 * GeoLeaf Connector — Entry Point
 * Boot, GeoLeaf.Connector global API, plugin registration.
 * ESM named export createConnector() for advanced integrators.
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

import { openAccount, withdrawAccount } from "./account-pane.js";
import { isAccountOffered, isConfigured, offerAccountAgain } from "./connector-api.js";
import { registerForgetSessions } from "./forget-sessions.js";
import { buildPublicApi } from "./public-api.js";
import { registerPluginModule, registerLang } from "@geoleaf/host-runtime";
import type { GeoLeafHost } from "@geoleaf/host-runtime";
import { LANGS } from "./lang/index.js";
import { SHARED_WORDS } from "./lang/shared-words.js";

// Public API review — `createConnector` and `ConnectorInstance` are
// re-exported from their new module. They are documented for the advanced
// integrator (README) and published through `types: dist/types/entry.d.ts`:
// dropping them would be a public-API purge.
export { createConnector } from "./connector-api.js";
export type { ConnectorInstance } from "./connector-api.js";

// ─── GeoLeaf global API surface ──────────────────────────────────────────────

const _g = globalThis as {
    GeoLeaf?: GeoLeafHost;
};

// Register i18n dictionaries so the login modal's labels resolve during boot.
// Keys are FLAT and dotted ("connector.modal.title") — `getLabel` indexes the
// merged table directly and never splits on "."; a nested dictionary would resolve
// to nothing. The French entries mirror the modal's former hardcoded strings, so a
// host that never merges these dictionaries renders identically (see utils/i18n.ts).
void registerLang("connector", LANGS, SHARED_WORDS);

/** The API this plugin mounts as `GeoLeaf.Connector`. */
export type ConnectorApi = ReturnType<typeof buildPublicApi>;

// The core declares `GeoLeaf.Connector` and cannot type it: it never imports a plugin. The type
// comes from here, through the registry the core reads — for whoever installs this package.
declare global {
    interface GeoLeafPluginApis {
        Connector: ConnectorApi;
    }
}

if (_g.GeoLeaf) {
    _g.GeoLeaf.Connector = buildPublicApi();
}

// At evaluation, not in `configure()`: a device is often forgotten by a page that never
// configured the connector, and the previous page's tokens are in the database all the same.
registerForgetSessions();

// ─── The account, for each application of the page ──────────────────────────
//
// `GeoLeaf.mount()` takes the interface down with the application and builds it again at the next
// boot: the panel goes with it, and is declared again then. These listeners stay for the life of
// the page.
//
// ⚠️ WHAT THE TEARDOWN DOES NOT TOUCH, deliberately: `window.fetch`, the worker headers hook,
// the stored session. `configure()` is the HOST's call, made once for the page — it is not
// part of the application the boot starts. Giving `fetch` back at `unmount()` would leave the
// next application without its token until the host configured again.
if (typeof document !== "undefined") {
    document.addEventListener("geoleaf:profile:loaded", offerAccountAgain);
    document.addEventListener("geoleaf:map:ready", offerAccountAgain);
}

// The teardown, on both loading paths, and the menu function.
registerPluginModule({
    id: "connector",
    destroy: withdrawAccount,
    ui: {
        isAvailable: isAccountOffered,
        functions: [
            {
                id: "connector.account",
                labelKey: "connector.modal.title",
                icon: "user",
                kind: "field",
                zone: "settings",
                order: 50,
                control: {
                    type: "button",
                    isAvailable: isAccountOffered,
                    run: () => void openAccount(),
                },
            },
        ],
    },
});

if (_g.GeoLeaf?.plugins?.register) {
    _g.GeoLeaf.plugins.register("connector", {
        version: "__GEOLEAF_VERSION__",
        requires: [], // only @geoleaf/core
        optional: ["offline-ui", "editor"],
        label: "Connector (Auth + Fetch intercept)",
        healthCheck: isConfigured,
    });
}
