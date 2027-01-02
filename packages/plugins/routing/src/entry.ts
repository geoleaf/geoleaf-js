/*!
 * @geoleaf-plugins/routing — Entry point
 * Mounts GeoLeaf.Routing on the global namespace and registers the plugin.
 * ESM only — no UMD, no CommonJS. Loaded AFTER @geoleaf/core, BEFORE GeoLeaf.boot().
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { isRoutingOffered } from "./offered.js";
import "./css/geoleaf-routing.css";

import { buildPublicApi } from "./public-api.js";
// Side-effect import: registers the two engines this package ships with. Kept out of the
// numbered steps below because it is not a boot step — it is what makes the configuration
// `provider: "valhalla"` mean something without the host calling anything.
import "./providers/builtins.js";
import { goTo, destroyPanel, ensurePanel, openPanel, stopPicking } from "./itinerary.js";
import { gpxActionId, wireCircuitEntry, wireEntryPoint, wireGpxEntry } from "./entry-point.js";
import { exportCircuit, readyOnCard } from "./track-export.js";
import { startCircuit } from "./circuit-guidance.js";
import { PANE_ID } from "./ui/itinerary-panel.js";
// Reaching the namespace: `getGeoLeaf()` replaces the
// `const _g = globalThis as any` accessor that the 13 plugins each re-declared their own
// way (STRUCT S2, F6). ⚠️ This file carried that pattern until 31/07/2026, and it was
// invisible to BOTH guards — `packages/_plugin-template/` sits in ESLint's `ignores`
// (placeholder tokens are not valid TS) and outside the `workspaces` globs that
// `count-any.cjs` walks. Every plugin ever scaffolded was therefore born with the two
// `as any` that `@geoleaf/host-runtime` exists to remove. Do not reintroduce them.
import {
    getGeoLeaf,
    Log,
    onToolbarAction,
    registerLang,
    registerPane,
} from "@geoleaf/host-runtime";
import { LANGS } from "./lang/index.js";
import { unawaited } from "./unawaited.js";
import { SHARED_WORDS } from "./lang/shared-words.js";

// The route model IS the public contract of this package, and a consumer that only wants to
// TYPE against it must be able to reach it without importing the plugin's side effects.
// Re-exported from the entry because that is what `exports["."].types` points at; the
// declarations are erased at build, so this costs no byte in the bundle.
export type {
    Waypoint,
    RouteRequest,
    RouteStep,
    RouteLeg,
    RouteResult,
    DirectSection,
    TravelProfile,
    NavState,
    NavProgress,
    RouteFailure,
    RouteOutcome,
    IRouteProvider,
    RouteProviderFactory,
    ProviderOptions,
    EngineSettings,
} from "./model.js";

// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

// 1 — Register i18n dictionaries FIRST so labels resolve during boot.
void registerLang("routing", LANGS, SHARED_WORDS);

/** The API this plugin mounts as `GeoLeaf.Routing`. */
export type RoutingApi = ReturnType<typeof buildPublicApi>;

// The core declares `GeoLeaf.Routing` and cannot type it: it never imports a plugin. The type
// comes from here, through the registry the core reads — for whoever installs this package.
declare global {
    interface GeoLeafPluginApis {
        Routing: RoutingApi;
    }
}

// 2 — Mount the GeoLeaf.Routing namespace.
//
// ⚠️ The assignment must read `.<Namespace> = buildPublicApi()` LITERALLY, on ONE
// statement. Two guards read this file as TEXT and match a regex — `plugin-namespace-
// declared.guard` wants `/\.([A-Z][A-Za-z0-9]*)\s*=\s*buildPublicApi\s*\(/`. The
// `const _api = buildPublicApi(); _host.X = _api;` form that `create-plugin.cjs` emits
// is matched by NEITHER, so a plugin scaffolded and committed as-is fails a gate that
// never names the scaffold as the cause.
const _host = getGeoLeaf();
if (_host) {
    _host.Routing = buildPublicApi();
}

// 3 — Register in the plugin registry.
getGeoLeaf()?.plugins?.register?.("routing", {
    version: _VERSION,
    requires: [],
    optional: [],
    label: "Routing (calcul d'itinéraire multi-étapes)",
    healthCheck: () => typeof getGeoLeaf()?.Routing === "object",
});

