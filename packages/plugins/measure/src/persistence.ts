/*!
 * @geoleaf-plugins/measure — localStorage persistence
 * © 2026 Mattieu Pottier — MIT License
 *
 * Serialises the FeatureCollection to localStorage with debounced writes (~300 ms), and
 * flushes a pending write when the page is hidden or unloaded. Restores features on plugin
 * boot. Respects persist:false and maxFeatures ceiling.
 * https://geoleaf.dev
 */
import type { MeasureConfig, MeasureFeature } from "./types.js";

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

let _cfg: MeasureConfig | null = null;
let _timer: ReturnType<typeof setTimeout> | null = null;
let _pending: (() => GeoJSON.FeatureCollection) | null = null;
let _flushWired = false;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Writes the collection now. Skips (with a warning) above maxFeatures; storage errors are silent. */
function _write(getCollection: () => GeoJSON.FeatureCollection): void {
    if (!_cfg) return;
    try {
        const col = getCollection();
        if (col.features.length > _cfg.maxFeatures) {
            console.warn(
                `[GeoLeaf.Measure] maxFeatures (${_cfg.maxFeatures}) exceeded — localStorage save skipped`
            );
            return;
        }
        localStorage.setItem(_cfg.storageKey, JSON.stringify(col));
    } catch {
        // Quota exceeded or private mode — fail silently
    }
}

/** Runs the pending debounced write immediately, if there is one. */
function _flush(): void {
    if (_timer === null) return;
    clearTimeout(_timer);
    _timer = null;
    const getCollection = _pending;
    _pending = null;
    if (getCollection) _write(getCollection);
}

/**
 * Flushes the pending write when the page goes away.
 *
 * The debounce alone lost the last measure on a reload: a write still waiting for its timer
 * when the page unloads never runs, and under load the timer can fire well after its 300 ms.
 * `pagehide` covers reload, navigation and close; `visibilitychange` to `hidden` covers the
 * mobile case, where a backgrounded tab may be killed without a `pagehide`. Wired once.
 */
function _wireFlushOnHide(): void {
    if (_flushWired || typeof window === "undefined" || typeof document === "undefined") return;
    _flushWired = true;
    window.addEventListener("pagehide", _flush);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") _flush();
    });
}

/**
 * Whether a parsed value is a JSON object.
 *
 * @param value - The parsed value.
 * @returns `true` for an object that is neither `null` nor a list.
 */
function _isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Whether a stored entry has what the restoration reads: a geometry and properties.
 *
 * @param entry - One entry of the stored collection.
 * @returns `true` when the entry can be restored.
 */
function _isMeasureFeature(entry: unknown): entry is MeasureFeature {
    return (
        _isRecord(entry) &&
        entry["type"] === "Feature" &&
        _isRecord(entry["geometry"]) &&
        typeof entry["geometry"]["type"] === "string" &&
        _isRecord(entry["properties"])
    );
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Initialises the persistence module and reads any saved FeatureCollection.
 * When persistence is enabled, also arranges for a pending write to be flushed when the
 * page is hidden or unloaded.
 * Returns the saved Feature array, or null if absent / disabled / invalid.
 */
export function initPersistence(cfg: MeasureConfig): MeasureFeature[] | null {
    _cfg = cfg;
    if (!cfg.persist) return null;
    _wireFlushOnHide();
    try {
        const raw = localStorage.getItem(cfg.storageKey);
        if (!raw) return null;
        const fc: unknown = JSON.parse(raw);
        if (!_isRecord(fc) || fc["type"] !== "FeatureCollection") return null;
        const features: unknown = fc["features"];
        if (!Array.isArray(features)) return null;
        // ⚠️ What is read here was written by ANOTHER version of this plugin, or by anything
        // that shares the origin. An entry that is not a measure is left out: handed on, it
        // made the restoration read a property of `null`, at boot, on every visit.
        return features.filter(_isMeasureFeature);
    } catch {
        return null;
    }
}

/**
 * Schedules a debounced save (~300 ms) of the current FeatureCollection. A save still
 * pending when the page is hidden or unloaded is written at that moment instead.
 * No-op when persist is disabled; the write is skipped when maxFeatures has been exceeded.
 */
export function scheduleSave(getCollection: () => GeoJSON.FeatureCollection): void {
    if (!_cfg?.persist) return;
    if (_timer !== null) clearTimeout(_timer);
    _pending = getCollection;
    _timer = setTimeout(_flush, 300);
}

/**
 * Writes the pending debounced save now, if there is one.
 *
 * Called when the application is torn down: the collection the pending write would read is
 * about to be emptied, and a write that ran after that would save NOTHING over the measures the
 * user had just drawn. Flushed first, they are in storage for the next application to restore.
 */
export function flushPendingSave(): void {
    _flush();
}

/**
 * Removes the saved FeatureCollection from localStorage immediately, and cancels any
 * pending save.
 */
export function clearStorage(cfg: MeasureConfig): void {
    if (_timer !== null) {
        clearTimeout(_timer);
        _timer = null;
    }
    _pending = null;
    try {
        localStorage.removeItem(cfg.storageKey);
    } catch {
        // Private mode — fail silently
    }
}
