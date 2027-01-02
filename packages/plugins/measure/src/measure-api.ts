/*!
 * @geoleaf-plugins/measure — API implementation
 * © 2026 Mattieu Pottier — MIT License
 *
 * The measure plugin's lifecycle: module state, lazy options/engine/overlay bootstrap,
 * tool arming and the exported operations behind `GeoLeaf.Measure.*`.
 *
 * Split out of `public-api.ts`, which carried all of it — 12 functions and
 * 20 branches, including the whole `_ensureReady()` bootstrap. `public-api.ts` now only
 * shapes the API object (INV-FACADE).
 *
 * ✅ CDC finding #1 (MAJEUR) is FIXED: `startMeasure()` now arms through `selectTool()`,
 * the same path a button click takes, so the drawing handlers are actually wired.
 * https://geoleaf.dev
 */
import { measuresWithKeyboard } from "./tools/keyboard-kinds.js";
import type { MeasureToolId, MeasureTypeDef, Units, PrintableAnnotation } from "./types.js";
import { ALL_TOOLS, getMeasureConfig } from "./config.js";
import { _warnNoCore, _getNativeMap, _getLabel } from "./internal.js";
import {
    confirmDialog,
    getMapAccess,
    getUINotifications,
    isToolRunning,
    MAP_ACCESS_CAPABILITY,
    registerTool,
    startTool,
    stopTool,
    warnCapabilityMissing,
    type PluginToolZone,
} from "@geoleaf/host-runtime";
import {
    bindOptions,
    closeOptions,
    firstTool,
    getCurrentTool,
    getCurrentUnits,
    openOptions,
    resetOptions,
    selectTool,
    setActiveTool,
    setCurrentUnits,
} from "./tool-options.js";
import {
    initEngine,
    setOnFeatureAdded,
    addSurfaceFeature,
    clearEngineCollection,
    getEngineCollection,
    loadCollection,
    removeFeatureById,
    rerenderLabels,
} from "./measure-engine.js";
import { initLayers, releaseLayers } from "./draw-layers.js";
import { announceMeasureResult, destroyRecap, forgetValue, initRecap } from "./recap.js";
import { activateDistance, deactivateDistance } from "./tools/tool-distance.js";
import { activateRect, deactivateRect } from "./tools/tool-rect.js";
import { activateCircle, deactivateCircle } from "./tools/tool-circle.js";
import { activatePolygon, deactivatePolygon } from "./tools/tool-polygon.js";
import { activateGps, deactivateGps } from "./tools/tool-gps.js";
import {
    initAnnotationOverlays,
    destroyAnnotationOverlays,
    createOverlayFromFeature,
    clearAllOverlays,
    getPrintableAnnotations as _getPrintableAnnotations,
} from "./annotation-overlays.js";
import { activateAnnotationTooltip, deactivateAnnotation } from "./tools/tool-annotation.js";
import { activateCustom, deactivateCustom } from "./tools/tool-custom.js";
import { measureWithKeyboard, stopKeyboardMeasure } from "./tools/tool-keyboard.js";
import {
    initPersistence,
    scheduleSave,
    clearStorage,
    forgetStorage,
    flushPendingSave,
} from "./persistence.js";
import { exportGeoJSON as _exportGeoJSON } from "./geojson-export.js";

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

/** The menu function of the plugin, and the tool it starts. */
const TOOL = "measure.tool";

let _isReady = false;
/** The kind an API call asked for, to be armed by the start it causes. */
let _requested: MeasureToolId | null = null;
const _customTools = new Map<string, MeasureTypeDef>();

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Deactivates all tools that may currently be running. */
function _deactivateAll(): void {
    stopKeyboardMeasure();
    deactivateDistance();
    deactivateRect();
    deactivateCircle();
    deactivatePolygon();
    deactivateGps();
    deactivateAnnotation();
    // A registered tool is disarmed by the same sweep as the built-ins — otherwise
    // `stopMeasure()`, `clearAll()` and leaving the tool would each leave a third-party tool
    // armed, holding exclusive mode and the cursor.
    deactivateCustom();
}

