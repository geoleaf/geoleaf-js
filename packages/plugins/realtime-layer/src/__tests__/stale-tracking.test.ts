/**
 * stale-tracking.test.ts — tests for stale tracking logic
 *
 * Uses vi.useFakeTimers() to control setInterval without real waiting.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
    touch,
    startTracking,
    stopTracking,
    registerStaleAction,
    getStaleCount,
} from "../stale-tracking.js";
import type { RealtimeConfig } from "../config.js";

// ── GeoLeaf mock ──────────────────────────────────────────────────────────────

type Feature = {
    type?: string;
    properties?: Record<string, unknown> | null;
    geometry?: unknown;
};

let _layers: Record<string, { features: Feature[] }> = {};

const mockGeoJSON = {
    getLayerData: vi.fn((id: string) => _layers[id] ?? null),
    updateLayerData: vi.fn((id: string, data: unknown) => {
        const d = data as { features: Feature[] };
        _layers[id] = { features: d.features };
    }),
};

(globalThis as unknown as { GeoLeaf: unknown }).GeoLeaf = { GeoJSON: mockGeoJSON };

// ── helpers ───────────────────────────────────────────────────────────────────

function makeConfig(overrides?: Partial<RealtimeConfig>): RealtimeConfig {
    return {
        enabled: true,
        source: "polling",
        decoder: "json",
        url: "https://example.com",
        staleTimeoutMs: 5_000,
        staleAction: "remove",
        idField: "id",
        ...overrides,
    };
}

// ── setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
    vi.useFakeTimers();
    _layers = {};
    mockGeoJSON.getLayerData.mockClear();
    mockGeoJSON.updateLayerData.mockClear();
});

afterEach(() => {
    stopTracking("test");
    stopTracking("layer-a");
    stopTracking("layer-b");
    vi.useRealTimers();
});

// ── touch + getStaleCount ─────────────────────────────────────────────────────

describe("touch / getStaleCount", () => {
    it("getStaleCount returns 0 for unknown layer", () => {
        expect(getStaleCount("unknown")).toBe(0);
    });

    it("touch does not throw for a new layer", () => {
        expect(() => touch("test", "f1")).not.toThrow();
    });
});

// ── startTracking / stopTracking ──────────────────────────────────────────────

describe("startTracking / stopTracking", () => {
    it("does not start timer if staleTimeoutMs is absent", () => {
        const config = makeConfig({ staleTimeoutMs: undefined });
        expect(() => startTracking("test", config)).not.toThrow();
    });

    it("startTracking does not throw for valid config", () => {
        expect(() => startTracking("test", makeConfig())).not.toThrow();
    });

    it("stopTracking does not throw for untracked layer", () => {
        expect(() => stopTracking("no-such-layer")).not.toThrow();
    });

    it("resets staleCount on stop", () => {
        startTracking("test", makeConfig());
        stopTracking("test");
        expect(getStaleCount("test")).toBe(0);
    });
});

// ── stale remove action ───────────────────────────────────────────────────────

describe("stale remove action", () => {
    it("removes tracked features that become stale", () => {
        _layers["test"] = {
            features: [
                { type: "Feature", properties: { id: "A" }, geometry: null },
                { type: "Feature", properties: { id: "B" }, geometry: null },
            ],
        };

        startTracking("test", makeConfig({ staleTimeoutMs: 5_000, staleAction: "remove" }));

        // Touch only B — it will become stale after 5 s without a fresh update.
        // A is never touched so the stale-tracking never tracks it (it stays in the layer).
        touch("test", "B");

        // Advance 16 s: check interval fires at 10 s, when B's age = 10 s > 5 s timeout.
        vi.advanceTimersByTime(16_000);

        const ids = (_layers["test"]?.features ?? []).map((f) => f.properties?.["id"]);
        expect(ids).not.toContain("B"); // B was tracked and became stale → removed
        expect(ids).toContain("A"); // A was never tracked → untouched
    });

    it("increments staleCount when features are evicted", () => {
        _layers["test"] = {
            features: [{ type: "Feature", properties: { id: "stale1" }, geometry: null }],
        };

        startTracking("test", makeConfig({ staleTimeoutMs: 1_000 }));
        touch("test", "stale1");

        vi.advanceTimersByTime(2_000); // past timeout
        vi.advanceTimersByTime(10_000); // trigger check

        expect(getStaleCount("test")).toBeGreaterThan(0);
    });
});

// ── the announcer's chunk ─────────────────────────────────────────────────────

describe("the sentence said to screen readers", () => {
    it("🛑 is asked for again after its chunk failed to come, and the failure stays quiet", async () => {
        // The checks above asked for the real announcer: still on its way, that import would take
        // the refusal meant for this case.
        await vi.dynamicImportSettled();
        const said = vi.fn();
        let refused = 0;
        vi.doMock("../stale-announce.js", () => {
            refused++;
            throw new Error("network cut");
        });
        const unhandled = vi.fn();
        process.on("unhandledRejection", unhandled);
        vi.resetModules();
        const fresh = await import("../stale-tracking.js");
        const feature = { type: "Feature", properties: { id: "Z" }, geometry: null };
        _layers["test"] = { features: [feature] };
        fresh.startTracking("test", makeConfig({ staleTimeoutMs: 1_000 }));
        try {
            // One check whose import is refused, then one once the network is back. The mock is
            // registered again: vitest keeps the refusal of a factory that threw.
            const check = async (): Promise<void> => {
                fresh.touch("test", "Z");
                vi.advanceTimersByTime(12_000);
                await vi.dynamicImportSettled();
            };
            await check();
            expect(refused).toBe(1);
            expect(said).not.toHaveBeenCalled();
            vi.doMock("../stale-announce.js", () => ({
                sayStale: said,
                wordsReady: Promise.resolve(),
            }));
            await check();
            expect(said).toHaveBeenCalledWith("test", 1, true);
            expect(unhandled).not.toHaveBeenCalled();
        } finally {
            process.off("unhandledRejection", unhandled);
            fresh.stopTracking("test");
            vi.doUnmock("../stale-announce.js");
        }
    });
});

// ── stale dim action ──────────────────────────────────────────────────────────

describe("stale dim action", () => {
    it("sets _stale: true on stale features", () => {
        _layers["test"] = {
            features: [{ type: "Feature", properties: { id: "X" }, geometry: null }],
        };

        startTracking("test", makeConfig({ staleTimeoutMs: 1_000, staleAction: "dim" }));
        touch("test", "X");

        vi.advanceTimersByTime(2_000);
        vi.advanceTimersByTime(10_000);

        const f = _layers["test"]?.features[0];
        expect(f?.properties?.["_stale"]).toBe(true);
    });
});

// ── id resolution: features not keyed on `id` ─────────────────────────────────
// Regression: the stale-tracking used to resolve identity as `id ?? _id` only,
// while the updater stores inbound ids under `[idField ?? "_realtimeId"]`. A feature
// written under `_realtimeId` or a custom idField was therefore unreachable to
// eviction — `remove`/`dim` silently no-op'd. These pin the shared resolution.

describe("stale eviction honours id storage (idField / _realtimeId)", () => {
    it("removes a stale feature stored under _realtimeId (no idField)", () => {
        _layers["test"] = {
            features: [{ type: "Feature", properties: { _realtimeId: "F1" }, geometry: null }],
        };

        startTracking(
            "test",
            makeConfig({ idField: undefined, staleTimeoutMs: 1_000, staleAction: "remove" })
        );
        touch("test", "F1");

        vi.advanceTimersByTime(2_000);
        vi.advanceTimersByTime(10_000);

        const ids = (_layers["test"]?.features ?? []).map((f) => f.properties?.["_realtimeId"]);
        expect(ids).not.toContain("F1");
        expect(getStaleCount("test")).toBeGreaterThan(0);
    });

    it("dims a stale feature matched by a custom idField", () => {
        _layers["test"] = {
            features: [{ type: "Feature", properties: { vehicle_id: "V1" }, geometry: null }],
        };

        startTracking(
            "test",
            makeConfig({ idField: "vehicle_id", staleTimeoutMs: 1_000, staleAction: "dim" })
        );
        touch("test", "V1");

        vi.advanceTimersByTime(2_000);
        vi.advanceTimersByTime(10_000);

        const f = _layers["test"]?.features[0];
        expect(f?.properties?.["_stale"]).toBe(true);
    });
});

// ── custom stale action ───────────────────────────────────────────────────────

describe("registerStaleAction", () => {
    it("calls a custom handler for unknown action name", () => {
        const handler = vi.fn();
        registerStaleAction("notify", handler);

        _layers["test"] = {
            features: [{ type: "Feature", properties: { id: "C" }, geometry: null }],
        };

        startTracking("test", makeConfig({ staleTimeoutMs: 1_000, staleAction: "notify" }));
        touch("test", "C");

        vi.advanceTimersByTime(2_000);
        vi.advanceTimersByTime(10_000);

        expect(handler).toHaveBeenCalledWith("test", "C", expect.any(Object));
    });
});

// ── said, not only drawn ──────────────────────────────────────────────────────

describe("stale features are said", () => {
    /** Every sentence the polite region was given for a layer's stale features. */
    function said(layerId: string): string[] {
        return [
            ...document.querySelectorAll<HTMLElement>(
                `#gl-live-polite [data-gl-key="realtime:stale:${layerId}"]`
            ),
        ].map((n) => n.dataset["glText"] ?? "");
    }

    // Layers of their own: the announcer keeps each key's window from one test to the next, and
    // the checks above already spoke for "test".
    afterEach(() => {
        for (const id of ["said-1", "said-2", "said-a", "said-b", "said-3"]) stopTracking(id);
        document.getElementById("gl-live-polite")?.remove();
        document.getElementById("gl-live-assertive")?.remove();
    });

    it("says the features gone stale in one check ONCE, with their count", async () => {
        _layers["said-1"] = { features: [] };
        startTracking("said-1", makeConfig({ staleAction: "dim" }));
        touch("said-1", "f1");
        touch("said-1", "f2");
        touch("said-1", "f3");
        await vi.advanceTimersByTimeAsync(10_000);
        await vi.waitFor(() => expect(said("said-1")).toEqual(["said-1: 3"]));
    });

    it("🛑 SHOWS a removal in a notification — and says it nowhere else, the core reads it out", async () => {
        const warning = vi.fn();
        const host = globalThis as { GeoLeaf?: Record<string, unknown> };
        const getLabel = (key: string) => `label:${key}`;
        const before = { ...host.GeoLeaf };
        Object.assign(host.GeoLeaf ?? {}, { _UINotifications: { warning }, I18n: { getLabel } });
        try {
            _layers["shown-1"] = { features: [] };
            _layers["shown-2"] = { features: [] };
            startTracking("shown-1", makeConfig({ staleAction: "remove" }));
            startTracking("shown-2", makeConfig({ staleAction: "remove" }));
            touch("shown-1", "f1");
            touch("shown-2", "f1");
            touch("shown-2", "f2");
            await vi.advanceTimersByTimeAsync(10_000);
            await vi.waitFor(() => expect(warning).toHaveBeenCalledTimes(2));
            expect(warning.mock.calls.map((c) => c[0])).toEqual([
                "label:realtime-layer.stale.removed_one",
                "label:realtime-layer.stale.removed",
            ]);
            expect(said("shown-1")).toEqual([]);
        } finally {
            host.GeoLeaf = before;
            stopTracking("shown-1");
            stopTracking("shown-2");
        }
    });

    it("🛑 keeps a feed that stopped answering on screen until it answers", async () => {
        const warning = vi.fn(() => document.body.appendChild(document.createElement("div")));
        const dismiss = vi.fn((toast: HTMLElement) => toast.remove());
        const host = globalThis as { GeoLeaf?: Record<string, unknown> };
        const before = { ...host.GeoLeaf };
        Object.assign(host.GeoLeaf ?? {}, { _UINotifications: { warning, dismiss } });
        try {
            const { endOutage, sayOutage } = await import("../stale-announce.js");
            sayOutage("out-1");
            sayOutage("out-1");
            await vi.advanceTimersByTimeAsync(600_000);
            sayOutage("out-1");
            expect(warning).toHaveBeenCalledTimes(1);
            expect(warning).toHaveBeenCalledWith(expect.any(String), {
                persistent: true,
                dismissible: true,
            });
            expect(dismiss).not.toHaveBeenCalled();
            endOutage("out-1");
            expect(dismiss).toHaveBeenCalledTimes(1);
            // Out again at once: said, then held to one a minute.
            sayOutage("out-1");
            expect(warning).toHaveBeenCalledTimes(2);
            endOutage("out-1");
            sayOutage("out-1");
            await vi.advanceTimersByTimeAsync(30_000);
            expect(warning).toHaveBeenCalledTimes(2);
            await vi.advanceTimersByTimeAsync(30_000);
            expect(warning).toHaveBeenCalledTimes(3);
            endOutage("out-1");
            sayOutage("out-1");
            endOutage("out-1");
            await vi.advanceTimersByTimeAsync(600_000);
            expect(warning).toHaveBeenCalledTimes(3);
        } finally {
            host.GeoLeaf = before;
        }
    });

    it("🛑 says when the last data came, with the day when it was not today", async () => {
        const warning = vi.fn(() => document.createElement("div"));
        const host = globalThis as { GeoLeaf?: Record<string, unknown> };
        const before = { ...host.GeoLeaf };
        const words = {
            "realtime-layer.outage": "{layer}: out.",
            "realtime-layer.outage.since": "Last: {time}.",
        };
        Object.assign(host.GeoLeaf ?? {}, {
            _UINotifications: { warning, dismiss: vi.fn() },
            I18n: {
                getLabel: (key: keyof typeof words) => words[key] ?? key,
                getActiveLang: () => "fr",
            },
        });
        vi.setSystemTime(new Date(2027, 0, 2, 9, 30));
        try {
            const { sayOutage } = await import("../stale-announce.js");
            sayOutage("since-1", new Date(2027, 0, 2, 9, 5).getTime());
            sayOutage("since-2", new Date(2027, 0, 1, 23, 5).getTime());
            sayOutage("since-3", null);
            expect(warning.mock.calls.map(([text]: unknown[]) => text)).toEqual([
                "since-1: out. Last: 09:05.",
                expect.stringMatching(/^since-2: out\. Last: 01\/01\/2027.*23:05\.$/),
                "since-3: out.",
            ]);
        } finally {
            host.GeoLeaf = before;
        }
    });

    it("says nothing while every feature is fresh", async () => {
        startTracking("said-2", makeConfig());
        touch("said-2", "f1");
        await vi.advanceTimersByTimeAsync(4_000);
        touch("said-2", "f1");
        await vi.advanceTimersByTimeAsync(4_000);
        expect(said("said-2")).toEqual([]);
    });

    it("speaks per layer: two layers, two sentences", async () => {
        startTracking("said-a", makeConfig());
        startTracking("said-b", makeConfig());
        touch("said-a", "a1");
        touch("said-b", "b1");
        touch("said-b", "b2");
        await vi.advanceTimersByTimeAsync(10_000);
        await vi.dynamicImportSettled();
        expect(said("said-a")).toEqual(["said-a: 1"]);
        expect(said("said-b")).toEqual(["said-b: 2"]);
    });

    // 🛑 The region drops a sentence after a few seconds, and with it the announcer's window: a
    // feed dying feature by feature spoke at every check, every 10 s.
    it("a feed dying feature by feature speaks once a minute, then the features held", async () => {
        const log: string[] = [];
        const observer = new MutationObserver((records) => {
            for (const r of records) {
                for (const n of r.addedNodes) {
                    const el = n as HTMLElement;
                    if (el.dataset?.["glKey"] === "realtime:stale:said-3") {
                        log.push(el.dataset["glText"] ?? "");
                    }
                }
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
        startTracking("said-3", makeConfig({ staleAction: "dim" }));
        touch("said-3", "f1");
        touch("said-3", "f2");
        // f2 kept alive until f1 has been said.
        for (let i = 0; i < 20 && log.length === 0; i++) {
            await vi.advanceTimersByTimeAsync(1_000);
            await vi.dynamicImportSettled();
            touch("said-3", "f2");
        }
        expect(log).toEqual(["said-3: 1"]);
        // f2 goes stale within the minute: held, not said.
        await vi.advanceTimersByTimeAsync(30_000);
        expect(log).toEqual(["said-3: 1"]);
        await vi.advanceTimersByTimeAsync(40_000);
        expect(log).toEqual(["said-3: 1", "said-3: 1"]);
        observer.disconnect();
    });
});
