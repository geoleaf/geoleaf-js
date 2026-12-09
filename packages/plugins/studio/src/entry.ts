/*!
 * @geoleaf-plugins/studio — Entry point
 * Mounts GeoLeaf.Studio on the global namespace and registers the plugin.
 * ESM only — no UMD, no CommonJS. Loaded AFTER @geoleaf/core, BEFORE GeoLeaf.boot().
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/*
 * 🛑 A LIGHT ENTRY, BY CONTRACT. This file holds the toolbar button, the namespace and the
 * label of the button — nothing else. The studio itself (window, domain, storage, stylesheet,
 * full dictionaries) is a separate chunk that `studio-api.ts` fetches by `import()` on the
 * first opening. Importing anything of `./app/` here, even for a type with a value side, would
 * pull the whole studio into every page that shows the button.
 */

import { getPluginConfig } from "./config.js";
import { buildPublicApi } from "./public-api.js";
import { closeStudio, openStudio } from "./studio-api.js";
import type { GeoLeafRawEventMap } from "@geoleaf/core";
import { getGeoLeaf, registerPluginModule } from "@geoleaf/host-runtime";

// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

// 1 — The button's label only. The application registers the full dictionaries of the same
// namespace when it loads; `registerDict` REPLACES a namespace, so that later call carries
// this key too.
getGeoLeaf()?.I18n?.registerDict?.("studio", {
    fr: { "studio.toolbar.button": "Studio" },
    en: { "studio.toolbar.button": "Studio" },
});

/** The API this plugin mounts as `GeoLeaf.Studio`. */
export type StudioApi = ReturnType<typeof buildPublicApi>;

// The core declares the namespaces the plugins mount and cannot type them: it never imports a
// plugin. The type comes from here, through the registry those declarations read — for
// whoever installs this package. ⚠️ The core must declare the namespace for this to show:
// `Studio?: GeoLeafPluginApi<"Studio">` in its `global.d.ts`.
declare global {
    interface GeoLeafPluginApis {
        Studio: StudioApi;
    }
}

// 2 — Mount the GeoLeaf.Studio namespace.
//
// ⚠️ The assignment must read `.Studio = buildPublicApi()` LITERALLY, on ONE statement: two
// guards of the core read this file as TEXT and match that shape.
const _host = getGeoLeaf();
if (_host) {
    _host.Studio = buildPublicApi();
}

// 3 — Register in the plugin registry.
getGeoLeaf()?.plugins?.register?.("studio", {
    version: _VERSION,
    requires: [],
    // Converts GPX, KML, KMZ, CSV, TSV and TopoJSON on import, loaded on demand; without it the
    // studio imports GeoJSON and FlatGeobuf only, and says which plugin converts the rest.
    optional: ["file-import"],
    label: "GeoLeaf Studio",
    healthCheck: () => typeof getGeoLeaf()?.Studio === "object",
});

// Toolbar icon (22 px, stroke currentColor): a page with a pencil — making a profile.
const _ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"' +
    ' stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2' +
    ' 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M18.4 2.6a2 2 0 0 1 2.8 2.8L13 13.6l-3.6.8.8-3.6z"/></svg>';

// 4 — Register the module: the teardown, and the toolbar slot.
//
// The TEARDOWN is registered on both loading paths: `GeoLeaf.mount()` unmounts the application by
// destroying the core's module registry, and the studio's window goes with it — the draft is
// saved on the way out and offered back at the next opening.
//
// The SLOT only counts on the EAGER path (this bundle loaded before `GeoLeaf.boot()`), and
// `registerPluginModule` tells the two apart; on the LAZY path the host declares the button with
// `registerLazyForAction()`. `profileKey` sits under `modules.studio.*`, the branch `config.ts`
// reads. ⚠️ ONE slot, the left-hand pill's: a `desktopTabButton` would send the button to the
// right-hand band above 1440 px, away from the map's own tools.
registerPluginModule({
    id: "studio",
    destroy: () => void closeStudio(),
    ui: {
        // `modules.studio.enabled: false` withholds the slot — read at render, the profile being
        // merged after this bundle loads.
        isAvailable: () => getPluginConfig().enabled,
        mobileIcon: {
            icon: _ICON,
            labelKey: "studio.toolbar.button",
            profileKey: "modules.studio.showButton",
            requiresPlugin: "studio",
            action: "studio",
        },
    },
});

// 5 — Toolbar action: the button opens the studio. Wired at load, not on a boot signal: a plugin
// loaded on demand would subscribe after the signal had fired.
if (typeof document !== "undefined") {
    document.addEventListener("geoleaf:toolbar:action", (e: Event) => {
        const ce = e as CustomEvent<GeoLeafRawEventMap["geoleaf:toolbar:action"]>;
        if (ce.detail?.action === "studio") {
            void openStudio();
        }
    });
}
