/*!
 * GeoLeaf WebSocket Plugin — Rollup Config
 * © 2026 Mattieu Pottier — MIT License
 */
import { pluginStack, readPackageJson } from "@geoleaf/build-config/rollup.mjs";

const pkg = readPackageJson(import.meta.url);

export default {
    input: "src/entry.ts",
    // A facade entry: without it a transport fetched on demand would import the entry by its bare
    // name while the page loaded it with a query, and the plugin would exist twice.
    preserveEntrySignatures: "strict",
    output: {
        dir: "dist",
        entryFileNames: "geoleaf-websocket.plugin.js",
        // One file per protocol library, fetched by the page that names it and by no other.
        chunkFileNames: "geoleaf-websocket.[name]-[hash].js",
        format: "es",
        sourcemap: true,
        // The sources already travel in `src/` (files[]): embedding them a
        // SECOND time in the sourcemap is pure duplication.
        sourcemapExcludeSources: true,
    },
    // @geoleaf/core is never bundled — loaded separately by the host page
    external: [/^@geoleaf\/core/],
    plugins: pluginStack({
        resolve: { browser: true, preferBuiltins: false },
        commonjs: true,
        version: pkg.version,
        minify: true,
        pkg,
    }),
};
