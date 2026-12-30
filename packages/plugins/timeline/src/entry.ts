/*!
 * @geoleaf-plugins/timeline — Entry point
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Mounts `GeoLeaf.Timeline` on the global namespace and registers the plugin. ESM only. Loaded after
 * `@geoleaf/core`, before `GeoLeaf.boot()`: a layer out of its date is then never drawn.
 */
import "./css/geoleaf-timeline.css";
import { getGeoLeaf, registerLang, registerPluginModule } from "@geoleaf/host-runtime";
import { LANGS } from "./lang/dictionaries.js";
import { hasDatedLayer } from "./host.js";
import { buildPublicApi } from "./public-api.js";
import { startTimeline, stopTimeline } from "./timeline-api.js";

// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

// 1 — The words first, before anything draws them.
void registerLang("timeline", LANGS);

/** The API this plugin mounts as `GeoLeaf.Timeline`. */
export type TimelineApi = ReturnType<typeof buildPublicApi>;

// The core declares the namespaces the plugins mount and cannot type them: it never imports a
// plugin. The type comes from here, through the registry those declarations read — for
// whoever installs this package.
declare global {
    interface GeoLeafPluginApis {
        Timeline: TimelineApi;
    }
}

// 2 — Mount the namespace.
//
// ⚠️ The assignment must read `.<Namespace> = buildPublicApi()` LITERALLY, on ONE statement.
// Two guards of the core read this file as TEXT and match that shape —
// `plugin-namespace-declared.guard.test.ts` and `doc-plugin-manifest.guard.test.ts`.
const _host = getGeoLeaf();
if (_host) {
    _host.Timeline = buildPublicApi();
}

// 3 — Register in the plugin registry.
getGeoLeaf()?.plugins?.register?.("timeline", {
    version: _VERSION,
    requires: [],
    optional: [],
    label: "GeoLeaf Timeline",
    healthCheck: () => typeof getGeoLeaf()?.Timeline === "object",
});

// 4 — Follow the map, until the application goes.
//
// `opens`, not `action`: the bar stands on the map by itself, no toolbar event shows it.
registerPluginModule({
    id: "timeline",
    destroy: stopTimeline,
    ui: {
        // Nothing dated in the profile: no bar, and so no function.
        isAvailable: hasDatedLayer,
        functions: [
            {
                id: "timeline.bar",
                labelKey: "timeline.bar",
                icon: "timeline",
                kind: "bottom",
                zone: "bottom",
                order: 10,
                opens: "timeline",
                profileKey: "modules.timeline.enabled",
            },
        ],
    },
});
if (typeof document !== "undefined") startTimeline();

export type { TimelineSnapshot } from "./timeline-api.js";
