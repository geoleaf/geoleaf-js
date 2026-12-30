/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description Public barrel for the cross-module shared contracts.
 *
 * Mediated entry point for the `capabilities/ → kernel/` boundary (rule R.8).
 *
 * `StorageContract` is a passive registry: it has NO top-level side effect. `init()` is
 * driven by the `geoleaf.storage.ts` facade when the Storage plugin loads — importing
 * this barrel neither opens IndexedDB nor arms anything.
 */

export { StorageContract } from "./storage-contract.js";

// Second export of the barrel. It is here because the import boundary requires it:
// `capabilities/legend/lifecycle.ts` reads this state, and ESLint forbids
// `capabilities/**` to import deep under `kernel/**` — only barrels, type hubs and
// seams are reachable. Widening this barrel is its intended use, not a workaround;
// it is the gesture the rule DESIGNATES, and it is explicit by construction.
// Only the READER crosses the boundary: `capabilities/legend/lifecycle.ts` reads the
// state, nobody writes it from a capability. The writer
// (`globals/globals.geojson.ts`) is outside `capabilities/`, so the rule does not
// apply to it — it imports the file directly. Re-exporting `setAllLayerConfigs`
// here would open writing to every capability for zero callers: knip flagged it,
// and it was right.
export { getAllLayerConfigs } from "./layer-configs-state.js";

// The edit-authorisation rule AND the two profile accessors, re-exported because
// the boundary requires it: `capabilities/offline/` consumes them
// (`local-edit-api.ts` applies the rule, `config-seam.ts` re-exports the accessors
// under their original names) and cannot import deep under `kernel/**`.
//
// ⚠️ **Widening this barrel is here the gesture the rule DESIGNATES**, not a
// workaround — and it was added AFTER the fact: the first draft exported only
// `grantsEdition`, betting the accessors would stay internal to the kernel. ESLint
// refused `config-seam.ts`'s deep import and it was right, the bet being false from
// the very next line.
//
// ⚠️ `mayEditLayer` is NOT here, deliberately: its only caller is the
// `kernel/storage/facade.ts` facade, on the same side of the boundary, which
// imports the module directly. Exposing it would have no capability consumer —
// knip would be right to flag it.
export { grantsEdition, profileLayerConfig, profileLayers } from "./edition-permissions.js";

// Tool cursor (14/08/2026) — re-exported because the boundary requires it:
// `capabilities/filter/` arms the proximity-search cursor and cannot import deep
// under `kernel/**`. Again the gesture the rule DESIGNATES.
//
// ⚠️ `isExclusiveMode` and `cursorTarget` are NOT here, deliberately: their only
// callers (`adapters/maplibre/maplibre-{poi,cluster}-builders.ts`) are outside
// `capabilities/`, so the rule does not apply to them — they import the module
// directly. Exposing them here would have no capability consumer, and knip would be
// right to say so.
export { armToolCursor, disarmToolCursor } from "./map-cursor.js";

// Profile storage keys (18/08/2026) — one declaration for keys that have TWO writers on two
// sides of the app/capability boundary; a drifting copy would make the boot silently stop
// seeing the user's choice. Motives in `profile-storage-keys.ts`.
export { PROFILE_STORAGE_KEY, SELECTED_PROFILE_STORAGE_KEY } from "./profile-storage-keys.js";

// Lifecycle teardown seam (24/09/2026) — re-exported because the boundary requires it:
// `capabilities/legend/lifecycle.ts` registers its teardown here, and cannot import deep under
// `kernel/**`. Again the gesture the rule DESIGNATES. The motive is a measured defect:
// `Core.destroy()` runs THIS seam and nothing else, while the legend's teardown was reachable
// only through `ModuleRegistry.destroy()`, which `Core.destroy()` does not call — so a destroy landing
// in the legend's debounced rebuild mounted its control on the destroyed map, and threw.
//
// ⚠️ `runLifecycleTeardowns` is NOT here, deliberately: its only caller is `kernel/map/facade.ts`,
// on the same side of the boundary. A capability registers; it never runs the teardowns.
export { registerLifecycleTeardown } from "./lifecycle.js";

// App readiness (26/09/2026) — re-exported because the boundary requires it: the capabilities
// that mount on `geoleaf:app:ready` subscribe through `whenAppReady()` in their lifecycle, and
// cannot import deep under `kernel/**`. Again the gesture the rule DESIGNATES. The motive is a
// measured defect: a profile without a default theme dispatched the event before five of them
// had subscribed, and none of them ever mounted (motives in `app-ready.ts`).
//
// ⚠️ `markAppReady` and `resetAppReady` are NOT here, deliberately: their only callers are the
// reveal and the boot (`app/`), outside `capabilities/`, which import the module directly. A
// capability waits for the application; it never declares it ready.
export { whenAppReady } from "./app-ready.js";

// Status messages for screen readers (accessibility, 03/12/2026) — re-exported because the
// boundary requires it: the toasts (`capabilities/toast-renderer/`) say their message through the
// two live regions the boot creates, and cannot import deep under `kernel/**`. Only `announce`
// crosses: creating the regions is the boot's job (`app/boot-core.ts`, outside `capabilities/`),
// which imports the file directly.
export { announce } from "./live-announcer.js";