/** What a call that came before the map can do about it. */
const NOT_READY_HINT =
    "nothing was opened. Call again once the application is ready (`geoleaf:app:ready`).";

/**
 * Lazily initialises the options, layers, engine, overlays, and restores localStorage.
 *
 * A call that comes too early — before the map exists, or while its style is still loading —
 * initialises nothing and SAYS so: it used to return without a word in the first case, and to
 * let `addSource` throw in the second, where the caller is a toolbar listener and the
 * exception an uncaught error on the page. Nothing is latched: the next call tries again.
 *
 * @returns Whether the tools can run.
 */
function _ensureReady(): boolean {
    if (_isReady) return true;
    const map = _getNativeMap();
    if (!map) {
        console.warn(`[GeoLeaf.Measure] The map is not there yet — ${NOT_READY_HINT}`);
        return false;
    }
    const cfg = getMeasureConfig();

    initEngine(cfg);
    setOnFeatureAdded((feature) => {
        scheduleSave(getEngineCollection);
        announceMeasureResult(feature, getCurrentUnits(), cfg.decimals);
    });
    try {
        initLayers(map);
    } catch (e) {
        console.warn(`[GeoLeaf.Measure] The map style is still loading — ${NOT_READY_HINT}`, e);
        return false;
    }

    // Init annotation overlay system
    initAnnotationOverlays(map, cfg, {
        onCreated: (f) => {
            if (getEngineCollection().features.length >= cfg.maxFeatures) {
                const limit = _getLabel("measure.error.maxFeatures");
                getUINotifications()?.warning(limit.replace("{max}", String(cfg.maxFeatures)));
                return;
            }
            addSurfaceFeature(f);
            scheduleSave(getEngineCollection);
        },
        onMutated: () => scheduleSave(getEngineCollection),
        onRemoved: (id) => {
            removeFeatureById(id);
            scheduleSave(getEngineCollection);
        },
    });

    // Boot restoration from localStorage
    const savedFeatures = initPersistence(cfg);
    if (savedFeatures?.length) {
        loadCollection(savedFeatures);
        for (const f of savedFeatures) {
            const kind = f.properties?.annotationKind;
            if (kind === "label" || kind === "tooltip") createOverlayFromFeature(f);
        }
    }

    initRecap();
    bindOptions(cfg, {
        onToolSelect: (type, keyboardOpener) => {
            _deactivateAll();
            forgetValue();
            if (keyboardOpener && measuresWithKeyboard(type)) {
                const access = getMapAccess();
                if (access) {
                    measureWithKeyboard(
                        access,
                        type,
                        () => {
                            if (getCurrentTool() === type) setActiveTool(null);
                        },
                        keyboardOpener
                    );
                    return;
                }
                warnCapabilityMissing("measure", MAP_ACCESS_CAPABILITY);
            }
            if (type === "distance") activateDistance(map);
            else if (type === "rect") activateRect(map);
            else if (type === "circle") activateCircle(map);
            else if (type === "polygon") activatePolygon(map);
            else if (type === "gps") activateGps(map, () => setActiveTool(null));
            else if (type === "annotation-tooltip") activateAnnotationTooltip(map);
            else if (type !== null) {
                // Registered tools. The lookup is what makes `registerMeasureType()`
                // more than a write to a map nobody read.
                // ⚠️ An id that is NOT registered must keep falling through to "deactivate
                // only" — that behaviour is asserted, and it is what makes a typo silent-safe
                // rather than half-arming something.
                const def = _customTools.get(type);
                if (def) activateCustom(map, type, def);
            }
        },
        onUnitsChange: () => rerenderLabels(getCurrentUnits()),
        onClearAll: () => _confirmClearAll(),
        onExport: () => {
            exportGeoJSON().catch((err: unknown) =>
                console.error("[GeoLeaf.Measure] export error:", err)
            );
        },
    });
    _isReady = true;
    return true;
}