// 4 & 5 — Register menu entry + wire the action event listener.
//
// ⚠️ `profileKey` MUST sit under `modules.<id>.*` — the SAME namespace `config.ts` reads.
// This file wrote `ui.showRouting` until 08/08/2026, and the two tokens do not
// even substitute alike: `Routing` is PascalCase, `routing` kebab-case
// (`create-plugin.cjs`). A plugin scaffolded as `mon-plugin` therefore read its config at
// `modules.mon-plugin` while its button obeyed `ui.showMonPlugin` — two keys, two casings,
// two branches of the profile. Filling the profile the way `config.ts` documents left the
// button INVISIBLE, with nothing in the output to say why. `selfValidate()` now rejects any
// `profileKey` outside `modules.<id>.`. Reference shape: `packages/plugins/table/src/entry.ts`.
// The slot is declared only on the EAGER path — when the integrator loads this bundle before
// `GeoLeaf.boot()`, as the package README prescribes. There is no `init.js` on that path, so
// THIS call is the ONLY declaration of the slot and it is honoured.
//
// After `init()` — the LAZY path, where a host declares the slot itself with
// `registerLazyForAction()` and loads the bundle on demand — the menu is already composed: the
// registration would be stored, never drawn, and would log a warning whose intended reader has
// already done what it recommends elsewhere.
//
// ⚠️ `!== true`, not `=== false`: a host without `isInitialized` yields `undefined`, and the
// slot IS declared. Failing open is the right way round — a spurious warning costs a console
// line, a missing declaration costs the button.
if (getGeoLeaf()?.registry?.isInitialized?.() !== true) {
    getGeoLeaf()?.registry?.register?.({
        id: "routing",
        dependencies: [],
        init: () => {},
        // 🛑 A real teardown, not a placeholder. The panel is mounted on `document.body` and
        // deliberately OUTLIVES a close — an itinerary survives collapsing the tab. Without
        // this, a `Core.destroy()` left it in the document, and a `Core.create()` after it
        // would have found a stale panel wired to a torn-down controller.
        //
        // ⚠️ Declaring `init` + `destroy` promotes this registration from a UI-only slot to a
        // lifecycle module — `ModuleRegistry` refuses one of the two alone. `init` is empty on
        // purpose: everything this plugin needs is done at module body, before boot.
        destroy: () => {
            destroyPanel();
        },
        ui: {
            // Read at render, when the profile exists: `enabled: false`, or a profile without
            // the route layer, withholds the slot (`offered.ts`).
            isAvailable: isRoutingOffered,
            functions: [
                {
                    id: "routing.panel",
                    labelKey: "routing.toolbar.button",
                    icon: "route",
                    kind: "panel",
                    zone: "main",
                    order: 10,
                    action: "routing",
                    profileKey: "modules.routing.showButton",
                },
            ],
        },
    });
}

// 5 bis — Offer the panel as a hostable pane.
//
// The interface then shows it where the width puts it: a side pane, or a sheet on a phone.
//
// ⚠️ ONE attempt, at import: `GeoLeaf.UI` is mounted when the core is imported, and this bundle
// loads after it, as its README prescribes. Out of that order, the warning below says it.
function declarePane(): boolean {
    return registerPane({
        id: PANE_ID,
        labelKey: "routing.toolbar.button",
        onOpen: () => void ensurePanel(),
        // The itinerary survives its panel; a click awaited on the map does not.
        onClose: stopPicking,
        selector: ".gl-routing-panel",
        // The same verdict as the slot's: no button when routing is not offered.
        isAvailable: isRoutingOffered,
    });
}

if (typeof document !== "undefined" && !declarePane()) {
    // Said out loud: without its panel, every other part of the plugin still seems to work.
    Log.warn(
        "[routing] GeoLeaf.UI.registerPanelPane is missing — nowhere to show the panel. Load this bundle " +
            "AFTER @geoleaf/core."
    );
}

onToolbarAction("routing", () => {
    // Read the surface back OFF the namespace, never from a local — the local is what
    // the scaffold used, and removing it is what makes the namespace mount match the
    // literal form the guards require. Same shape as the rest of the fleet.
    // The optional call is not defensive padding: the panel lands with the feature, and
    // until then this listener must be a no-op rather than a crash.
    openPanel();
});

// 6 — Entry point from a POI. The button itself is declared in the PROFILE, as an `action`
// widget of `feature-info`; this only listens for its event. Placing the button from here would
// mean a plugin reaching into the core's rendering, which is the boundary this repository keeps.
//
// ⚠️ The POI opens as the DESTINATION, not as a stop: the operator starts from a POI they are
// looking at and wants to go there. Adding a stop to an itinerary that does not exist yet has no
// meaning; being taken to a destination does. A line opens at its start, and has a second button,
// which follows it, and a
// third, which saves it.
if (typeof document !== "undefined") {
    wireEntryPoint((destination) => {
        unawaited(goTo(destination), "The way to a place");
    });
    wireCircuitEntry((target) => unawaited(startCircuit(target), "The circuit"));
    wireGpxEntry((target) => exportCircuit(target));
    readyOnCard(gpxActionId());
}
