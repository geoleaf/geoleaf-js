/*!
 * @geoleaf-plugins/measure — localStorage persistence
 * © 2026 Mattieu Pottier — MIT License
 *
 * Serialises the FeatureCollection to localStorage with debounced writes (~300 ms), and
 * flushes a pending write when the page is hidden or unloaded. Restores features on plugin
 * boot. Respects persist:false and maxFeatures ceiling.
 * https://geoleaf.dev
 */
import { declaredFormerKey, formerKeyOf, STORAGE_KEY_PREFIX } from "./config.js";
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

/** The entries of a stored collection, unjudged; `null` when it is not a collection. */
function _readEntries(raw: string): unknown[] | null {
    const fc: unknown = JSON.parse(raw);
    if (!_isRecord(fc) || fc["type"] !== "FeatureCollection") return null;
    const features: unknown = fc["features"];
    return Array.isArray(features) ? features : null;
}

/** The entries of a stored collection that can be restored; `null` when it is not a collection. */
function _readFeatures(raw: string): MeasureFeature[] | null {
    const features = _readEntries(raw);
    if (!features) return null;
    // ⚠️ What is read here was written by ANOTHER version of this plugin, or by anything
    // that shares the origin. An entry that is not a measure is left out: handed on, it
    // made the restoration read a property of `null`, at boot, on every visit.
    return features.filter(_isMeasureFeature);
}

/**
 * The measures saved under a key from before the prefix, or `null` when what is there is not a
 * save of this plugin.
 *
 * 🛑 That key is outside the prefix, and a profile chose it: it may hold a value of the page, a
 * GeoJSON draft included. So this asks more than a read under the prefix does — at least one
 * entry, and every one of them a measure, with the `measureType` the plugin always writes.
 */
function _readFormer(key: string): MeasureFeature[] | null {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    try {
        const features = _readFeatures(raw);
        const stored = _readEntries(raw);
        const isSave =
            !!features?.length &&
            features.length === stored?.length &&
            features.every((f) => typeof f.properties.measureType === "string");
        return isSave ? features : null;
    } catch {
        return null;
    }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Initialises the persistence module and reads any saved FeatureCollection.
 * When persistence is enabled, also arranges for a pending write to be flushed when the
 * page is hidden or unloaded.
 * When nothing is under the configured key, measures saved under the plain key the profile
 * declares — before it was put behind the prefix — are read there; that key is not written, and
 * the next save goes under the configured one.
 * Returns the saved Feature array, or null if absent / disabled / invalid.
 */
export function initPersistence(cfg: MeasureConfig): MeasureFeature[] | null {
    _cfg = cfg;
    if (!cfg.persist) return null;
    _wireFlushOnHide();
    try {
        const raw = localStorage.getItem(cfg.storageKey);
        const former = raw === null ? declaredFormerKey() : undefined;
        if (former) return _readFormer(former);
        return raw ? _readFeatures(raw) : null;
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

/** Drops the save still waiting behind its debounce. */
function _cancelPendingSave(): void {
    if (_timer !== null) {
        clearTimeout(_timer);
        _timer = null;
    }
    _pending = null;
}

/**
 * Removes the saved FeatureCollection from localStorage immediately, and cancels any
 * pending save. The plain key of before the prefix goes too, when what it holds is still a save
 * of this plugin — anything else there is the page's.
 */
export function clearStorage(cfg: MeasureConfig): void {
    _cancelPendingSave();
    try {
        const former = declaredFormerKey();
        if (former && _readFormer(former)) localStorage.removeItem(former);
        localStorage.removeItem(cfg.storageKey);
    } catch {
        // Private mode — fail silently
    }
}

/**
 * Removes every collection this plugin saved on the device, whichever profile named its key, and
 * cancels any pending save. Each key starts with the plugin's own prefix, which is how those of
 * the other profiles are found.
 *
 * The plain key a prefixed one was made from goes too, as does the one the current profile
 * declares, when what it holds is still a save of this plugin — anything else there is the page's.
 *
 * An erasure the browser refuses is thrown: unlike {@link clearStorage}, the caller reports what stayed.
 */
export function forgetStorage(): void {
    _cancelPendingSave();
    const own = Object.keys(localStorage).filter((key) => key.startsWith(STORAGE_KEY_PREFIX));
    // Before the prefixed keys, which are what names them: an erasure cut short can be redone.
    for (const former of [declaredFormerKey(), ...own.map(formerKeyOf)]) {
        if (former && _readFormer(former)) localStorage.removeItem(former);
    }
    for (const key of own) localStorage.removeItem(key);
}
