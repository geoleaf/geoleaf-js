/*!
 * GeoLeaf Realtime Layer Plugin — Rollup Config
 * © 2026 Mattieu Pottier — MIT License
 */
import { pluginStack, readPackageJson } from "@geoleaf/build-config/rollup.mjs";

const pkg = readPackageJson(import.meta.url);

export default {
    input: "src/entry.ts",
    output: {
        // Code-splitting: the GTFS-RT decoder is dynamically imported on first
        // use, so it — and its `gtfs-realtime-bindings`/`protobufjs`/`long` graph
        // (whose module-init probes WebAssembly → a benign CSP `wasm-eval`
        // violation) — lands in a separate lazy chunk and stays off the boot
        // path. The host page only references the named entry; the browser
        // resolves the chunk relatively, so all dist/*.js must be deployed
        // together (see scripts/build-deploy.cjs).
        dir: "dist",
        format: "es",
        sourcemap: true,
        // The sources already travel in `src/` (files[]): embedding them a
        // SECOND time in the sourcemap is pure duplication.
        sourcemapExcludeSources: true,
        entryFileNames: "geoleaf-realtime-layer.plugin.js",
        chunkFileNames: "geoleaf-realtime-layer.[name]-[hash].js",
        // Consolidate the GTFS-RT decoder + its protobuf graph into one chunk.
        /** @param {string} id */
        manualChunks(id) {
            if (
                id.includes("gtfs-realtime-bindings") ||
                id.includes("protobufjs") ||
                id.includes("/long/") ||
                id.includes("gtfs-rt-decoder")
            ) {
                return "gtfs-rt";
            }
            // The shared runtime gets a hashed chunk of its own. Left in the entry, a lazy
            // chunk that uses it (the stale-feature sentence) imports the entry by its STABLE
            // name, while the host page imports it with a version token: two URLs, two module
            // instances, and a file the server pins for a year without a token to bust it.
            // 🛑 The live-region announcer first, in a chunk of its own: one lazy chunk uses
            // it (the stale-feature sentence). A module given to a manual chunk takes its
            // dependencies along, and the library's entry re-exports the announcer: caught by
            // the rule below, it rode in the chunk the plugin's entry imports at boot.
            if (/[\\/]host-runtime[\\/].*[\\/]ui[\\/]announce\./.test(id)) return "announce";
            if (/[\\/]host-runtime[\\/]/.test(id)) return "runtime";
            // The plugin's log is shared too, and the decoder writes to it: left unassigned,
            // it followed the decoder into `gtfs-rt`, and the entry — which logs as well —
            // then imported the whole protobuf graph statically, at boot.
            // So are the modules the entry shares with the chunks of a running feed: the limits, what
            // is known of each entity, and how an entity is recognised.
            const shared =
                /[\\/]src[\\/](log|polling-limits|feed-limits|stale-tracking|feature-index)\.ts$/;
            if (shared.test(id)) return "runtime";
        },
    },
    // @geoleaf/core is never bundled — loaded separately by the host page
    external: [/^@geoleaf\/core/],
    plugins: pluginStack({
        resolve: { preferBuiltins: false },
        commonjs: true,
        json: true,
        version: pkg.version,
        pkg,
        minify: true,
    }),
};
