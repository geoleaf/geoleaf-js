/*!
 * GeoLeaf routing plugin — Rollup Config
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
        entryFileNames: "geoleaf-routing.plugin.js",
        chunkFileNames: "geoleaf-routing.[name]-[hash].js",
        format: "es",
        sourcemap: true,
    },
    // @geoleaf/core is external (provided by the host page) — the ROOT package only. The `$`
    // anchor is load-bearing: unanchored, the core subpath imported by `parse-point.ts` would stay
    // a bare specifier in the bundle, which a browser cannot resolve. Anchored, that pure,
    // import-free module is bundled, as in `editor` and `offline-ui`.
    external: [/^@geoleaf\/core$/],
    // `pkg` carries the bundle's licence banner (LIC-04). ⚠️ Without it, a
    // generated plugin would be born with a notice-less bundle — and
    // `packages/_*` is excluded from the `workspaces` globs, so `packages.cjs`
    // does not return this directory and NO gate sees it. The defect would
    // only show at the first `npm run create:plugin`, on the child package.
    plugins: pluginStack({
        resolve: { preferBuiltins: false },
        commonjs: true,
        version: pkg.version,
        css: true,
        minify: true,
        pkg,
    }),
};
