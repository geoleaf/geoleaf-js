/*!
 * @geoleaf-plugins/guided-tour — Entry point
 * Mounts GeoLeaf.GuidedTour on the global namespace and registers the plugin.
 * ESM only — no UMD, no CommonJS. Loaded AFTER @geoleaf/core, BEFORE GeoLeaf.boot().
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The light half: at the start it declares a function of the menu and reads whether the question was
 * answered. The tour and its texts are fetched when someone takes it.
 */
import {
    getGeoLeaf,
    onToolbarAction,
    registerLang,
    registerPluginModule,
} from "@geoleaf/host-runtime";
import { getPluginConfig } from "./config.js";
import { LANGS } from "./lang/index.js";
import { forgetMemory } from "./memory.js";
import { destroyTour, openSummary, watchStart } from "./on-demand.js";
import { buildPublicApi } from "./public-api.js";

// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

// 1 — The name of the function, before the interface draws it.
void registerLang("guided-tour", LANGS);

/** The API this plugin mounts as `GeoLeaf.GuidedTour`. */
export type GuidedTourApi = ReturnType<typeof buildPublicApi>;

// The core declares the namespaces the plugins mount and cannot type them: it never imports a
// plugin. The type comes from here, through the registry those declarations read — for
// whoever installs this package.
declare global {
    interface GeoLeafPluginApis {
        GuidedTour: GuidedTourApi;
    }
}

// 2 — Mount the GeoLeaf.GuidedTour namespace.
//
// ⚠️ The assignment must read `.<Namespace> = buildPublicApi()` LITERALLY, on ONE statement: two
// guards of the core read this file as text and match that shape.
const _host = getGeoLeaf();
if (_host) {
    _host.GuidedTour = buildPublicApi();
}

// 3 — Register in the plugin registry.
getGeoLeaf()?.plugins?.register?.("guided-tour", {
    version: _VERSION,
    requires: [],
    optional: [],
    label: "GeoLeaf Guided Tour",
    healthCheck: () => typeof getGeoLeaf()?.GuidedTour === "object",
});

// This plugin's part of "forget this device". The façade is read through a narrow shape: the host
// library types `Storage` loosely, and a core that predates the member registers nothing.
(
    getGeoLeaf()?.Storage as
        { registerForgetStep?: (id: string, step: (() => unknown) | null) => void } | undefined
)?.registerForgetStep?.("guided-tour", forgetMemory);

// 4 — The function of the menu that opens the list of chapters, and the teardown.
registerPluginModule({
    id: "guided-tour",
    destroy: destroyTour,
    ui: {
        isAvailable: () => getPluginConfig().enabled,
        functions: [
            {
                id: "guided-tour.summary",
                labelKey: "guided-tour.menu.open",
                icon: "help",
                kind: "action",
                zone: "settings",
                action: "guided-tour",
                profileKey: "modules.guided-tour.enabled",
            },
        ],
    },
});
onToolbarAction("guided-tour", () => void openSummary());

// 5 — The question of the first visit, once the application is ready.
if (typeof document !== "undefined") watchStart();

export type { ChapterSummary } from "./public-api.js";
