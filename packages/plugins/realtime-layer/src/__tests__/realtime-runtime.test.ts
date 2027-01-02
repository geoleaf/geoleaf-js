/**
 * realtime-runtime.test.ts — tests for the RealtimeManager module
 *
 * Mocks GeoLeaf.GeoJSON so no real MapLibre instance is needed.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import {
    start,
    stop,
    stopAll,
    getStatus,
    registerDecoder,
    bootFromProfile,
    syncLoadedLayers,
    syncLayer,
} from "../realtime-runtime.js";
import type { IDecoder, DecodedUpdate } from "../decoders/i-decoder.js";

// ── GeoLeaf mock ──────────────────────────────────────────────────────────────

type LayerConfig = {
    id: string;
    config?: Record<string, unknown>;
    features?: unknown[];
    /** The layer's switch, as the core reports it; left out, the summary carries none. */
    visible?: boolean;
};

let _layers: Record<string, LayerConfig> = {};

const mockGeoJSON = {
    getAllLayers: vi.fn(() =>
        Object.values(_layers).map((l) => ({
            id: l.id,
            ...(l.visible !== undefined && { visible: l.visible }),
        }))
    ),
    getLayerData: vi.fn((id: string) => _layers[id] ?? null),
    updateLayerData: vi.fn(),
};

(globalThis as unknown as { GeoLeaf: unknown }).GeoLeaf = { GeoJSON: mockGeoJSON };

// ── helpers ───────────────────────────────────────────────────────────────────

function pollingLayerConfig(overrides?: Record<string, unknown>): Record<string, unknown> {
    return {
        realtime: {
            enabled: true,
            source: "polling",
            url: "https://example.com/data",
            decoder: "json",
            intervalMs: 60_000,
            ...overrides,
        },
    };
}

class NoOpDecoder implements IDecoder {
    decode(_data: unknown): DecodedUpdate[] {
        return [];
    }
}

// ── setup ─────────────────────────────────────────────────────────────────────

// The code of a polled feed is downloaded with the first one: there before the tests, so that each
// of them sees its feed start at once. The download itself: `source-on-demand.test.ts`.
beforeAll(async () => {
    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
    _layers = { first: { id: "first", config: pollingLayerConfig() } };
    start("first");
    await vi.waitFor(() => expect(getStatus("first").active).toBe(true));
});

beforeEach(() => {
    stopAll();
    // No test of this file reaches the network: a real request refused late was logged into the
    // warnings a later test counts. A test that needs an answer stubs its own.
    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
    _layers = {};
    mockGeoJSON.getAllLayers.mockClear();
    mockGeoJSON.getLayerData.mockClear();
    mockGeoJSON.updateLayerData.mockClear();
});

// ── getStatus ─────────────────────────────────────────────────────────────────

describe("getStatus", () => {
    it("returns inactive status for unknown layer", () => {
        const s = getStatus("unknown");
        expect(s.active).toBe(false);
        expect(s.source).toBe("none");
        expect(s.lastUpdateAt).toBeNull();
        expect(s.staleCount).toBe(0);
    });
});

// ── start / stop ──────────────────────────────────────────────────────────────

