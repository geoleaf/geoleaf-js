/*!
 * __PLUGIN_PKG__ — Entry point
 * Mounts GeoLeaf.__PLUGIN_NAMESPACE__ on the global namespace and registers the plugin.
 * ESM only — no UMD, no CommonJS. Loaded AFTER @geoleaf/core, BEFORE GeoLeaf.boot().
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
/* <ui> */
import "./css/geoleaf-__PLUGIN_NAME__.css";
/* </ui> */
import { buildPublicApi } from "./public-api.js";
/* <ui> */
import {
    destroy__PLUGIN_NAMESPACE__Panel,
    open__PLUGIN_NAMESPACE__,
    register__PLUGIN_NAMESPACE__Panel,
} from "./__PLUGIN_NAME__-api.js";
// The toolbar listener is the one copy `@geoleaf/host-runtime` holds: it filters the action
// and is safe without a DOM. Do not listen for the core's toolbar event directly.
import { onToolbarAction, registerPluginModule } from "@geoleaf/host-runtime";
/* </ui> */
// Reaching the namespace: `getGeoLeaf()` replaces the
// `const _g = globalThis as any` accessor that the 13 plugins each re-declared their own
// way (STRUCT S2, F6). ⚠️ This file carried that pattern until 31/07/2026, and it was
// invisible to BOTH guards — `packages/_plugin-template/` sits in ESLint's `ignores`
// (placeholder tokens are not valid TS) and outside the `workspaces` globs that
// `count-any.cjs` walks. Every plugin ever scaffolded was therefore born with the two
// `as any` that `@geoleaf/host-runtime` exists to remove. Do not reintroduce them.
import { getGeoLeaf } from "@geoleaf/host-runtime";
/* <i18n> */
import { registerLang } from "@geoleaf/host-runtime";
import { LANGS } from "./lang/index.js";
/* </i18n> */

// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

/* <i18n> */
// 1 — Declare the language files FIRST: the boot downloads the one displayed, and waits for it.
void registerLang("__PLUGIN_NAME__", LANGS);
/* </i18n> */

/** The API this plugin mounts as `GeoLeaf.__PLUGIN_NAMESPACE__`. */
export type __PLUGIN_NAMESPACE__Api = ReturnType<typeof buildPublicApi>;

// The core declares the namespaces the plugins mount and cannot type them: it never imports a
// plugin. The type comes from here, through the registry those declarations read — for
// whoever installs this package. ⚠️ The core must declare the namespace for this to show:
// `__PLUGIN_NAMESPACE__?: GeoLeafPluginApi<"__PLUGIN_NAMESPACE__">` in its `global.d.ts`.
declare global {
    interface GeoLeafPluginApis {
        __PLUGIN_NAMESPACE__: __PLUGIN_NAMESPACE__Api;
    }
}

// 2 — Mount the GeoLeaf.__PLUGIN_NAMESPACE__ namespace.
//
// ⚠️ The assignment must read `.<Namespace> = buildPublicApi()` LITERALLY, on ONE statement.
// Two guards of the core read this file as TEXT and match that shape —
// `plugin-namespace-declared.guard.test.ts` and `doc-plugin-manifest.guard.test.ts`. Keeping the
// façade in a local and assigning the local is matched by NEITHER: the plugin then reads as one
// that mounts nothing. This template did exactly that until 16/10/2026, and three plugins born
// from it had to say so in a comment. What needs the behaviour below reaches the domain module.
const _host = getGeoLeaf();
if (_host) {
    _host.__PLUGIN_NAMESPACE__ = buildPublicApi();
}

// 3 — Register in the plugin registry.
getGeoLeaf()?.plugins?.register?.("__PLUGIN_NAME__", {
    version: _VERSION,
    requires: [],
    optional: [],
    label: "__PLUGIN_NAME__",
    healthCheck: () => typeof getGeoLeaf()?.__PLUGIN_NAMESPACE__ === "object",
});

/* <ui> */

// 4 — Declare the panel, and the function of the menu that opens it.
//
// A profile places the function by its id, and the interface decides where its button stands at
// each width. `icon` is a name of the shared set. `registerPluginModule` handles both ways a bundle
// is loaded: before `GeoLeaf.boot()`, this declaration is the only one; on demand, the host has
// already declared the same function with `registerLazyForAction()`, and the button belongs to it.
//
// ⚠️ `profileKey` MUST sit under `modules.<id>.*` — the SAME namespace `config.ts` reads: any other
// branch would leave the button blind to the configuration the README documents.
register__PLUGIN_NAMESPACE__Panel();
registerPluginModule({
    id: "__PLUGIN_NAME__",
    destroy: destroy__PLUGIN_NAMESPACE__Panel,
    ui: {
        functions: [
            {
                id: "__PLUGIN_NAME__.panel",
                labelKey: "__PLUGIN_NAME__.toolbar.button",
                icon: "layers",
                kind: "panel",
                zone: "explore",
                action: "__PLUGIN_NAME__",
                profileKey: "modules.__PLUGIN_NAME__.showButton",
            },
        ],
    },
});

// 5 — The menu function opens the panel.
onToolbarAction("__PLUGIN_NAME__", () => open__PLUGIN_NAMESPACE__());
/* </ui> */
