/*!
 * GeoLeaf COG Plugin — Rollup Config
 * © 2026 Mattieu Pottier — MIT License
 */
import { pluginStack, readPackageJson } from "@geoleaf/build-config/rollup.mjs";

const pkg = readPackageJson(import.meta.url);

/**
 * The library's own Zstandard decoder: 150 KB of WebAssembly, in two copies, that nothing reaches
 * once the plugin has put its decoders in place of the library's.
 *
 * @type {import("rollup").Plugin}
 */
const withoutLibraryZstd = {
    name: "without-library-zstd",
    resolveId: (id) => (/^zstddec(\/|$)/.test(id) ? "\0no-zstddec" : null),
    load: (id) => (id === "\0no-zstddec" ? "export class ZSTDDecoder {}" : null),
};

export default {
    input: "src/entry.ts",
    output: {
        file: "dist/geoleaf-cog.plugin.js",
        format: "es",
        sourcemap: true,
        // The sources already travel in `src/` (files[]): embedding them a
        // SECOND time in the sourcemap is pure duplication.
        sourcemapExcludeSources: true,
        inlineDynamicImports: true,
    },
    // @geoleaf/core is never bundled — loaded separately by the host page
    external: [/^@geoleaf\/core/],
    plugins: [
        withoutLibraryZstd,
        ...pluginStack({
            resolve: { browser: true, preferBuiltins: false },
            commonjs: true,
            json: true,
            version: pkg.version,
            pkg,
            minify: true,
        }),
    ],
};
