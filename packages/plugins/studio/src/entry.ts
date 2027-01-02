/*!
 * @geoleaf-plugins/studio — Entry point
 * Mounts GeoLeaf.Studio on the global namespace and registers the plugin.
 * ESM only — no UMD, no CommonJS. Loaded AFTER @geoleaf/core, BEFORE GeoLeaf.boot().
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/*
 * 🛑 A LIGHT ENTRY, BY CONTRACT. This file holds the button, the namespace and the
 * label of the button — nothing else. The studio itself (panel, domain, storage, stylesheet,
 * full dictionaries) is a separate chunk that `studio-api.ts` fetches by `import()` on the
 * first opening. Importing anything of `./app/` here, even for a type with a value side, would
 * pull the whole studio into every page that shows the button.
 */

import { getPluginConfig } from "./config.js";
import { buildPublicApi } from "./public-api.js";
import { endStudio, forgetStudio, openStudio } from "./studio-api.js";
import { getGeoLeaf, onToolbarAction, registerPluginModule } from "@geoleaf/host-runtime";

// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

// 1 — The button's label only: a name, the same in every language. The application declares its
// language files when it opens.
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

// This plugin's part of "forget this device": the host's `GeoLeaf.Storage.forgetDevice()` runs it.
// Registered here, not in the studio's own chunk: a draft left by an earlier visit has to go even
// when the studio was never opened on this page. A core that predates the member registers nothing.
const _storage = getGeoLeaf()?.Storage;
const _registerForgetStep = _storage?.["registerForgetStep"];
if (typeof _registerForgetStep === "function") {
    Reflect.apply(_registerForgetStep, _storage, ["studio", forgetStudio]);
}

// 4 — Register the module: the teardown, and the menu entry.
//
// The TEARDOWN is registered on both loading paths: `GeoLeaf.mount()` unmounts the application by
// destroying the core's module registry, and the studio goes with it — the draft is
// saved on the way out and offered back at the next opening.
//
// The FUNCTION only counts on the EAGER path (this bundle loaded before `GeoLeaf.boot()`), and
// `registerPluginModule` tells the two apart; on the LAZY path the host declares the button with
// `registerLazyForAction()`. `profileKey` sits under `modules.studio.*`, the branch `config.ts`
// reads.
registerPluginModule({
    id: "studio",
    destroy: () => void endStudio(),
    ui: {
        // `modules.studio.enabled: false` withholds the function — read at render, the profile being
        // merged after this bundle loads.
        isAvailable: () => getPluginConfig().enabled,
        functions: [
            {
                id: "studio.panel",
                labelKey: "studio.toolbar.button",
                icon: "studio",
                kind: "panel",
                zone: "share",
                order: 70,
                action: "studio",
                profileKey: "modules.studio.showButton",
            },
        ],
    },
});

// 5 — The action: its button opens the studio. Wired at load, not on a boot signal: a plugin
// loaded on demand would subscribe after the signal had fired.
onToolbarAction("studio", () => void openStudio());