describe("start / stop", () => {
    it("start warns when GeoLeaf.GeoJSON is unavailable", () => {
        (globalThis as unknown as { GeoLeaf: unknown }).GeoLeaf = {};
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        start("layer1");
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
        (globalThis as unknown as { GeoLeaf: unknown }).GeoLeaf = { GeoJSON: mockGeoJSON };
    });

    it("start warns when no data.realtime config", () => {
        _layers["noconfig"] = { id: "noconfig", config: {} };
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        start("noconfig");
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    it("start errors on invalid config (missing url for polling)", () => {
        _layers["bad"] = {
            id: "bad",
            config: {
                realtime: { enabled: true, source: "polling", decoder: "json" },
            },
        };
        const err = vi.spyOn(console, "error").mockImplementation(() => {});
        start("bad");
        expect(err).toHaveBeenCalled();
        err.mockRestore();
    });

    it("start activates a layer with valid config", () => {
        _layers["layer1"] = { id: "layer1", config: pollingLayerConfig() };
        start("layer1");
        expect(getStatus("layer1").active).toBe(true);
    });

    it("start is a no-op if already active", () => {
        _layers["layer1"] = { id: "layer1", config: pollingLayerConfig() };
        start("layer1");
        start("layer1"); // second call
        expect(getStatus("layer1").active).toBe(true);
    });

    it("stop deactivates a layer", () => {
        _layers["layer1"] = { id: "layer1", config: pollingLayerConfig() };
        start("layer1");
        stop("layer1");
        expect(getStatus("layer1").active).toBe(false);
    });

    it("stop is a no-op for unknown layer", () => {
        expect(() => stop("ghost")).not.toThrow();
    });

    it("stopAll stops all active layers", () => {
        _layers["l1"] = { id: "l1", config: pollingLayerConfig() };
        _layers["l2"] = { id: "l2", config: pollingLayerConfig() };
        start("l1");
        start("l2");
        stopAll();
        expect(getStatus("l1").active).toBe(false);
        expect(getStatus("l2").active).toBe(false);
    });

    it("getStatus returns source name when active", () => {
        _layers["layer1"] = { id: "layer1", config: pollingLayerConfig() };
        start("layer1");
        expect(getStatus("layer1").source).toBe("polling");
    });
});

// ── stale tracking keyed on the target layer ──────────────────────────────────
// Regression (PLUGINS S9 P1): a config on one layer with mapping.targetLayerId feeds
// another. Features land on — and are touched under — the TARGET, but stale tracking
// used to start under the SOURCE. The two keys never met, so stale eviction was a
// silent no-op whenever a mapping redirected. This drives one real poll (mocked
// fetch) and asserts the stale lifecycle actually runs on the target.

describe("stale tracking with mapping.targetLayerId", () => {
    const fc = {
        type: "FeatureCollection",
        features: [{ type: "Feature", id: "F1", properties: { id: "F1" }, geometry: null }],
    };
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        // Stub the global fetch so happy-dom's real fetch (which aborts under fake
        // timers) never runs. mockResolvedValue keeps the poll fully synchronous once
        // microtasks flush.
        fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(fc) });
        vi.stubGlobal("fetch", fetchMock);
        vi.useFakeTimers();
    });

    afterEach(() => {
        stop("source-layer");
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("evicts stale features on the mapped target layer, not the source", async () => {
        _layers["source-layer"] = {
            id: "source-layer",
            config: pollingLayerConfig({
                idField: "id",
                staleTimeoutMs: 5_000,
                mapping: { targetLayerId: "target-layer" },
            }),
        };
        _layers["target-layer"] = { id: "target-layer", features: [] };

        start("source-layer");
        // Flush the immediate poll's microtask chain: fetch → json → decode →
        // applyUpdates → touch(target). The source fires it as an unawaited promise,
        // so pump microtasks rather than relying on a timer tick.
        for (let i = 0; i < 10; i++) await Promise.resolve();

        expect(fetchMock).toHaveBeenCalled(); // the poll actually ran
        // applyUpdates wrote to the TARGET layer (proves the handler + touch fired there).
        expect(mockGeoJSON.updateLayerData).toHaveBeenCalledWith(
            "target-layer",
            expect.objectContaining({ type: "FeatureCollection" })
        );

        // Nothing is stale yet (age 0 < 5 s).
        expect(getStatus("source-layer").staleCount).toBe(0);

        // Fire the 10 s stale check: F1's age (10 s) now exceeds the 5 s timeout.
        await vi.advanceTimersByTimeAsync(11_000);

        // With the fix, tracking is keyed on "target-layer" (where touch wrote), so the
        // check finds F1 and evicts it. Before the fix it looked under "source-layer",
        // found nothing, and staleCount stayed 0.
        expect(getStatus("source-layer").staleCount).toBeGreaterThan(0);

        // The eviction says so through a chunk loaded on first use. Under load that
        // import outlived the file and Vitest failed the run on the module loaded after
        // its environment was torn down, every test green: wait for it here.
        await vi.dynamicImportSettled();
    });
});

