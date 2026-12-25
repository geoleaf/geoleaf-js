/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * WHEN a layer is confronted with the fields its profile declares (`field-reconciliation.ts`).
 *
 * **After its load**, once what computes its fields had time to write them. **After each write**:
 * an OGC refresh, a realtime tick, `GeoLeaf.Layers.setData` or `mergeFeatures`, a re-read after an
 * offline pull may bring data that no longer carries a declared field. Every such write is
 * announced (`geoleaf:layer:updated`), and the layer is judged again on what it now holds, under
 * the style it wears. A burst is judged once.
 */

import { registerLifecycleTeardown } from "../shared/lifecycle.js";
import { reconcileLayerFields, reconcileStyleFields } from "./field-reconciliation.js";
import { isAnyLayerLoading } from "./loader/pending-loads.js";
import { GeoJSONShared } from "./shared.js";

/**
 * How long a written layer waits before it is judged again.
 *
 * A realtime layer ticks every few seconds and an editor writes unit by unit: judged at each
 * announcement, a layer would be sampled as often as it is written, for a verdict nobody is
 * waiting on. The layers written within the delay are judged together, once each.
 */
const REJUDGE_DELAY_MS = 250;

/**
 * How long a layer that has just loaded waits before it is judged, once nothing loads any more.
 *
 * 🛑 A field may be COMPUTED once the layer is on the map: an aggregate over the points each zone
 * holds needs both layers. Judged at the end of its own load, the zone was told to miss a field
 * that was written a moment later — a warning sending the author after a fault that is not there.
 * The points may come seconds after the zones; nobody waits for the verdict, which may be late but
 * not wrong.
 */
const LOADED_DELAY_MS = 10_000;

/** Layers loaded and not judged yet, with the style they were given; and their timer. */
const _loaded = new Map<string, unknown>();
let _loadedTimer: ReturnType<typeof setTimeout> | null = null;

/** Layers written since the last judgment, and the timer that will judge them. */
const _written = new Set<string>();
let _rejudgeTimer: ReturnType<typeof setTimeout> | null = null;

// An unmount drops what was waiting: nothing is judged for an application that is gone.
registerLifecycleTeardown(() => {
    _written.clear();
    if (_rejudgeTimer !== null) clearTimeout(_rejudgeTimer);
    _rejudgeTimer = null;
    _loaded.clear();
    if (_loadedTimer !== null) clearTimeout(_loadedTimer);
    _loadedTimer = null;
});

/** Judges the layers that loaded, on what they hold now — later if a layer is still loading. */
function _judgeLoaded(): void {
    _loadedTimer = null;
    if (isAnyLayerLoading()) {
        _loadedTimer = setTimeout(_judgeLoaded, LOADED_DELAY_MS);
        return;
    }
    const layers = [..._loaded];
    _loaded.clear();
    for (const [layerId, style] of layers) {
        const entry = GeoJSONShared.state.layers.get(layerId);
        if (!entry) continue;
        reconcileLayerFields(
            layerId,
            entry.config,
            entry.currentStyle ?? style,
            entry.features ?? []
        );
    }
}

/**
 * Notes that a layer has just loaded, and schedules its judgment: {@link LOADED_DELAY_MS} after
 * the loads under way are over.
 *
 * @param layerId - The layer's identifier, already in the store.
 * @param style - The style document it was loaded with, or `null`.
 * @example
 * // In the loader, once the layer is registered:
 * judgeLoadedLayer(layerId, preloadedStyleData);
 */
export function judgeLoadedLayer(layerId: string, style: unknown): void {
    _loaded.set(layerId, style);
    if (_loadedTimer !== null) clearTimeout(_loadedTimer);
    _loadedTimer = setTimeout(_judgeLoaded, LOADED_DELAY_MS);
}

/**
 * Judges a layer on the style it was just given — unless its own judgment is still to come: a
 * theme styles its layers as they load, before what computes their fields has run.
 *
 * @param layerId - The layer's identifier.
 * @param style - The style document just applied.
 * @example
 * // After a style switch has been applied to the layer:
 * judgeStyledLayer(layerId, styleData);
 */
export function judgeStyledLayer(layerId: string, style: unknown): void {
    if (!_loaded.has(layerId)) reconcileStyleFields(layerId, style);
}

/** Judges every layer written since the last pass, on what it holds and wears NOW. */
function _rejudgeWritten(): void {
    _rejudgeTimer = null;
    const layerIds = [..._written];
    _written.clear();
    for (const layerId of layerIds) {
        // Just loaded: its own judgment comes, on what it will hold by then.
        if (_loaded.has(layerId)) continue;
        const entry = GeoJSONShared.state.layers.get(layerId);
        // Removed since the write was announced: there is nothing left to judge.
        if (!entry) continue;
        reconcileLayerFields(
            layerId,
            entry.config,
            entry.currentStyle ?? null,
            entry.features ?? []
        );
    }
}

/**
 * Notes that a layer's data was written, and schedules its judgment.
 *
 * 🛑 THE DIAGNOSTIC SPOKE AT THE FIRST LOAD AND AT A STYLE SWITCH, NEVER AGAIN. A refresh that
 * dropped a declared field left its reader falling back without a word — the silence this
 * module exists against, back through the one door it did not watch.
 */
function _onLayerWritten(event: Event): void {
    const layerId = ((event as CustomEvent).detail as { layerId?: unknown } | undefined)?.layerId;
    if (typeof layerId !== "string" || layerId.length === 0) return;
    _written.add(layerId);
    _rejudgeTimer ??= setTimeout(_rejudgeWritten, REJUDGE_DELAY_MS);
}

// One listener for the page's life: the announcement is the single point every writer of a
// layer goes through — the whole-collection funnel and the unit mutations alike. Guarded on
// `document`: this module is also loaded where there is none.
if (typeof document !== "undefined") {
    document.addEventListener("geoleaf:layer:updated", _onLayerWritten);
}
