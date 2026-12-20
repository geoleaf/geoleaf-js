/*!
 * GeoLeaf elevation-profile plugin — Rollup Config
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { publicTypesOnly } from "@geoleaf/build-config/public-types.mjs";
import { pluginStack, readPackageJson } from "@geoleaf/build-config/rollup.mjs";

const pkg = readPackageJson(import.meta.url);

export default {
    input: "src/entry.ts",
    // 🛑 A FACADE ENTRY, OR THE PLUGIN LOADS TWICE. The entry exports no value, so Rollup's default
    // lets it hold the modules it shares with the lazy chunks, and a chunk then imports the entry by
    // its bare name while the page loaded it with a cache-busting query: two URLs, two instances,
    // two answers to one click. Under `strict` the entry only points at a hashed chunk, which both
    // sides import by one URL.
    preserveEntrySignatures: "strict",
    output: {
        // Code-splitting: every page loads the entry at boot, for the button of a card; the
        // computation and the panel are fetched at the first profile. The host references the
        // named entry only, so every `dist/*.js` is deployed together.
        dir: "dist",
        format: "es",
        sourcemap: true,
        // The sources already travel in `src/` (files[]).
        sourcemapExcludeSources: true,
        entryFileNames: "geoleaf-elevation-profile.plugin.js",
        chunkFileNames: "geoleaf-elevation-profile.[name]-[hash].js",
    },
    // @geoleaf/core is always external (provided by the host page).
    external: [/^@geoleaf\/core/],
    plugins: [
        ...pluginStack({
            resolve: { preferBuiltins: false },
            commonjs: true,
            version: pkg.version,
            css: true,
            typescript: { compilerOptions: { paths: {} } },
            // Bundled module by module: built, host-runtime is ONE module, and the bottom panel it
            // holds would land in the entry every page loads.
            fromSource: ["@geoleaf/host-runtime"],
            minify: true,
            // Carries the bundle's licence banner.
            pkg,
        }),
        // Last: only the declarations the entry's own declaration reaches ship. The others name the
        // private `@geoleaf/host-runtime`, which no integrator can resolve.
        publicTypesOnly("types/entry.d.ts"),
    ],
};