// ---------------------------------------------------------------------------
// Public functions
// ---------------------------------------------------------------------------

/** The interface has started the tool: the kind asked for is armed, else the first one offered. */
function _start(zone: PluginToolZone): void {
    const type = _requested;
    _requested = null;
    if (!_ensureReady()) {
        zone.show([{ text: _getLabel("measure.error.notReady") }]);
        return;
    }
    openOptions(zone);
    selectTool(type ?? firstTool());
}

/** The interface has stopped it: nothing waits for the map any more, the drawing stays. */
function _stop(): void {
    closeOptions();
    if (!_isReady) return;
    _deactivateAll();
    setActiveTool(null);
}

/** Declares the tool to the interface. */
export function registerMeasureTool(): void {
    registerTool({ id: TOOL, start: _start, stop: _stop });
}

/** Starts or stops the tool: what its button does. */
export function toggleMeasure(): void {
    if (_warnNoCore("toggleMeasure")) return;
    if (isToolRunning(TOOL)) stopTool(TOOL);
    else startTool(TOOL);
}

/** Whether `type` is one of the plugin's kinds, or a registered one. */
function _isKnown(type: MeasureToolId): boolean {
    return _customTools.has(type) || ALL_TOOLS.some((id) => id === type);
}

/**
 * Arms the specified measure tool (changes cursor, activates drawing mode), and shows the options
 * of the measure in the interface when the page has one.
 *
 * Accepts one of the six built-in identifiers, or any id passed to
 * {@link registerMeasureType} beforehand. An id that matches neither disarms whatever was
 * armed and does nothing else — deliberately, so a typo cannot half-arm a tool.
 *
 * @param type - Tool identifier.
 */
export function startMeasure(type: MeasureToolId): void {
    if (_warnNoCore("startMeasure")) return;
    if (!_ensureReady()) return;
    if (_isKnown(type) && !isToolRunning(TOOL)) {
        _requested = type;
        if (startTool(TOOL)) return;
        // No interface on this page: the tool runs without its options.
        _requested = null;
    }
    selectTool(type);
}

/**
 * Takes the measure tools down with the application: the tool armed, its options, the overlays,
 * the collection held in memory, and the map they were all built on.
 *
 * 🛑 **Everything `_ensureReady()` builds closes over ONE map**, and it was built once for ever:
 * the latch below was never released. `GeoLeaf.mount()` unmounts the application and boots it
 * again on a new map — on the next one a tool armed drew nothing: its layers had never been created on the new map,
 * its handlers were on the old one. Released here, the next activation builds it all again.
 *
 * The measures are NOT lost when the profile persists them: the pending save is flushed
 * BEFORE the collection is emptied, and the next `_ensureReady()` restores it from storage.
 * Storage itself is left alone — `clearAll()` is the user's gesture, not a teardown's.
 *
 * Called while the map is still alive. Idempotent, and a no-op when nothing was built.
 */
export function destroyMeasure(): void {
    if (!_isReady) return;
    try {
        // The tools first: their handlers, the cursor and the exclusive mode are on the map.
        _deactivateAll();
        flushPendingSave();
        destroyAnnotationOverlays();
        clearEngineCollection();
    } finally {
        // Released whatever a step above met — a host may have destroyed the map first. A latch
        // left set is what makes the next application's button arm nothing.
        resetOptions();
        destroyRecap();
        releaseLayers();
        _isReady = false;
        _requested = null;
    }
}

/** Terminates or cancels the currently active measure tool, and closes its options. */
export function stopMeasure(): void {
    if (_warnNoCore("stopMeasure")) return;
    stopTool(TOOL);
    _deactivateAll();
    setActiveTool(null);
}

/**
 * Clears all features, drawing layers, annotation overlays, the vertices listed, the value shown
 * and the localStorage entry.
 */
export function clearAll(): void {
    if (_warnNoCore("clearAll")) return;
    _deactivateAll();
    setActiveTool(null);
    clearAllOverlays();
    clearEngineCollection();
    forgetValue();
    clearStorage(getMeasureConfig());
}

