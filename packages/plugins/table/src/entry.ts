/*!
 * @geoleaf-plugins/table — Entry point
 * Mounts GeoLeaf.Table on the global namespace and registers the plugin.
 * ESM only — no UMD, no CommonJS. Loaded AFTER @geoleaf/core, BEFORE GeoLeaf.boot().
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import "./css/geoleaf-table.css";

import { buildPublicApi } from "./public-api.js";
import { TableLifecycle } from "./lifecycle.js";
import { Table } from "./table-api.js";

// Same for namespace access: `getGeoLeaf()` replaces the
// `interface GeoLeafHost` + `globalThis as unknown as …` pair the 13 plugins
// each re-declared their own way.
import {
    coreConfigGet,
    getGeoLeaf,
    onToolbarAction,
    registerPluginModule,
    registerLang,
} from "@geoleaf/host-runtime";
import { LANGS } from "./lang/index.js";
import { SHARED_WORDS } from "./lang/shared-words.js";
// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

// 1 — Register i18n dictionaries FIRST so labels resolve during boot.
// No "al" entry is needed: the core aliases al → de, and `_rebuildPluginFlat`
// resolves the active code to "de" for both.
void registerLang("table", LANGS, SHARED_WORDS);

/** The API this plugin mounts as `GeoLeaf.Table`. */
export type TableApi = ReturnType<typeof buildPublicApi>;

// The core declares `GeoLeaf.Table` and cannot type it: it never imports a plugin. The type
// comes from here, through the registry the core reads — for whoever installs this package.
declare global {
    interface GeoLeafPluginApis {
        Table: TableApi;
    }
}

// 2 — Mount the GeoLeaf.Table namespace.
const _host = getGeoLeaf();
if (_host) {
    _host.Table = buildPublicApi();
}

// 3 — Self-initialise on geoleaf:map:ready (builds the panel once the map exists).
TableLifecycle.init();

// 4 — Register in the plugin registry.
getGeoLeaf()?.plugins?.register?.("table", {
    version: _VERSION,
    requires: [],
    optional: [],
    label: "Table (vue tabulaire des couches)",
    healthCheck: () => typeof getGeoLeaf()?.Table === "object",
});

// 5 — Register the module: the teardown, and the function the menu offers.
//
// The TEARDOWN is registered on both loading paths: `GeoLeaf.mount()` unmounts the application
// by destroying the core's module registry, and this module is how that reaches the panel — a
// child of `<body>`, which nothing else removes.
//
// The FUNCTION is declared only on the EAGER path — before `boot()`, where this call is the ONLY
// declaration (an integrator has no `init.js`). After `init()` it
// belongs to the lazy declaration that loaded this bundle. `registerPluginModule` tells the two
// paths apart (`@geoleaf/host-runtime`, `lifecycle-seam.ts`).
registerPluginModule({
    id: "table",
    destroy: () => TableLifecycle.destroy(),
    ui: {
        // `modules.table.enabled: false` withholds the function — read at render, the profile
        // being merged after this bundle loads (`APP_SHELL.md`, `enabled` per plugin).
        isAvailable: () => coreConfigGet<boolean>("modules.table.enabled", true) !== false,
        functions: [
            {
                id: "table.panel",
                labelKey: "table.toolbar.button",
                icon: "table",
                kind: "bottom",
                zone: "bottom",
                order: 20,
                action: "table",
                profileKey: "modules.table.showButton",
            },
        ],
    },
});

// 6 — Answer the menu: the panel is built on the first press, then shown. The interface closes it.
onToolbarAction("table", () => {
    if (TableLifecycle.ensureInitialized()) Table.show();
});
