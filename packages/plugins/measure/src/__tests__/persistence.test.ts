/**
 * Tests for persistence.ts — localStorage save/restore with debounce.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";
import { getMeasureConfig } from "../config.js";
import { initPersistence, scheduleSave, clearStorage, flushPendingSave } from "../persistence.js";

const KEY = "geoleaf.measure.fc";

function makeCollection(n = 1): GeoJSON.FeatureCollection {
    return {
        type: "FeatureCollection",
        features: Array.from({ length: n }, (_, i) => ({
            type: "Feature" as const,
            geometry: {
                type: "LineString" as const,
                coordinates: [
                    [0, 0],
                    [1, 1],
                ],
            },
            properties: {
                measureType: "distance",
                _id: `id-${i}`,
                createdAt: new Date().toISOString(),
            },
        })),
    };
}

beforeEach(() => {
    installMockGeoLeaf();
    vi.useFakeTimers();
    localStorage.clear();
});

afterEach(() => {
    uninstallMockGeoLeaf();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
});

// ---------------------------------------------------------------------------

describe("initPersistence", () => {
    it("returns null when localStorage is empty", () => {
        const cfg = getMeasureConfig();
        expect(initPersistence(cfg)).toBeNull();
    });

    it("returns null when persist is false", () => {
        const cfg = { ...getMeasureConfig(), persist: false };
        localStorage.setItem(KEY, JSON.stringify(makeCollection()));
        expect(initPersistence(cfg)).toBeNull();
    });

    it("returns the saved features when valid FeatureCollection is stored", () => {
        const cfg = getMeasureConfig();
        const fc = makeCollection(2);
        localStorage.setItem(KEY, JSON.stringify(fc));
        const result = initPersistence(cfg);
        expect(result).toHaveLength(2);
        expect(result![0].geometry.type).toBe("LineString");
    });

    it("returns null for malformed JSON", () => {
        const cfg = getMeasureConfig();
        localStorage.setItem(KEY, "not-json{{");
        expect(initPersistence(cfg)).toBeNull();
    });

    it("returns null when stored value is not a FeatureCollection", () => {
        const cfg = getMeasureConfig();
        localStorage.setItem(
            KEY,
            JSON.stringify({ type: "Feature", geometry: null, properties: {} })
        );
        expect(initPersistence(cfg)).toBeNull();
    });
});

// ---------------------------------------------------------------------------

describe("scheduleSave", () => {
    it("writes to localStorage after 300 ms debounce", () => {
        const cfg = getMeasureConfig();
        initPersistence(cfg);
        const col = makeCollection(1);
        scheduleSave(() => col);

        expect(localStorage.getItem(KEY)).toBeNull(); // not yet
        vi.advanceTimersByTime(300);
        const stored = JSON.parse(localStorage.getItem(KEY)!);
        expect(stored.type).toBe("FeatureCollection");
        expect(stored.features).toHaveLength(1);
    });

    it("debounces: only the last call is written (last collection wins)", () => {
        const cfg = getMeasureConfig();
        initPersistence(cfg);

        scheduleSave(() => makeCollection(1)); // will be cancelled
        scheduleSave(() => makeCollection(2)); // will be cancelled
        scheduleSave(() => makeCollection(3)); // this one wins

        expect(localStorage.getItem(KEY)).toBeNull(); // not written yet
        vi.advanceTimersByTime(300);
        const stored = JSON.parse(localStorage.getItem(KEY)!);
        // Only the last call's collection (3 features) should have been written
        expect(stored.features).toHaveLength(3);
    });

    it("does not write when persist is false", () => {
        const cfg = { ...getMeasureConfig(), persist: false };
        initPersistence(cfg);
        scheduleSave(() => makeCollection(1));
        vi.advanceTimersByTime(300);
        expect(localStorage.getItem(KEY)).toBeNull();
    });

    it("skips write and warns when collection exceeds maxFeatures", () => {
        const cfg = { ...getMeasureConfig(), maxFeatures: 2 };
        initPersistence(cfg);
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
        scheduleSave(() => makeCollection(3));
        vi.advanceTimersByTime(300);
        expect(localStorage.getItem(KEY)).toBeNull();
        expect(warnSpy).toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------------------

describe("clearStorage", () => {
    it("removes the key from localStorage", () => {
        const cfg = getMeasureConfig();
        localStorage.setItem(KEY, JSON.stringify(makeCollection()));
        clearStorage(cfg);
        expect(localStorage.getItem(KEY)).toBeNull();
    });

    it("cancels a pending scheduleSave", () => {
        const cfg = getMeasureConfig();
        initPersistence(cfg);
        scheduleSave(() => makeCollection(1));
        clearStorage(cfg); // should cancel the pending timer
        vi.advanceTimersByTime(300);
        expect(localStorage.getItem(KEY)).toBeNull();
    });
});

// ---------------------------------------------------------------------------

describe("pending save flushed when the page goes away", () => {
    // The debounce alone lost the last measure on a reload: the timer never ran once the
    // page unloaded. These pin the flush that replaces it at that moment.

    it("writes a pending save on pagehide, before the debounce elapses", () => {
        const cfg = getMeasureConfig();
        initPersistence(cfg);
        scheduleSave(() => makeCollection(2));

        window.dispatchEvent(new Event("pagehide"));

        const stored = JSON.parse(localStorage.getItem(KEY)!);
        expect(stored.features).toHaveLength(2);
    });

    it("writes a pending save when the document becomes hidden", () => {
        const cfg = getMeasureConfig();
        initPersistence(cfg);
        scheduleSave(() => makeCollection(1));
        vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");

        document.dispatchEvent(new Event("visibilitychange"));

        expect(JSON.parse(localStorage.getItem(KEY)!).features).toHaveLength(1);
    });

    it("does not write when the document becomes visible", () => {
        const cfg = getMeasureConfig();
        initPersistence(cfg);
        scheduleSave(() => makeCollection(1));
        vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");

        document.dispatchEvent(new Event("visibilitychange"));

        expect(localStorage.getItem(KEY)).toBeNull();
    });

    it("writes once: the flushed save does not run again when its timer would have", () => {
        const cfg = getMeasureConfig();
        initPersistence(cfg);
        const getCollection = vi.fn(() => makeCollection(1));
        scheduleSave(getCollection);

        window.dispatchEvent(new Event("pagehide"));
        vi.advanceTimersByTime(300);

        expect(getCollection).toHaveBeenCalledTimes(1);
    });

    it("writes nothing on pagehide when no save is pending", () => {
        const cfg = getMeasureConfig();
        initPersistence(cfg);
        const setSpy = vi.spyOn(Storage.prototype, "setItem");

        window.dispatchEvent(new Event("pagehide"));

        expect(setSpy).not.toHaveBeenCalled();
    });

    it("writes nothing on pagehide after clearStorage cancelled the pending save", () => {
        const cfg = getMeasureConfig();
        initPersistence(cfg);
        scheduleSave(() => makeCollection(1));
        clearStorage(cfg);

        window.dispatchEvent(new Event("pagehide"));

        expect(localStorage.getItem(KEY)).toBeNull();
    });
});

// The application teardown empties the collection in memory. A debounced save still pending
// would then run AFTER it, and write nothing over the measures just drawn.
describe("flushPendingSave — the application is torn down", () => {
    beforeEach(() => {
        initPersistence(getMeasureConfig());
    });

    it("🛑 writes the pending save at once, with the collection as it is NOW", () => {
        let current = makeCollection(2);
        scheduleSave(() => current);

        flushPendingSave();
        // What the teardown does next: the collection is emptied.
        current = makeCollection(0);
        vi.advanceTimersByTime(1000);

        const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as GeoJSON.FeatureCollection;
        expect(saved.features).toHaveLength(2);
    });

    it("writes nothing when no save is pending", () => {
        flushPendingSave();
        expect(localStorage.getItem(KEY)).toBeNull();
    });
});

describe("initPersistence — a collection another version wrote", () => {
    it("leaves out the entries that are not measures, and keeps the others", () => {
        const cfg = getMeasureConfig();
        const kept = {
            type: "Feature",
            geometry: { type: "Point", coordinates: [2, 48] },
            properties: { measureType: "point", createdAt: "2026-01-01T00:00:00Z" },
        };
        localStorage.setItem(
            KEY,
            JSON.stringify({
                type: "FeatureCollection",
                features: [
                    null,
                    "a text",
                    { type: "Feature", geometry: null, properties: {} },
                    { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] } },
                    kept,
                ],
            })
        );
        expect(initPersistence(cfg)).toEqual([kept]);
    });
});
