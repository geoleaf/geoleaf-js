/*!
 * Tests — fgb-bbox-filter.ts
 * Bbox-filtered FlatGeobuf loading + auto-refresh.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { loadFgbBbox, setupAutoRefresh } from "../fgb-bbox-filter.js";
import { GuardedRangeClient } from "../fgb-guards.js";
import type { FgbBbox } from "../types.js";

// ─── Mock the library's range reader ──────────────────────────────────────────
// What is tried here is this module's own behaviour (bbox validation, limits, header, refresh).
// The bytes a host really serves go through the real library in `hostile-bytes.test.ts`.

const mockOpenSource = vi.fn();
const mockSelectBbox = vi.fn();

vi.mock("flatgeobuf/lib/mjs/http-reader.js", () => ({
    HttpReader: { openSource: (...args: unknown[]) => mockOpenSource(...args) },
}));

vi.mock("flatgeobuf/lib/mjs/geojson/feature.js", () => ({
    fromFeature: (_id: number, feature: unknown) => feature,
}));

/** Makes the reader serve these features for any bbox, under this header. */
function serveFeatures(features: AsyncIterable<unknown>, header: object = {}): void {
    mockSelectBbox.mockImplementation(async function* () {
        let id = 0;
        for await (const feature of features) yield { id: id++, feature };
    });
    mockOpenSource.mockResolvedValue({ header, selectBbox: mockSelectBbox });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeFeature(id: number) {
    return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [id, id] },
        properties: { id },
    };
}

async function* asyncIterator(features: unknown[]) {
    for (const f of features) yield f;
}

const VALID_BBOX: FgbBbox = { minX: -1, minY: -1, maxX: 1, maxY: 1 };

// ─── Tests — loadFgbBbox ──────────────────────────────────────────────────────

describe("loadFgbBbox", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (globalThis as any).GeoLeaf = undefined;
    });

    it("loads features within a bounding box", async () => {
        const features = [makeFeature(1), makeFeature(2)];
        serveFeatures(asyncIterator(features));

        const result = await loadFgbBbox("https://example.com/data.fgb", VALID_BBOX);

        expect(result.featureCount).toBe(2);
        expect(result.data.type).toBe("FeatureCollection");
        // The ranges are served by this plugin's client, and the bbox reaches the reader whole.
        expect(mockOpenSource).toHaveBeenCalledWith(expect.any(GuardedRangeClient));
        expect(mockSelectBbox).toHaveBeenCalledWith({ minX: -1, minY: -1, maxX: 1, maxY: 1 });
    });

    it("returns empty collection when no features in bbox", async () => {
        serveFeatures(asyncIterator([]));

        const result = await loadFgbBbox("https://example.com/data.fgb", VALID_BBOX);

        expect(result.featureCount).toBe(0);
        expect(result.data.features).toHaveLength(0);
    });

    it("respects maxFeatures limit", async () => {
        const features = Array.from({ length: 50 }, (_, i) => makeFeature(i));
        serveFeatures(asyncIterator(features));

        const result = await loadFgbBbox("https://example.com/data.fgb", VALID_BBOX, {
            maxFeatures: 10,
        });

        expect(result.featureCount).toBe(10);
    });

    it("stops iteration on abort", async () => {
        const controller = new AbortController();

        async function* abortingIterator() {
            for (let i = 0; i < 100; i++) {
                if (i === 5) controller.abort();
                yield makeFeature(i);
            }
        }

        serveFeatures(abortingIterator());

        const result = await loadFgbBbox("https://example.com/data.fgb", VALID_BBOX, {
            signal: controller.signal,
        });

        expect(result.featureCount).toBeLessThanOrEqual(7);
        expect(result.featureCount).toBeGreaterThan(0);
    });

    it("rejects invalid bbox (minX > maxX)", async () => {
        const badBbox: FgbBbox = { minX: 10, minY: -1, maxX: -10, maxY: 1 };

        await expect(loadFgbBbox("https://example.com/data.fgb", badBbox)).rejects.toThrow(
            "Invalid bbox"
        );
    });

    it("rejects bbox with NaN values", async () => {
        const badBbox: FgbBbox = { minX: NaN, minY: -1, maxX: 1, maxY: 1 };

        await expect(loadFgbBbox("https://example.com/data.fgb", badBbox)).rejects.toThrow(
            "Invalid bbox"
        );
    });

    it("rejects invalid URL", async () => {
        await expect(loadFgbBbox("ftp://example.com/data.fgb", VALID_BBOX)).rejects.toThrow(
            "Invalid or disallowed URL"
        );
    });

    it("calls onHeader callback", async () => {
        serveFeatures(asyncIterator([makeFeature(1)]), { geometryType: "Point" });

        const onHeader = vi.fn();
        await loadFgbBbox("https://example.com/data.fgb", VALID_BBOX, { onHeader });

        expect(onHeader).toHaveBeenCalledTimes(1);
        expect(onHeader).toHaveBeenCalledWith({ geometryType: "Point" });
    });

    it("rejects already-aborted signal", async () => {
        const controller = new AbortController();
        controller.abort();

        await expect(
            loadFgbBbox("https://example.com/data.fgb", VALID_BBOX, {
                signal: controller.signal,
            })
        ).rejects.toThrow("aborted before start");
    });
});