// ── registerDecoder ───────────────────────────────────────────────────────────

describe("registerDecoder", () => {
    it("accepts a custom decoder without throwing", () => {
        expect(() => registerDecoder("my-format", new NoOpDecoder())).not.toThrow();
    });

    it("a decoder that throws on a frame is said to be one — not reported as a network error", async () => {
        const decode = vi
            .fn<(data: unknown) => DecodedUpdate[]>()
            .mockImplementationOnce(() => {
                throw new SyntaxError("unreadable frame");
            })
            .mockReturnValue([]);
        registerDecoder("brittle", { decode });
        _layers["brittle-layer"] = {
            id: "brittle-layer",
            config: pollingLayerConfig({ decoder: "brittle" }),
        };
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const unhandled: unknown[] = [];
        const onUnhandled = (reason: unknown): void => void unhandled.push(reason);
        process.on("unhandledRejection", onUnhandled);
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) })
        );
        vi.useFakeTimers();
        try {
            start("brittle-layer");
            for (let i = 0; i < 10; i++) await Promise.resolve();
            await vi.advanceTimersByTimeAsync(60_000);
            expect(decode.mock.calls.length).toBeGreaterThan(1);
            expect(getStatus("brittle-layer").active).toBe(true);
            expect(unhandled).toEqual([]);
            // The source's own `catch` used to take it, and said « fetch error » for an
            // answer that had arrived whole.
            const said = warn.mock.calls.map((call) => call.map(String).join(" ")).join("\n");
            expect(said).toContain("could not be decoded");
            expect(said).not.toContain("fetch error");
        } finally {
            stop("brittle-layer");
            process.off("unhandledRejection", onUnhandled);
            vi.useRealTimers();
            vi.unstubAllGlobals();
            warn.mockRestore();
        }
    });

    it("uses a custom decoder when starting a layer", () => {
        registerDecoder("custom", new NoOpDecoder());
        _layers["custom-layer"] = {
            id: "custom-layer",
            config: pollingLayerConfig({ decoder: "custom" }),
        };
        start("custom-layer");
        expect(getStatus("custom-layer").active).toBe(true);
        stop("custom-layer");
    });

    it("errors on unknown decoder name", () => {
        _layers["bad-decoder"] = {
            id: "bad-decoder",
            config: pollingLayerConfig({ decoder: "not-registered" }),
        };
        const err = vi.spyOn(console, "error").mockImplementation(() => {});
        start("bad-decoder");
        expect(err).toHaveBeenCalledWith(expect.stringContaining("unknown decoder"));
        err.mockRestore();
    });
});

// ── bootFromProfile ───────────────────────────────────────────────────────────

describe("bootFromProfile", () => {
    it("starts all enabled layers from profile", () => {
        _layers["enabled1"] = { id: "enabled1", config: pollingLayerConfig({ enabled: true }) };
        _layers["enabled2"] = { id: "enabled2", config: pollingLayerConfig({ enabled: true }) };
        bootFromProfile();
        expect(getStatus("enabled1").active).toBe(true);
        expect(getStatus("enabled2").active).toBe(true);
    });

    it("skips layers with enabled: false", () => {
        _layers["disabled"] = { id: "disabled", config: pollingLayerConfig({ enabled: false }) };
        bootFromProfile();
        expect(getStatus("disabled").active).toBe(false);
    });

    it("skips layers without data.realtime", () => {
        _layers["plain"] = { id: "plain", config: {} };
        bootFromProfile();
        expect(getStatus("plain").active).toBe(false);
    });

    it("is safe when GeoLeaf.GeoJSON is absent", () => {
        (globalThis as unknown as { GeoLeaf: unknown }).GeoLeaf = {};
        expect(() => bootFromProfile()).not.toThrow();
        (globalThis as unknown as { GeoLeaf: unknown }).GeoLeaf = { GeoJSON: mockGeoJSON };
    });

    it("reads realtime block from nested config.data.realtime (profile schema)", () => {
        _layers["nested"] = {
            id: "nested",
            config: {
                data: {
                    dataUrl: "https://example.com/initial.geojson",
                    realtime: {
                        enabled: true,
                        source: "polling",
                        url: "https://example.com/rt.geojson",
                        decoder: "json",
                        intervalMs: 60_000,
                    },
                },
            },
        };
        bootFromProfile();
        expect(getStatus("nested").active).toBe(true);
    });

    it("logs error for invalid config and continues", () => {
        _layers["bad-rt"] = {
            id: "bad-rt",
            config: {
                realtime: { enabled: true, source: "polling", decoder: "json" }, // missing url
            },
        };
        _layers["good-rt"] = { id: "good-rt", config: pollingLayerConfig({ enabled: true }) };

        const err = vi.spyOn(console, "error").mockImplementation(() => {});
        bootFromProfile();
        err.mockRestore();

        expect(getStatus("good-rt").active).toBe(true);
        expect(getStatus("bad-rt").active).toBe(false);
    });
});

