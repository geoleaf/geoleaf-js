/*!
 * @geoleaf-plugins/print — Entry point
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import "./css/geoleaf-print.css";
import { buildPublicApi } from "./public-api.js";
import { getPrintConfig } from "./config.js";
import { closePrintFlows, registerPrint } from "./flow.js";
import { preloadOverlays } from "./layout-composer.js";
import {
    getGeoLeaf,
    onToolbarAction,
    registerPluginModule,
    registerLang,
} from "@geoleaf/host-runtime";
import { LANGS } from "./lang/index.js";
import { SHARED_WORDS } from "./lang/shared-words.js";

// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

// 1 — Register i18n dictionaries FIRST so labels resolve during boot (the button).
void registerLang("print", LANGS, SHARED_WORDS);

/** The API this plugin mounts as `GeoLeaf.Print`. */
export type PrintApi = ReturnType<typeof buildPublicApi>;

// The core declares `GeoLeaf.Print` and cannot type it: it never imports a plugin. The type
// comes from here, through the registry the core reads — for whoever installs this package.
declare global {
    interface GeoLeafPluginApis {
        Print: PrintApi;
    }
}

// 2 — Mount GeoLeaf.Print namespace (only when the core is present).
const _gl = getGeoLeaf();
if (_gl) {
    _gl.Print = buildPublicApi();
}

// 3 — Register in the plugin registry.
//
// ⚠️ `optional` names PLUGINS, resolved through `PluginRegistry.isLoaded()`.
// This field long carried `["legend", "storage"]`, two wrong entries for two
// different reasons: `storage` was renamed `offline-ui`, and `legend` NEVER
// was a plugin — it is an in-core capability no `isLoaded()` will ever see.
// The relation with the legend is real but plays out elsewhere, correctly:
// `includeLegend` reads `GeoLeaf.Legend` through the namespace when composing
// the sheet. A field that can only name plugins must not claim to describe
// anything else.
getGeoLeaf()?.plugins?.register?.("print", {
    version: _VERSION,
    requires: [],
    optional: ["offline-ui"],
    label: "Print (carte à l'échelle → PDF / JPG)",
    healthCheck: () => typeof getGeoLeaf()?.Print === "object",
});

// 4 & 5 — Register the module + wire event listener (skipped if enabled === false).
// The SLOT is declared only on the EAGER path — before `boot()`, where this call is the ONLY
// declaration (no `init.js` at an integrator's). After `init()` the menu is already composed:
// a slot registered then would be stored, not drawn before the next mount, and would log a
// warning with no reachable audience.
if (getPrintConfig().enabled !== false) {
    // ⚠️ Scope fixed on 25/08/2026: the eager-path guard once wrapped the WHOLE block below —
    // listeners included — so on the LAZY path the plugin mounted its API and never wired its
    // UI: no handler, no error. Only the slot is path-dependent; everything else, the teardown
    // included, runs on BOTH paths.
    //
    // ── The module carries the TEARDOWN on BOTH paths (1.3.4): `GeoLeaf.mount()` unmounts the
    // application by destroying the core's module registry, and this is how that reaches a print
    // flow left open — see `closePrintFlows()`. The slot is joined on the eager path only
    // (`registerPluginModule`, `@geoleaf/host-runtime`).
    registerPluginModule({
        id: "print",
        destroy: () => closePrintFlows(),
        ui: {
            functions: [
                {
                    id: "print.panel",
                    labelKey: "print.toolbar.button",
                    icon: "print",
                    kind: "panel",
                    zone: "share",
                    order: 30,
                    action: "print",
                    profileKey: "modules.print.showButton",
                    legacyProfileKey: "ui.showPrint",
                },
            ],
        },
    });

    registerPrint();

    // While the network is there: the map may be printed away from it. A failure here is retried
    // when a flow opens.
    (globalThis.requestIdleCallback ?? setTimeout)(() => preloadOverlays());

    onToolbarAction("print", () => {
        (getGeoLeaf()?.Print as { openPrintFlow?(): void } | undefined)?.openPrintFlow?.();
    });
}

// Re-export public types for TypeScript consumers.
export type {
    PageOrientation,
    EmpriseBbox,
    Rect,
    PageMargins,
    PageZones,
    ZoneOptions,
    PageFormatDef,
    CaptureOptions,
    CaptureResult,
    ExportOptions,
    PrintFlowOptions,
    ComposedExportOpts,
    ExporterFn,
    ComposeSlot,
} from "./types.js";
