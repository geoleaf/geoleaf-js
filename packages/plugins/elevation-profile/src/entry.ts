/*!
 * @geoleaf-plugins/elevation-profile — Entry point
 * Mounts GeoLeaf.ElevationProfile on the global namespace and registers the plugin.
 * ESM only — no UMD, no CommonJS. Loaded AFTER @geoleaf/core, BEFORE GeoLeaf.boot().
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { buildPublicApi } from "./public-api.js";
import {
    getGeoLeaf,
    registerLang,
    registerPane,
    registerPluginModule,
} from "@geoleaf/host-runtime";
import { LANGS } from "./lang/dictionaries.js";
import { SHARED_WORDS } from "./lang/shared-words.js";
import { forgetAllKept } from "./kept-elevations.js";
import { followOfflineCache, stopFollowing } from "./on-demand.js";
import { layersWithButton } from "./open-action.js";
import { destroyPanel, leavePanel, showPanel, wireOpenButton } from "./open-button.js";

// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

// 1 — The button's labels, before anything draws a card.
void registerLang("elevation-profile", LANGS, SHARED_WORDS);

/** The API this plugin mounts as `GeoLeaf.ElevationProfile`. */
export type ElevationProfileApi = ReturnType<typeof buildPublicApi>;

// The core declares the namespaces the plugins mount and cannot type them: it never imports a
// plugin. The type comes from here, through the registry those declarations read — for
// whoever installs this package.
declare global {
    interface GeoLeafPluginApis {
        ElevationProfile: ElevationProfileApi;
    }
}

// 2 — Mount the GeoLeaf.ElevationProfile namespace.
//
// ⚠️ The assignment must read `.<Namespace> = buildPublicApi()` LITERALLY, on ONE statement.
// Two guards of the core read this file as TEXT and match that shape —
// `plugin-namespace-declared.guard.test.ts` and `doc-plugin-manifest.guard.test.ts`. Keeping the
// façade in a local and assigning the local is matched by NEITHER: the plugin then reads as one
// that mounts nothing.
const _host = getGeoLeaf();
if (_host) {
    _host.ElevationProfile = buildPublicApi();
}

// 3 — Register in the plugin registry.
getGeoLeaf()?.plugins?.register?.("elevation-profile", {
    version: _VERSION,
    requires: [],
    optional: [],
    label: "GeoLeaf Elevation Profile",
    healthCheck: () => typeof getGeoLeaf()?.ElevationProfile === "object",
});

// This plugin's part of "forget this device": the host's `GeoLeaf.Storage.forgetDevice()` runs
// it. The façade is read through a narrow shape — the host library types `Storage` loosely — and
// a core that predates the member simply registers nothing.
(
    getGeoLeaf()?.Storage as
        { registerForgetStep?: (id: string, step: (() => unknown) | null) => void } | undefined
)?.registerForgetStep?.("elevation-profile", forgetAllKept);

// 4 — The button a profile declares on a card (`actionId: "elevation-profile.open"`), and the
// teardown of the panel it opens. Then the offline preparations, whose circuits keep their profile.
registerPluginModule({
    id: "elevation-profile",
    destroy: () => {
        destroyPanel();
        stopFollowing();
    },
    ui: {
        // The panel opens from the card of a line: no card with the button, no function.
        isAvailable: () => layersWithButton().length > 0,
        functions: [
            {
                id: "elevation-profile.panel",
                labelKey: "elevation-profile.menu.panel",
                icon: "elevation",
                kind: "bottom",
                zone: "bottom",
                order: 30,
                opens: "elevation-profile",
                profileKey: "modules.elevation-profile.enabled",
            },
        ],
    },
});
// The panel itself: from the menu, it says where a profile comes from.
registerPane({
    id: "elevation-profile",
    labelKey: "elevation-profile.menu.panel",
    selector: ".gl-elevation-profile",
    isAvailable: () => layersWithButton().length > 0,
    onOpen: () => void showPanel(),
    onClose: leavePanel,
});
if (typeof document !== "undefined") {
    wireOpenButton();
    followOfflineCache();
}

export type { ElevationProfile, ProfileFailure, ProfileOutcome } from "./line-profile.js";
export type { ElevationFailure, Position, Vertex } from "./elevation-outcome.js";
export type { DemDeclaration } from "./config.js";