describe("the status says what the source could do", () => {
    afterEach(() => {
        stopAll();
        vi.unstubAllGlobals();
    });

    it("a websocket source without GeoLeaf.Ws is NOT active", () => {
        // It used to report `active: true` for a stream that never opened.
        _layers["ws"] = {
            id: "ws",
            config: {
                realtime: { enabled: true, source: "websocket", channel: "c", decoder: "json" },
            },
        };
        const err = vi.spyOn(console, "error").mockImplementation(() => {});
        start("ws");
        expect(getStatus("ws").active).toBe(false);
        err.mockRestore();
    });

    it("a polling source that opens IS active — the witness", () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(() => new Promise(() => {}))
        );
        _layers["poll"] = { id: "poll", config: pollingLayerConfig() };
        start("poll");
        expect(getStatus("poll").active).toBe(true);
    });

    it("a non-boolean `enabled` is said, and the layer stays off", () => {
        _layers["str"] = { id: "str", config: pollingLayerConfig({ enabled: "true" }) };
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        bootFromProfile();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("must be a boolean"));
        expect(getStatus("str").active).toBe(false);
        warn.mockRestore();
    });
});

// ── Layers loaded after the boot ──────────────────────────────────────────────

describe("layers loaded after the boot scan", () => {
    /** Counts the feed requests: one per source started (a polling source fetches at once). */
    function spyFetch(): ReturnType<typeof vi.fn> {
        const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
        vi.stubGlobal("fetch", fetchMock);
        return fetchMock;
    }

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("a layer loaded later is started by the sync, and by its own id", () => {
        bootFromProfile();
        _layers["late1"] = { id: "late1", config: pollingLayerConfig() };

        syncLoadedLayers();
        expect(getStatus("late1").active).toBe(true);

        _layers["late3"] = { id: "late3", config: pollingLayerConfig() };
        syncLayer("late3");
        expect(getStatus("late3").active).toBe(true);
    });

    it("no second source for a layer already running — boot scan replayed included", () => {
        const fetchMock = spyFetch();
        _layers["a"] = { id: "a", config: pollingLayerConfig() };
        bootFromProfile();
        expect(fetchMock).toHaveBeenCalledTimes(1);

        bootFromProfile();
        syncLoadedLayers();
        syncLayer("a");
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(getStatus("a").active).toBe(true);
    });

    it("a feed stopped by hand is not started again by a later layer event", () => {
        _layers["a"] = { id: "a", config: pollingLayerConfig() };
        bootFromProfile();
        stop("a");

        syncLayer("a");
        syncLoadedLayers();
        expect(getStatus("a").active).toBe(false);
    });

    it("a layer that is not loaded, or does not enable realtime, is left alone — silently", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        _layers["plain"] = { id: "plain", config: {} };
        _layers["optin"] = { id: "optin", config: pollingLayerConfig({ enabled: false }) };
        syncLayer("ghost");
        syncLayer("plain");
        syncLayer("optin");
        expect(getStatus("ghost").active).toBe(false);
        expect(getStatus("plain").active).toBe(false);
        expect(getStatus("optin").active).toBe(false);
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });

    it("the feed of a layer that left the store is stopped by the sync, and starts again once reloaded", () => {
        _layers["a"] = { id: "a", config: pollingLayerConfig() };
        bootFromProfile();
        delete _layers["a"];

        syncLoadedLayers();
        expect(getStatus("a").active).toBe(false);

        _layers["a"] = { id: "a", config: pollingLayerConfig() };
        syncLayer("a");
        expect(getStatus("a").active).toBe(true);
    });

    it("a feed that answers for a layer no longer in the store stops itself", async () => {
        const fetchMock = vi.fn(() =>
            Promise.resolve(
                new Response(JSON.stringify([{ id: "f1", lat: 1, lng: 2 }]), {
                    status: 200,
                    headers: { "content-type": "application/json" },
                })
            )
        );
        vi.stubGlobal("fetch", fetchMock);
        _layers["a"] = { id: "a", config: pollingLayerConfig() };
        bootFromProfile();
        expect(getStatus("a").active).toBe(true);
        delete _layers["a"];

        await vi.waitFor(() => expect(getStatus("a").active).toBe(false));
        expect(mockGeoJSON.updateLayerData).not.toHaveBeenCalled();
    });
});

