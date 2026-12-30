/*!
 * GeoLeaf Measure Plugin — Rollup Config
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
        entryFileNames: "geoleaf-measure.plugin.js",
        chunkFileNames: "geoleaf-measure.[name]-[hash].js",
        format: "es",
        sourcemap: true,
        // The sources already travel in `src/` (files[]): embedding them a
        // SECOND time in the sourcemap is pure duplication.
        sourcemapExcludeSources: true,
    },
    // Core and maplibre-gl loaded separately by the host page. Turf bundled inline.
    external: [/^@geoleaf\/core/, "maplibre-gl"],
    plugins: pluginStack({
        resolve: { preferBuiltins: false },
        commonjs: true,
        version: pkg.version,
        pkg,
        css: true,
        typescript: { compilerOptions: { paths: {} } },
        minify: true,
    }),
};
