/*!
 * GeoLeaf geocoding plugin — Rollup Config
 * © 2026 Mattieu Pottier — MIT License
 */
import { pluginStack, readPackageJson } from "@geoleaf/build-config/rollup.mjs";

const pkg = readPackageJson(import.meta.url);

export default {
    input: "src/entry.ts",
    output: {
        // One file per language next to the entry, of which the page downloads one: the host page
        // names the entry, the browser resolves the rest — every `dist/*.js` is deployed together.
        dir: "dist",
        entryFileNames: "geoleaf-geocoding.plugin.js",
        chunkFileNames: "geoleaf-geocoding.[name]-[hash].js",
        format: "es",
        sourcemap: true,
        // The sources already travel in `src/` (files[]): embedding them a
        // SECOND time in the sourcemap is pure duplication.
        sourcemapExcludeSources: true,
    },
    // @geoleaf/core is always external (provided by the host page).
    external: [/^@geoleaf\/core/],
    plugins: pluginStack({
        resolve: { preferBuiltins: false },
        commonjs: true,
        version: pkg.version,
        pkg,
        css: true,
        minify: true,
    }),
};