// The legend slot (core 3.13.0) — re-exported because the boundary requires it: the legend
// capability's installer fills it, and cannot import deep under `kernel/**`. Again the gesture
// the rule DESIGNATES. The motive is an architecture defect: the style selector and the theme
// applier imported the legend capability, statically, and pinned it into every bundle; the kernel
// now owns the slot, and the ESLint `KERNEL_CAPABILITY_BOUNDARY` refuses a new edge.
//
// ⚠️ `availableLegend` is NOT here, deliberately: its only callers are in `kernel/`, which imports
// the module directly. A capability fills the slot; it never reads it.
export { provideLegend, type LegendSink } from "./legend-slot.js";

// The declared-fields slot (core 3.13.0) — re-exported because the boundary requires it: the
// capabilities that read a layer's data by a name the profile declares (taxonomy, feature-info,
// labels, filter) fill it from their installers, and cannot import deep under `kernel/**`. Again
// the gesture the rule DESIGNATES. The motive is a measured defect: a declared name absent from
// the data read `undefined`, and every reader fell back to its default without a word.
//
// ⚠️ `declaredFieldProviders` is NOT here, deliberately: its only caller is the kernel's
// reconciliation (`kernel/geojson/field-reconciliation.ts`), which imports the module directly. A
// capability fills the slot; it never reads it.
export {
    provideDeclaredFields,
    type DeclaredField,
    type DeclaredFieldFeature,
    type DeclaredFieldsContext,
    type DeclaredFieldsProvider,
} from "./declared-fields-slot.js";

// The layer-data enricher slot (core 3.25.0) — re-exported because the boundary requires it: the
// join capability's installer fills it, and cannot import deep under `kernel/**`. Again the
// gesture the rule DESIGNATES. The motive: no public hook let a capability enrich a layer's data
// between its preparation and its rendering, and the join must happen there, on the three paths
// data takes (first load, offline re-read, OGC refresh), or a field joined at load would vanish
// at the first refresh.
//
// ⚠️ `layerDataEnricher` is NOT here, deliberately: its only caller is the kernel's loader
// (`kernel/geojson/loader/layer-enrichment.ts`), which imports the module directly. A capability
// fills the slot; it never reads it. `keepLayerDataOffline` IS here: the offline capability's pull
// calls it once a run has written a layer, so that the join table is kept with the same snapshot
// as the features — a capability calling another through the kernel, never directly.
export {
    keepLayerDataOffline,
    provideLayerDataEnricher,
    type EnrichableLayerData,
    type LayerDataEnricher,
    type LayerDataReason,
} from "./layer-data-enricher-slot.js";

// The style-classes slot (core 3.25.0) — re-exported because the boundary requires it: the join
// capability's installer fills it, and the legend reads the last resolution of a graduated style;
// neither can import deep under `kernel/**`. Again the gesture the rule DESIGNATES. The motive: a
// graduated style's bounds depend on the loaded values, so they cannot be read from its document —
// and the legend, which reads that document, would draw a graduated style without its classes.
//
// ⚠️ `styleClassesResolver` and `recordResolvedClasses` are NOT here, deliberately: their only
// callers are in `kernel/`, which imports the module directly.
export {
    provideStyleClassesResolver,
    resolvedClasses,
    type ResolvedStyleClasses,
    type StyleClassesResolver,
} from "./style-classes-slot.js";

// The last resolution of a style's `proportional` block (core 3.27.0) — re-exported for the
// same reason as the classes above: the legend draws the circles on the scale the layer was
// resolved on (the largest value loaded), which its style document does not carry, and it cannot
// import deep under `kernel/**`. `recordResolvedProportional` stays out: its only caller is in
// `kernel/`.
export { resolvedProportional } from "./proportional-slot.js";

// The cluster-style slot (core 3.30.0) — re-exported because the boundary requires it: the
// cluster capability's installer fills it, and its defaults are the built-in style, but it cannot
// import deep under `kernel/**`. Again the gesture the rule DESIGNATES. The motive: how a cluster
// is drawn was a set of literals in the adapter, which no profile could change.
//
// ⚠️ `currentClusterStyle` is NOT here, deliberately: its only caller is the MapLibre adapter,
// which imports the module directly. A capability fills the slot; it never reads it.
export { defaultClusterStyle, provideClusterStyle } from "./cluster-style-slot.js";

// The « no data » rule of a layer whose joined table could not be read — re-exported because the
// boundary requires it: the legend draws from the style document, and must show the rule the map
// got. `recordMissingValues` stays out: its only caller is the kernel's loader.
export { isValueMissing, withMissingValuesRule } from "./missing-values.js";

// The properties a scale is computed on when a layer's value changes with the date — re-exported
// because the boundary requires it: the class bounds are computed in a capability.
export { datedFields } from "./dated-fields.js";

// What the legend reads of a layer beside its style (24/12/2026) —
// re-exported because the boundary requires it: the legend asks whether a layer holds anything to
// draw, and reads the symbols another capability draws over it; that capability — the route —
// says them here. Again the gesture the rule DESIGNATES: two capabilities meet through the
// kernel, and neither imports the other.
// The operators of the style rules come with them: the legend judges which features a rule draws,
// and a second table of them is what the single declaration exists to prevent.
export { isLayerEmpty } from "./geojson-state.js";
export { STYLE_OPERATORS } from "../geojson/style-operators.js";
export {
    followLayerDecorations,
    layerDecorations,
    setLayerDecorations,
    type LayerDecoration,
} from "./layer-decorations-slot.js";
