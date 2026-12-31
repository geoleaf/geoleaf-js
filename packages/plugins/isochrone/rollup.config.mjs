/*!
 * GeoLeaf isochrone plugin — Rollup Config
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { pluginStack, readPackageJson } from "@geoleaf/build-config/rollup.mjs";

const pkg = readPackageJson(import.meta.url);

export default {
    input: "src/entry.ts",
    // 🛑 A FACADE ENTRY, OR THE PLUGIN LOADS TWICE. The adapters fetched on demand share modules
    // with the entry; without this, their chunk would import the entry by its bare name while the
    // page loaded it with a cache-busting query: two URLs, two instances, two registries.
    preserveEntrySignatures: "strict",
    output: {
        // One file per language next to the entry, of which the page downloads one: the host page
        // names the entry, the browser resolves the rest — every `dist/*.js` is deployed together.
        dir: "dist",
        entryFileNames: "geoleaf-isochrone.plugin.js",
        chunkFileNames: "geoleaf-isochrone.[name]-[hash].js",
        format: "es",
        sourcemap: true,
    },
    // @geoleaf/core is always external (provided by the host page).
    external: [/^@geoleaf\/core/],
    // `pkg` carries the bundle's licence banner (LIC-04). ⚠️ Without it, a
    // generated plugin would be born with a notice-less bundle — and
    // `packages/_*` is excluded from the `workspaces` globs, so `packages.cjs`
    // does not return this directory and NO gate sees it. The defect would only
    // show at the first `npm run create:plugin`, on the child package.
    plugins: pluginStack({
        resolve: { preferBuiltins: false },
        commonjs: true,
        version: pkg.version,
        css: true,
        minify: true,
        pkg,
    }),
};
