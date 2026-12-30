/*!
 * GeoLeaf Studio Plugin — Rollup Config
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { publicTypesOnly } from "@geoleaf/build-config/public-types.mjs";
import { langChunk, pluginStack, readPackageJson } from "@geoleaf/build-config/rollup.mjs";

import { profileValidators } from "@geoleaf/profile-kit/tools/validators";

const pkg = readPackageJson(import.meta.url);

export default {
    input: "src/entry.ts",
    // 🛑 A FACADE ENTRY, AND IT IS WHAT KEEPS ONE STUDIO PER PAGE. The entry exports no value, so
    // Rollup's default (`exports-only`) lets it hold the modules it shares with the lazy app chunk,
    // and the chunk then imports the entry file by its own name — while the host imports the same
    // file with a cache-busting query. Two URLs, two module instances: the second remounts
    // `GeoLeaf.Studio` on state that never saw the window open, and `close()` does nothing. Under
    // `strict` the entry file is a facade over a hashed chunk that both sides import by one URL.
    preserveEntrySignatures: "strict",
    output: {
        // 🛑 Code-splitting is the plugin's weight contract: the entry holds the button
        // and the namespace, the application (window, domain, storage, stylesheet, full
        // dictionaries) is a separate chunk that `studio-api.ts` fetches by `import()` on the
        // first opening. The host page references the named entry only; the browser resolves
        // the chunks relatively, so every `dist/*.js` is deployed together.
        dir: "dist",
        format: "es",
        sourcemap: true,
        // The sources already travel in `src/` (files[]): embedding them a SECOND time in the
        // map is a pure duplicate.
        sourcemapExcludeSources: true,
        entryFileNames: "geoleaf-studio.plugin.js",
        chunkFileNames: "geoleaf-studio.[name]-[hash].js",
        // The studio's words and the form library's: one file per language.
        manualChunks: langChunk,
    },
    // The `$` anchor keeps only the root package external (the host loads it); a subpath would
    // be written as a bare specifier no browser resolves.
    external: [/^@geoleaf\/core$/, "maplibre-gl"],
    // First: the profile schemas, compiled into `virtual:profile-kit-validators` — a lazy chunk
    // the validation of `@geoleaf/profile-kit` loads (its `tools/validators.mjs`).
    plugins: [
        profileValidators(),
        ...pluginStack({
            resolve: { preferBuiltins: false },
            commonjs: true,
            // The settings descriptor is JSON, generated from the inventory and the schemas; the
            // application fetches it by `import()` when the first form opens.
            json: true,
            version: pkg.version,
            pkg,
            css: true,
            typescript: { compilerOptions: { paths: {} } },
            // Bundled from its sources, module by module: built, host-runtime is ONE module, shared by
            // the entry and the application, so the whole of it — modal, focus trap, announcer,
            // confirmation dialog — landed in the entry every page loads. From source, the entry
            // keeps the three helpers it calls and the rest goes with the application chunk.
            fromSource: [
                "@geoleaf/host-runtime",
                "@geoleaf/field-renderer",
                "@geoleaf/profile-bundle",
                "@geoleaf/profile-kit",
            ],
            minify: true,
        }),
        // Last: of the declarations, only those the entry's own declaration reaches ship. The others are
        // the application's internals — unreachable through `exports`, and they name the private
        // `@geoleaf/profile-kit`, which no integrator could resolve.
        publicTypesOnly("types/entry.d.ts"),
    ],
};