// ─── Tests — setupAutoRefresh ─────────────────────────────────────────────────

describe("setupAutoRefresh", () => {
    it("registers moveend listener and returns cleanup", () => {
        const listeners: Record<string, Function> = {};
        const mockMap = {
            on: vi.fn((evt: string, fn: Function) => {
                listeners[evt] = fn;
            }),
            off: vi.fn(),
            getBounds: () => ({
                getWest: () => -10,
                getSouth: () => -10,
                getEast: () => 10,
                getNorth: () => 10,
            }),
        };

        const reloadFn = vi.fn();
        const cleanup = setupAutoRefresh(mockMap, "https://example.com/data.fgb", {}, reloadFn);

        expect(mockMap.on).toHaveBeenCalledWith("moveend", expect.any(Function));
        expect(typeof cleanup).toBe("function");

        cleanup();
        expect(mockMap.off).toHaveBeenCalledWith("moveend", expect.any(Function));
    });

    it("cleanup drops a refresh still waiting on the debounce", () => {
        vi.useFakeTimers();
        try {
            const listeners: Record<string, Function> = {};
            const mockMap = {
                on: vi.fn((evt: string, fn: Function) => {
                    listeners[evt] = fn;
                }),
                off: vi.fn(),
                getBounds: () => ({
                    getWest: () => -5,
                    getSouth: () => -5,
                    getEast: () => 5,
                    getNorth: () => 5,
                }),
            };
            const reloadFn = vi.fn();
            const cleanup = setupAutoRefresh(mockMap, "u", { debounceMs: 100 }, reloadFn);

            listeners["moveend"]();
            cleanup();
            vi.advanceTimersByTime(500);

            expect(reloadFn).not.toHaveBeenCalled();
            expect(mockMap.off).toHaveBeenCalledWith("moveend", listeners["moveend"]);
        } finally {
            vi.useRealTimers();
        }
    });

    it("debounces and calls reload with bbox on moveend", async () => {
        vi.useFakeTimers();

        const listeners: Record<string, Function> = {};
        const mockMap = {
            on: vi.fn((evt: string, fn: Function) => {
                listeners[evt] = fn;
            }),
            off: vi.fn(),
            getBounds: () => ({
                getWest: () => -5,
                getSouth: () => -5,
                getEast: () => 5,
                getNorth: () => 5,
            }),
        };

        const reloadFn = vi.fn();
        setupAutoRefresh(mockMap, "https://example.com/data.fgb", { debounceMs: 100 }, reloadFn);

        // Trigger moveend multiple times rapidly
        listeners["moveend"]();
        listeners["moveend"]();
        listeners["moveend"]();

        // Not yet called (debounced)
        expect(reloadFn).not.toHaveBeenCalled();

        // Advance past debounce
        vi.advanceTimersByTime(150);

        expect(reloadFn).toHaveBeenCalledTimes(1);
        expect(reloadFn).toHaveBeenCalledWith({
            minX: -5,
            minY: -5,
            maxX: 5,
            maxY: 5,
        });

        vi.useRealTimers();
    });
});
