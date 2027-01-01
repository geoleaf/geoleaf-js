/*!
 * @geoleaf/host-runtime — shared runtime library for GeoLeaf plugins
 * © 2026 Mattieu Pottier — MIT License
 *
 * Internal shared library, in three parts:
 *
 *  - **host access** (`host.ts`, `notify-seam.ts`, `log-seam.ts`) — ONE typed accessor and ONE shared
 *    shape for the global `GeoLeaf` namespace assembled at boot by `@geoleaf/core`, so
 *    plugins stop doing `const _g = globalThis as any` with a drifting local shape.
 *  - **shared UI** (`ui/`) — chrome utilities that were forked across plugins:
 *    stylesheet adoption, and the accessibility base every surface shares: named modal
 *    shell, focus trap, status announcer, busy buttons, reorderable list. Three
 *    of those are deliberate copies of core modules, each held equal to its original by a `*.parity.test.ts`.
 *  - **HTTP wire primitives** (`http.ts`) — domain-neutral fetch/headers/parse helpers
 *    shared by the editor and connector plugins (absorbed from the former
 *    `@geoleaf/http-helpers` package at STRUCT S1).
 *
 * Bundle contract: this package imports NO value from `@geoleaf/core` (that would pull
 * the whole core — boot side-effects, non-tree-shakable — into every plugin bundle).
 * The namespace shape is re-declared here, kept intentionally permissive (a
 * `[key: string]: unknown` tail); precision grows sprint by sprint, mirroring the core's
 * own `GeoLeafGlobal` (`packages/core/src/global.d.ts`). ⚠️ This contract is load-bearing
 * — do not import from `@geoleaf/core` here, not even a type.
 *
 * Declare this package as a **devDependency** (bundled into each consumer, never a
 * runtime dep). Onboarding a plugin takes three steps, not one — the third is easy to
 * miss and breaks the *build*, not the typecheck:
 *
 *   1. `"@geoleaf/host-runtime": "*"` in `devDependencies`
 *   2. `paths` in `tsconfig.json` → `["../../libs/host-runtime/dist/types/index.d.ts"]`
 *   3. `typescript: { compilerOptions: { paths: {} } }` in `rollup.config.mjs` — blanks
 *      the TS alias at build time so rollup resolves to `dist/index.js` by Node resolution
 * https://geoleaf.dev
 */