// ── A layer switched off does not query ───────────────────────────────────────

// The theme left, the layer hidden, its feed went on querying: only a layer that had LEFT the
// store was stopped, and a hidden layer stays in it.
describe("a layer switched off does not query", () => {
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
        vi.stubGlobal("fetch", fetchMock);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("its feed stops when it is switched off, and queries at once when switched on again", () => {
        _layers["a"] = { id: "a", config: pollingLayerConfig(), visible: true };
        bootFromProfile();
        expect(fetchMock).toHaveBeenCalledTimes(1);

        _layers["a"].visible = false;
        syncLayer("a");
        expect(getStatus("a").active).toBe(false);

        _layers["a"].visible = true;
        syncLayer("a");
        expect(getStatus("a").active).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("the end of a theme change stops the feeds of the layers the theme switched off", () => {
        _layers["a"] = { id: "a", config: pollingLayerConfig(), visible: true };
        _layers["b"] = { id: "b", config: pollingLayerConfig(), visible: true };
        bootFromProfile();

        _layers["a"].visible = false;
        syncLoadedLayers();
        expect(getStatus("a").active).toBe(false);
        expect(getStatus("b").active).toBe(true);

        _layers["a"].visible = true;
        syncLoadedLayers();
        expect(getStatus("a").active).toBe(true);
    });

    it("a layer loaded switched off is not started, until it is switched on", () => {
        _layers["a"] = { id: "a", config: pollingLayerConfig(), visible: false };
        bootFromProfile();
        expect(getStatus("a").active).toBe(false);
        expect(fetchMock).not.toHaveBeenCalled();

        _layers["a"].visible = true;
        syncLayer("a");
        expect(getStatus("a").active).toBe(true);
    });

    it("a feed stopped by hand stays stopped through a switch off and on", () => {
        _layers["a"] = { id: "a", config: pollingLayerConfig(), visible: true };
        bootFromProfile();
        stop("a");

        _layers["a"].visible = false;
        syncLayer("a");
        _layers["a"].visible = true;
        syncLayer("a");
        expect(getStatus("a").active).toBe(false);

        // Stopped by hand WHILE switched off: the same.
        start("a");
        _layers["a"].visible = false;
        syncLayer("a");
        stop("a");
        _layers["a"].visible = true;
        syncLayer("a");
        expect(getStatus("a").active).toBe(false);
    });

    it("a feed started by hand on a layer that does not enable realtime resumes too", () => {
        _layers["a"] = {
            id: "a",
            config: pollingLayerConfig({ enabled: false }),
            visible: true,
        };
        bootFromProfile();
        start("a");
        expect(getStatus("a").active).toBe(true);

        _layers["a"].visible = false;
        syncLayer("a");
        expect(getStatus("a").active).toBe(false);
        _layers["a"].visible = true;
        syncLayer("a");
        expect(getStatus("a").active).toBe(true);
    });
});

describe("what counts as an answer of the live source", () => {
    const LIVE = "https://example.com/data";
    const feature = (id: string) => ({
        type: "Feature",
        id,
        properties: { mag: 9.1 },
        geometry: { type: "Point", coordinates: [0, 0] },
    });
    const ok = (body: unknown) => ({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => body,
    });
    const set = (...ids: string[]) => ({ type: "FeatureCollection", features: ids.map(feature) });
    let live: () => unknown;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string) => (url === LIVE ? live() : ok(set("old"))))
        );
    });
    afterEach(() => {
        delete _layers["eq"];
        syncLoadedLayers();
        stopAll();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });
    const refused = () => ({ ok: false, status: 503 });
    const load = (overrides: Record<string, unknown> = {}) => {
        _layers["eq"] = {
            id: "eq",
            features: [],
            config: pollingLayerConfig({
                fallbackUrl: "/snap.geojson",
                idField: "id",
                ...overrides,
            }),
        };
    };

    it("🛑 a fallback snapshot is shown for want of better, and is not an answer", async () => {
        live = refused;
        load();
        start("eq");
        await vi.advanceTimersByTimeAsync(0);
        expect(mockGeoJSON.updateLayerData).toHaveBeenCalledTimes(1);
        expect(getStatus("eq").lastUpdateAt).toBeNull();
    });

    it("🛑 a feed resumed on a refusal keeps what the layer received before", async () => {
        live = () => ok(set("recent"));
        load();
        start("eq");
        await vi.advanceTimersByTimeAsync(0);
        expect(mockGeoJSON.updateLayerData).toHaveBeenCalledTimes(1);
        stop("eq");
        live = refused;
        start("eq");
        await vi.advanceTimersByTimeAsync(0);
        expect(mockGeoJSON.updateLayerData).toHaveBeenCalledTimes(1);
    });

    it("a layer loaded anew can start from the snapshot again", async () => {
        live = () => ok(set("recent"));
        load();
        start("eq");
        await vi.advanceTimersByTimeAsync(0);
        delete _layers["eq"];
        syncLoadedLayers();
        live = refused;
        load();
        start("eq");
        await vi.advanceTimersByTimeAsync(0);
        expect(mockGeoJSON.updateLayerData).toHaveBeenCalledTimes(2);
    });

    it("🛑 the last entity leaves with the window: an empty answer empties a `replace` layer", async () => {
        live = () => ok(set("a"));
        load({ updateMode: "replace" });
        start("eq");
        await vi.advanceTimersByTimeAsync(0);
        live = () => ok(set());
        await vi.advanceTimersByTimeAsync(60_000);
        expect(mockGeoJSON.updateLayerData).toHaveBeenLastCalledWith("eq", {
            type: "FeatureCollection",
            features: [],
        });
        expect(getStatus("eq").lastUpdateAt).toBe(Date.now());
    });

    it("🛑 a feed that stopped says so, with the time of its last data, until it answers", async () => {
        live = () => ok(set("a"));
        load({ fallbackUrl: undefined });
        start("eq");
        await vi.advanceTimersByTimeAsync(0);
        const lastUpdateAt = Date.now();
        expect(getStatus("eq").isOut).toBe(false);
        live = refused;
        await vi.advanceTimersByTimeAsync(180_000);
        expect(getStatus("eq")).toMatchObject({ isOut: true, lastUpdateAt });
        live = () => ok(set("a"));
        await vi.advanceTimersByTimeAsync(600_000);
        expect(getStatus("eq").isOut).toBe(false);
    });

    it("an answer the decoder makes nothing of empties nothing, and is not an update", async () => {
        live = () => ok({ error: "maintenance" });
        load({ updateMode: "replace" });
        start("eq");
        await vi.advanceTimersByTimeAsync(0);
        expect(mockGeoJSON.updateLayerData).not.toHaveBeenCalled();
        expect(getStatus("eq").lastUpdateAt).toBeNull();
    });
});