/**
 * Erases what this plugin keeps on the device — the step it registers for the host's
 * `GeoLeaf.Storage.forgetDevice()`.
 *
 * When the tool was opened on this page, what it drew goes first — as {@link clearAll} does.
 * Then the collections saved for every profile, with the save still waiting behind its debounce:
 * that part needs neither the core nor a map, and comes last so that nothing writes after it.
 *
 * An erasure the browser refuses is thrown, so that the host's report says what stayed.
 */
export function forgetMeasures(): void {
    if (_isReady) {
        _deactivateAll();
        setActiveTool(null);
        clearAllOverlays();
        clearEngineCollection();
        forgetValue();
    }
    forgetStorage();
}

/**
 * « Clear », among the options: asks first when there is something to erase — one press erased every
 * measure and annotation, without a word. The public {@link clearAll} stays immediate: a
 * program's call, not a user's gesture.
 */
function _confirmClearAll(): void {
    if (getEngineCollection().features.length === 0) {
        clearAll();
        return;
    }
    void confirmDialog({
        message: _getLabel("measure.confirm.clearMessage"),
        confirmLabel: _getLabel("measure.confirm.clearOk"),
        cancelLabel: _getLabel("measure.confirm.cancel"),
    }).then((confirmed) => {
        if (confirmed) clearAll();
    });
}

/** Returns a deep copy of the current FeatureCollection (measures + annotations). */
export function getCollection(): GeoJSON.FeatureCollection {
    return getEngineCollection();
}

/**
 * Exports the current FeatureCollection as a GeoJSON Blob and (by default) triggers download.
 * @param opts.download - Set false to return the Blob without downloading.
 * @param opts.fileName - Override the default export filename.
 */
export async function exportGeoJSON(opts?: {
    download?: boolean;
    fileName?: string;
}): Promise<Blob> {
    return _exportGeoJSON(getEngineCollection(), opts, getMeasureConfig());
}

/** Changes the active distance and/or area units and re-renders visible labels. */
export function setUnits(u: Partial<Units>): void {
    if (_warnNoCore("setUnits")) return;
    setCurrentUnits(u);
    rerenderLabels(getCurrentUnits());
}

/** Returns the currently active distance and area units. */
export function getUnits(): Units {
    return getCurrentUnits();
}

/**
 * Returns printable annotation descriptors for the print plugin canvas renderer.
 * Every annotation is included, on screen or not: the print plugin places them.
 */
export function getPrintableAnnotations(): PrintableAnnotation[] {
    return _getPrintableAnnotations();
}

/**
 * Registers a custom measure tool, armable afterwards through {@link startMeasure}.
 *
 * The plugin wraps the definition's callbacks in the same envelope the built-in tools carry —
 * exclusive mode, cursor, cursor guard — so a registered tool behaves as a peer of the six.
 * Map listeners, drawing state and feature production stay the caller's.
 *
 * ⚠️ **No button appears among the options.** They come from a static table carrying
 * an icon and i18n keys, which {@link MeasureTypeDef} does not provide; `enabledTools` filters
 * that table and ignores registered ids. Trigger a custom tool from your own UI:
 *
 * ```js
 * GeoLeaf.Measure.registerMeasureType("denivele", {
 *     cursor: "cell",
 *     onActivate: (map) => { ... },
 *     onDeactivate: () => { ... },
 * });
 * myButton.addEventListener("click", () => GeoLeaf.Measure.startMeasure("denivele"));
 * ```
 *
 * ⚠️ **This did nothing at all until 14/08/2026** — it wrote to a registry no code read, while
 * the spec advertised extensibility.
 *
 * @param type - Unique identifier. Re-registering an id replaces its definition.
 * @param def - Tool definition (cursor, activate/deactivate callbacks). All fields optional.
 */
export function registerMeasureType(type: string, def: MeasureTypeDef): void {
    _customTools.set(type, def);
}
