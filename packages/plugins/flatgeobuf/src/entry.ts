/*!
 * GeoLeaf FlatGeobuf Plugin — Entry Point
 * Mounts GeoLeaf.FlatGeobuf on the global GeoLeaf namespace and registers the plugin.
 * ESM only — no UMD, no CommonJS.
 *
 * Boot order: this script must be loaded AFTER @geoleaf/core and BEFORE GeoLeaf.boot().
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { load, loadBbox, loadAsLayer, loadBboxAsLayer } from "./public-api.js";
import { loadLayerFromConfig, readLayerFromConfig } from "./config-loader.js";
import type { FgbLayerJsonConfig } from "./config-loader.js";
import type { GeoLeafHost } from "@geoleaf/host-runtime";

// Re-export types for plugin consumers
export type {
    FgbBbox,
    FgbLoadOptions,
    FgbBboxOptions,
    FgbLayerOptions,
    FgbLoadResult,
} from "./types.js";
export type { FgbLayerJsonConfig } from "./config-loader.js";
export { FgbRefusedError, type FgbRefusalCode } from "./fgb-guards.js";

// ─── GeoLeaf global type augmentation ─────────────────────────────────────────

const _g = globalThis as {
    GeoLeaf?: GeoLeafHost;
};

// ─── Build public API object ──────────────────────────────────────────────────

function buildPublicApi() {
    return {
        load,
        loadBbox,
        loadAsLayer,
        loadBboxAsLayer,
        loadLayerFromConfig,
    };
}

// ─── Mount GeoLeaf.FlatGeobuf ─────────────────────────────────────────────────

/** The API this plugin mounts as `GeoLeaf.FlatGeobuf`. */
export type FlatGeobufApi = ReturnType<typeof buildPublicApi>;

// The core declares `GeoLeaf.FlatGeobuf` and cannot type it: it never imports a plugin. The type
// comes from here, through the registry the core reads — for whoever installs this package.
declare global {
    interface GeoLeafPluginApis {
        FlatGeobuf: FlatGeobufApi;
    }
}

if (_g.GeoLeaf) {
    _g.GeoLeaf.FlatGeobuf = buildPublicApi();
}

// ─── Register plugin ──────────────────────────────────────────────────────────

if (_g.GeoLeaf?.plugins?.register) {
    _g.GeoLeaf.plugins.register("flatgeobuf", {
        version: "__GEOLEAF_VERSION__",
        requires: [],
        optional: [],
        label: "FlatGeobuf (spatial binary vector)",
        healthCheck: () => typeof _g.GeoLeaf?.FlatGeobuf === "object",
    });
}

// ─── Register declarative layer loader ────────────────────────────────────────
// Serves the `"plugin": "flatgeobuf"` layers a profile declares (no imperative code), via
// GeoLeaf.plugins.getLayerLoader: the file is read and its features handed to the core, which
// loads them as a layer of its own.
if (_g.GeoLeaf?.plugins?.registerLayerLoader) {
    _g.GeoLeaf.plugins.registerLayerLoader("flatgeobuf", (def) =>
        readLayerFromConfig(def as unknown as FgbLayerJsonConfig)
    );
}