export {
    getGeoLeaf,
    ensureGeoLeaf,
    coreConfigGet,
    type GeoLeafHost,
    type HostDeclaredStyleIds,
    type HostMapAdapter,
    type PluginRegisterOptions,
} from "./host.js";
export { getUINotifications, type UINotificationsSeam } from "./notify-seam.js";
export {
    isGeolocationActive,
    isGeolocationEnabled,
    isGeolocationWatching,
    readUserPosition,
    requestUserPosition,
    type GeolocationSeam,
    type UserPosition,
} from "./geolocation-seam.js";
export {
    capabilityAvailability,
    isCapabilityOn,
    warnCapabilityMissing,
    type CapabilityAvailability,
} from "./capability-seam.js";
// The core's keyboard access to the map — open an entity, pick a point, a run of points or an extent.
export {
    getMapAccess,
    MAP_ACCESS_CAPABILITY,
    type MapAccessBounds,
    type MapAccessLatLng,
    type MapAccessPickOptions,
    type MapAccessPointSession,
    type MapAccessPointSessionOptions,
    type MapAccessSeam,
} from "./map-access-seam.js";
// Guards that narrow an `unknown` without turning its content into `any`.
export { errorMessage, isUnknownArray, isUnknownRecord } from "./unknown-guards.js";
export { Log } from "./log-seam.js";
export { tLabel, getActiveLang, registerLang, langReady } from "./i18n-seam.js";
export type { LangLoaders } from "./i18n-seam.js";
export {
    getNestedValue,
    createShapesIcon,
    createSVGIcon,
    clearElementFast,
    type IconOptions,
    type SvgShape,
} from "./core-utils-seam.js";
export { downloadBlob, savesThroughShareSheet } from "./download.js";
// The one GPX writer, and what the table's KML shares with it: judged positions, escaped text.
export {
    escapeXml,
    geometryParts,
    writeGpx,
    writtenPosition,
    writtenPositions,
    type GpxEntity,
    type WrittenGeometry,
    type WrittenPosition,
} from "./gpx.js";
// Where a profile's resources live — the plugins' one copy of the core rule (parity-tested).
export { isAbsoluteHttpUrl, readProfilesBasePath, resolveProfileDataPath } from "./profile-urls.js";
export {
    declareOwnedStyleIds,
    enterExclusiveMode,
    exitExclusiveMode,
    getNativeMap,
    isExclusiveMode,
    warnNoCore,
} from "./map-seam.js";
// The line a card's button was pressed on, found again in its layer — routing follows it, the
// elevation profile reads it.
export {
    findLine,
    linePartsOf,
    type LineFeature,
    type LineLookup,
    type LineTarget,
} from "./line-lookup.js";
export { metresBetween, sewLine, type LinePosition } from "./line-chain.js";
export { registerPluginModule, type PluginModule } from "./lifecycle-seam.js";
// What a plugin shows: a panel or a tool of the map, wherever the interface puts it.
export {
    hidePane,
    isPaneShown,
    lowerSheet,
    enlargeSheet,
    raiseSheet,
    parkElements,
    isToolRunning,
    registerPane,
    registerTool,
    showPane,
    startTool,
    stopTool,
    type PluginPane,
    type PluginTool,
    type PluginToolOption,
    type PluginToolZone,
} from "./interface-seam.js";
// The toolbar listener every plugin with a slot carried its own copy of.
export { onToolbarAction, type ToolbarActionDetail } from "./toolbar-seam.js";
export { createEl, applyStyleText } from "./dom-seam.js";
export { parseXmlDocument, stripMarkup, type XmlType } from "./security-seam.js";
export { adoptStylesheet } from "./ui/css-adopt.js";
// What covers the map — the visible part a framing must aim at, shared by routing and isochrone.
export { coveredInsets, paddingClearOf, type Insets } from "./ui/map-occlusion.js";
// ── The UI plumbing belongs to host-runtime ──────────────────────────────
// Arrived from `field-renderer` on 06/08/2026. The decision dated itself "at
// the merge commit"; that commit (`ddc08fae`) happened without it, and it
// only arrived afterwards.
// ⚠️ The gain is NOT weight, and that is measured: `host-runtime` is private
// and bundled at each consumer, exactly as `field-renderer` was — moving from
// one inlined package to another gains no byte. The gain is ARCHITECTURE:
// `offline-ui` loses its dependency on `field-renderer`, now only inlined by `editor`.
export { createFocusTrap, type FocusTrap } from "./ui/focus-trap.js";
// A button held or busy keeps the focus: `disabled` dropped it to <body>.
export { holdButton, setBusy } from "./ui/busy.js";
// Status messages for screen readers, through the page's two persistent live regions.
export {
    announce,
    ensureLiveRegions,
    LIVE_REGION_IDS,
    type AnnounceOptions,
    type Politeness,
} from "./ui/announce.js";
// The ordering half of a list the keyboard can reorder — up, down, drag, focus, the place said.
export {
    createReorderableList,
    type ReorderableList,
    type ReorderableListOptions,
    type ReorderableRow,
} from "./ui/reorderable-list.js";
// The arithmetic of a roving focus, copied from the core.
export { resolveRovingIndex } from "./ui/roving.js";
export { confirmDialog, type ConfirmDialogOptions } from "./ui/confirm-dialog.js";
// The N-action form of the same dialog. Two outcomes could not express "modify the
// existing one / create anyway / neither", and folding the third onto a boolean would
// have made Escape perform an action.
export { chooseDialog, type ChooseDialogOptions, type DialogChoice } from "./ui/confirm-dialog.js";
export {
    createModalShell,
    type ModalShell,
    type ModalShellOptions,
    type ModalParts,
} from "./ui/modal-shell.js";
// The two sheets, for the caller that writes their classes itself — the form's responsive
// modal. The rules have ONE home; a caller adopts them, it does not copy them.
export { adoptModalShellSheet } from "./ui/modal-shell.js";
export { adoptConfirmDialogSheet } from "./ui/confirm-dialog.js";
export {
    jsonHeaders,
    bearer,
    fetchWithTimeout,
    parseJsonBody,
    isSameOrigin,
    HttpFetchError,
    type JsonHeadersOptions,
    type HttpFetchFailureKind,
} from "./http.js";
