/*!
 * @geoleaf-plugins/spatial-join — Entry point
 * Mounts GeoLeaf.SpatialJoin on the global namespace and registers the plugin.
 * ESM only — no UMD, no CommonJS. Loaded AFTER @geoleaf/core, BEFORE GeoLeaf.boot().
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { buildPublicApi } from "./public-api.js";
// Reaching the namespace: `getGeoLeaf()` replaces the
// `const _g = globalThis as any` accessor that the 13 plugins each re-declared their own
// way (STRUCT S2, F6). ⚠️ This file carried that pattern until 31/07/2026, and it was
// invisible to BOTH guards — `packages/_plugin-template/` sits in ESLint's `ignores`
// (placeholder tokens are not valid TS) and outside the `workspaces` globs that
// `count-any.cjs` walks. Every plugin ever scaffolded was therefore born with the two
// `as any` that `@geoleaf/host-runtime` exists to remove. Do not reintroduce them.
import { getGeoLeaf, registerPluginModule } from "@geoleaf/host-runtime";

import { initLifecycle, stopSpatialJoin } from "./spatial-join-api.js";

// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

/** The API this plugin mounts as `GeoLeaf.SpatialJoin`. */
export type SpatialJoinApi = ReturnType<typeof buildPublicApi>;

// The core declares the namespaces the plugins mount and cannot type them: it never imports a
// plugin. The type comes from here, through the registry those declarations read — for
// whoever installs this package. ⚠️ The core must declare the namespace for this to show:
// `SpatialJoin?: GeoLeafPluginApi<"SpatialJoin">` in its `global.d.ts`.
declare global {
    interface GeoLeafPluginApis {
        SpatialJoin: SpatialJoinApi;
    }
}

// 2 — Mount the GeoLeaf.SpatialJoin namespace.
//
// ⚠️ The assignment must read `.<Namespace> = buildPublicApi()` LITERALLY, on ONE statement.
// Two guards of the core read this file as TEXT and match that shape —
// `plugin-namespace-declared.guard.test.js` and `doc-plugin-manifest.guard.test.js`. Keeping the
// façade in a local and assigning the local is matched by NEITHER: the plugin then reads as one
// that mounts nothing. This template did exactly that until 16/10/2026, and three plugins born
// from it had to say so in a comment. What needs the behaviour below reaches the domain module.
const _host = getGeoLeaf();
if (_host) {
    _host.SpatialJoin = buildPublicApi();
}

// 3 — Register in the plugin registry.
getGeoLeaf()?.plugins?.register?.("spatial-join", {
    version: _VERSION,
    requires: [],
    optional: [],
    label: "GeoLeaf Spatial Join",
    healthCheck: () => typeof getGeoLeaf()?.SpatialJoin === "object",
});

export type { SpatialJoinReport, JoinStatus } from "./report.js";
export type { JoinDeclaration } from "./config.js";
export type { AggregateOp, AggregateSpec } from "./engine/aggregate.js";

// 4 — Join the application lifecycle: the teardown is what `GeoLeaf.mount()` calls.
registerPluginModule({ id: "spatial-join", destroy: () => stopSpatialJoin() });
initLifecycle();
