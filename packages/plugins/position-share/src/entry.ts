/*!
 * @geoleaf-plugins/position-share — Entry point
 * Mounts GeoLeaf.PositionShare on the global namespace and registers the plugin.
 * ESM only — no UMD, no CommonJS. Loaded AFTER @geoleaf/core, BEFORE GeoLeaf.boot().
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import "./css/geoleaf-position-share.css";

import { buildPublicApi } from "./public-api.js";
import { destroyLifecycle, initLifecycle } from "./lifecycle.js";
import { forgetSharedPosition } from "./emitter.js";
import { SHARE_PANEL, destroySharePanel, registerSharePanel } from "./share-panel.js";

// `getGeoLeaf()` replaces the
// `const _g = globalThis as any` accessor that the 13 plugins each re-declared their own
// way (STRUCT S2, F6). This file carried that pattern until 31/07/2026, and it was
// invisible to BOTH guards — `packages/_plugin-template/` sits in ESLint's `ignores`
// (placeholder tokens are not valid TS) and outside the `workspaces` globs that
// `count-any.cjs` walks. Every plugin ever scaffolded was therefore born with the two
// `as any` that `@geoleaf/host-runtime` exists to remove. Do not reintroduce them.
import {
    getGeoLeaf,
    onToolbarAction,
    registerPluginModule,
    registerLang,
    showPane,
} from "@geoleaf/host-runtime";
import { LANGS } from "./lang/index.js";
import { SHARED_WORDS } from "./lang/shared-words.js";

// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

// 1 — Register i18n dictionaries FIRST so labels resolve during boot.
void registerLang("position-share", LANGS, SHARED_WORDS);

/** The API this plugin mounts as `GeoLeaf.PositionShare`. */
export type PositionShareApi = ReturnType<typeof buildPublicApi>;

// The core declares `GeoLeaf.PositionShare` and cannot type it: it never imports a plugin. The type
// comes from here, through the registry the core reads — for whoever installs this package.
declare global {
    interface GeoLeafPluginApis {
        PositionShare: PositionShareApi;
    }
}

// 2 — Mount the GeoLeaf.PositionShare namespace.
//
// The assignment must read `.<Namespace> = buildPublicApi()` LITERALLY. Two guards match
// that shape by regex — `doc-plugin-manifest.guard.test.ts` and
// `plugin-namespace-declared.guard.test.ts` — and neither recognises the
// `const _api = buildPublicApi(); _host.X = _api;` form the scaffold emitted here. Keeping
// the façade in a local avoids one `as` at the listener below, but it costs the plugin BOTH
// guards, which is the worse trade: the listener re-reads through a narrow assertion instead,
// exactly as `packages/plugins/table/src/entry.ts` does.
const _host = getGeoLeaf();
if (_host) {
    _host.PositionShare = buildPublicApi();
}

// 3 — Register in the plugin registry.
getGeoLeaf()?.plugins?.register?.("position-share", {
    version: _VERSION,
    requires: [],
    optional: ["realtime-layer", "websocket"],
    label: "GeoLeaf Position Share",
    healthCheck: () => typeof getGeoLeaf()?.PositionShare === "object",
});

// This plugin's part of "forget this device": the host's `GeoLeaf.Storage.forgetDevice()` runs it. The
// façade is read through a narrow shape — the host library types `Storage` loosely — and a core
// that predates the member simply registers nothing.
(
    getGeoLeaf()?.Storage as
        { registerForgetStep?: (id: string, step: (() => void) | null) => void } | undefined
)?.registerForgetStep?.("position-share", forgetSharedPosition);

// 4 — Extension surface. `registerTransport` travels as a VALUE, the shapes as types: a
// consumer writing its own transport needs both, and omitting the type re-exports would hand
// them a `TS2305` that nothing on this side would ever show.
export { registerTransport } from "./transports/registry.js";
export type { PositionTransportFactory } from "./transports/registry.js";
export type { IPositionTransport, PositionPayload } from "./transports/contract.js";
export type { EmitterState, EmitterStatus, StopReason } from "./emitter-status.js";
export type { HostSettings } from "./host-settings.js";

// 5 — Register the module: the teardown, and the menu function.
//
// The TEARDOWN is registered on both loading paths. `GeoLeaf.mount()` unmounts the application by
// destroying the core's module registry, and this module is how that reaches the emission loop —
// an interval of this plugin, which nothing else stops. See `destroyLifecycle()`.
//
// `profileKey` MUST sit under `modules.<id>.*` — the SAME namespace `config.ts` reads.
// This file wrote `ui.showPositionShare` until 08/08/2026, and the two tokens do not
// even substitute alike: `PositionShare` is PascalCase, `position-share` kebab-case
// (`create-plugin.cjs`). A plugin scaffolded as `mon-plugin` therefore read its config at
// `modules.mon-plugin` while its button obeyed `ui.showMonPlugin` — two keys, two casings,
// two branches of the profile. Filling the profile the way `config.ts` documents left the
// button INVISIBLE, with nothing in the output to say why. `selfValidate()` now rejects any
// `profileKey` outside `modules.<id>.`. Reference shape: `packages/plugins/table/src/entry.ts`.
//
// The SLOT only counts on the EAGER path, and `registerPluginModule` is what tells the two apart
// (`@geoleaf/host-runtime`, `lifecycle-seam.ts`) — nothing else in the page does, since the
// plugin cannot know who loaded it.
//
// EAGER: the integrator loads this bundle before `GeoLeaf.boot()`, which is what this package's
// README prescribes. There is no `init.js` on that path, so THIS call is the ONLY declaration of
// the slot; it runs before `init()` and is honoured. Removing it would delete the button.
//
// LAZY: the deployable app declares the slot before boot with `registerLazyForAction()`, then
// loads the bundle on demand. The slot would then land after `init()`, which stores it and does
// not draw it — the menu is composed once per boot. The module is registered without it: the
// button belongs to the lazy declaration, which the core draws again at every boot.
registerSharePanel();
registerPluginModule({
    id: "position-share",
    destroy: () => {
        destroySharePanel();
        destroyLifecycle();
    },
    ui: {
        // Not offered without the geolocation capability: there would be no position to share.
        requiresCapability: "geolocation",
        functions: [
            {
                id: "position-share.panel",
                labelKey: "position-share.menu.panel",
                icon: "broadcast",
                kind: "panel",
                zone: "share",
                order: 50,
                action: "position-share",
                profileKey: "modules.position-share.showButton",
            },
        ],
    },
});

// 6 — The menu function opens the panel; its switch starts and stops (PS-09).
onToolbarAction("position-share", () => showPane(SHARE_PANEL));

// 7 — Boot wiring: `auto` emission and profile-driven reception, both deferred to
// `geoleaf:app:ready` — the geolocation control does not exist in the DOM before then.
initLifecycle();
