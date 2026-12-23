/**
 */
/* theme-applier/deferred */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockSetVisibilityAndStyle = vi.hoisted(() =>
    vi.fn((..._args: unknown[]) => Promise.resolve())
);
const mockLayers = new Map<string, unknown>();
const mockGetActiveProfile = vi.fn((..._args: unknown[]): unknown => null);
const mockConfigGet = vi.fn((_key: string): unknown => undefined);
/** The single-layer loader's signature, as the test drives it. */
type LoadSingleLayer = (
    layerId: string,
    layerLabel: string,
    def: Record<string, unknown>,
    baseOptions: Record<string, unknown>
) => Promise<unknown>;
const mockLoader = vi.fn<LoadSingleLayer>();
const mockThemeCacheGet = vi.fn((..._args: unknown[]): Promise<unknown> => Promise.resolve(null));
const mockThemeCacheStore = vi.fn((..._args: unknown[]) => Promise.resolve());

vi.mock("../../src/kernel/themes/theme-applier/core.js", () => {
    const TA = {
        _pendingLayerConfigs: null,
        _pendingCheckTimer: null,
        _setLayerVisibilityAndStyle: mockSetVisibilityAndStyle,
    };
    return { ThemeApplierCore: TA };
});

vi.mock("../../src/kernel/config/config-primitives.js", () => ({
    Config: {
        getActiveProfile: (...args: unknown[]) => mockGetActiveProfile(...args),
        get: (key: string) => mockConfigGet(key),
    },
}));
vi.mock("../../src/kernel/shared/geojson-state.js", () => ({
    GeoJSONShared: {
        state: {
            get layers() {
                return mockLayers;
            },
        },
    },
}));
vi.mock("../../src/kernel/geojson/loader/single-layer.js", () => ({
    LoaderSingleLayer: { _loadSingleLayer: null },
}));
vi.mock("../../src/kernel/themes/theme-cache.js", () => ({
    ThemeCache: {
        get: (...args: unknown[]) => mockThemeCacheGet(...args),
        store: (...args: unknown[]) => mockThemeCacheStore(...args),
    },
}));
vi.mock("../../src/utils/log/index.js", () => ({ Log: { warn: vi.fn() } }));
import { ThemeApplierDeferred as TA } from "../../src/kernel/themes/theme-applier/deferred.js";
import { LoaderSingleLayer } from "../../src/kernel/geojson/loader/single-layer.js";
import { Log } from "../../src/utils/log/index.js";
import type { ProfileLayerConfig } from "../../src/kernel/themes/theme-applier/core.js";

type PendingLayerConfig = Parameters<typeof TA._pendingLayerConfigs.set>[1];

/** The two slots the tests also set to values outside their declared type. */
const TASlots = TA as { _pendingLayerConfigs: unknown; _pendingCheckTimer: unknown };
/** The loader slot, emptied (`null`) or filled with the mock. */
const loaderSlot = LoaderSingleLayer as { _loadSingleLayer: unknown };

describe("theme-applier/deferred", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();
        mockLayers.clear();
        TA._pendingLayerConfigs = new Map();
        TA._pendingCheckTimer = null;
        if (TA._setLayerVisibilityAndStyle !== mockSetVisibilityAndStyle) {
            TA._setLayerVisibilityAndStyle = mockSetVisibilityAndStyle;
        }
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe("_scheduleLayerConfig", () => {
        it("stores config and schedules pending check", async () => {
            const p = TA._scheduleLayerConfig("layer-1", true, "style-a");
            await expect(p).resolves.toBeUndefined();
            expect(TA._pendingLayerConfigs.get("layer-1")).toEqual({
                visible: true,
                styleId: "style-a",
            });
            expect(TA._pendingCheckTimer).not.toBeNull();
        });

        it("creates _pendingLayerConfigs Map if missing", async () => {
            TASlots._pendingLayerConfigs = null;
            await TA._scheduleLayerConfig("x", false, "s");
            expect(TA._pendingLayerConfigs).toBeInstanceOf(Map);
            expect(TA._pendingLayerConfigs.get("x")).toEqual({ visible: false, styleId: "s" });
        });
    });

    describe("_schedulePendingCheck", () => {
        it("does not double-schedule when timer exists", () => {
            TASlots._pendingCheckTimer = 123;
            TA._schedulePendingCheck();
            expect(TA._pendingCheckTimer).toBe(123);
        });

        it("runs _checkPendingLayerConfigs after 1000ms", () => {
            TA._setLayerVisibilityAndStyle = vi.fn(() => Promise.resolve());
            TA._pendingLayerConfigs.set("l1", { visible: true, styleId: "s1" });
            mockLayers.set("l1", { layer: {} });
            TA._schedulePendingCheck();
            expect(TA._pendingCheckTimer).not.toBeNull();
            vi.advanceTimersByTime(1000);
            expect(TA._setLayerVisibilityAndStyle).toHaveBeenCalledWith("l1", true, "s1");
            expect(TA._pendingLayerConfigs.has("l1")).toBe(false);
        });
    });

    // 🛑 The check ran once: it rescheduled itself while its own timer was still set, so the
    // reschedule returned early, and a layer registered after the first second waited forever.
    it("keeps checking until a pending layer registers", () => {
        TA._pendingLayerConfigs.set("late", { visible: true, styleId: "s" });
        TA._schedulePendingCheck();
        vi.advanceTimersByTime(1000);
        expect(mockSetVisibilityAndStyle).not.toHaveBeenCalled();
        mockLayers.set("late", {});
        vi.advanceTimersByTime(1000);
        expect(mockSetVisibilityAndStyle).toHaveBeenCalledWith("late", true, "s");
        expect(TA._pendingLayerConfigs.has("late")).toBe(false);
    });

    describe("_isDeclaredUnthemeable", () => {
        it("reads `themeable: false` on the active profile's declaration of the layer", () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p",
                layers: [{ id: "tech", themeable: false }, { id: "plain" }],
            });
            expect(TA._isDeclaredUnthemeable("tech")).toBe(true);
            expect(TA._isDeclaredUnthemeable("plain")).toBe(false);
            expect(TA._isDeclaredUnthemeable("absent")).toBe(false);
        });

        it("is false without an active profile", () => {
            mockGetActiveProfile.mockReturnValue(null);
            expect(TA._isDeclaredUnthemeable("tech")).toBe(false);
        });
    });

    describe("_checkPendingLayerConfigs", () => {
        it("does nothing when no pending configs", () => {
            TA._checkPendingLayerConfigs();
            expect(mockSetVisibilityAndStyle).not.toHaveBeenCalled();
        });

        it("applies config for layers present in GeoJSONShared and removes them", () => {
            TA._pendingLayerConfigs.set("a", { visible: true, styleId: "default" });
            TA._pendingLayerConfigs.set("b", { visible: false } as PendingLayerConfig);
            mockLayers.set("a", {});
            mockLayers.set("b", {});
            TA._checkPendingLayerConfigs();
            expect(mockSetVisibilityAndStyle).toHaveBeenCalledWith("a", true, "default");
            expect(mockSetVisibilityAndStyle).toHaveBeenCalledWith("b", false, undefined);
            expect(TA._pendingLayerConfigs.has("a")).toBe(false);
            expect(TA._pendingLayerConfigs.has("b")).toBe(false);
        });

        it("keeps configs for layers not yet in state", () => {
            TA._pendingLayerConfigs.set("missing", { visible: true, styleId: "s" });
            TA._checkPendingLayerConfigs();
            expect(mockSetVisibilityAndStyle).not.toHaveBeenCalled();
            expect(TA._pendingLayerConfigs.has("missing")).toBe(true);
        });
    });

    describe("_resolveDataFilePath", () => {
        it("returns null when dataFile or _layerDirectory missing", () => {
            expect(TA._resolveDataFilePath({})).toBeNull();
            expect(TA._resolveDataFilePath({ dataFile: "x.json" })).toBeNull();
            expect(TA._resolveDataFilePath({ _layerDirectory: "layer1" })).toBeNull();
        });

        it("returns null when Config or getActiveProfile missing", () => {
            const orig = mockGetActiveProfile;
            mockGetActiveProfile.mockImplementation(() => null);
            expect(
                TA._resolveDataFilePath({
                    dataFile: "d.json",
                    _layerDirectory: "layer1",
                })
            ).toBeNull();
            mockGetActiveProfile.mockImplementation(orig);
        });

        it("returns full path when profile has id and _getProfilesBasePath returns base", () => {
            mockGetActiveProfile.mockReturnValue({ id: "profile1" });
            mockConfigGet.mockReturnValue(undefined);
            const path = TA._resolveDataFilePath({
                dataFile: "data.json",
                _layerDirectory: "my-layer",
            });
            expect(path).toBe("profiles/profile1/my-layer/data.json");
        });

        // 🛑 A layer shown by a theme after the boot must resolve to the SAME address as at the
        // boot. These cases used to diverge: this path joined `dataFile` after the layer
        // directory whatever it said, and preferred the vector-tile template to the data file.
        it("resolves a ../ dataFile against the profile folder, as the boot loader does", () => {
            mockGetActiveProfile.mockReturnValue({ id: "p3" });
            mockConfigGet.mockReturnValue(undefined);
            const path = TA._resolveDataFilePath({
                dataFile: "../raw/x.json",
                _layerDirectory: "layers/a",
            });
            expect(path).toBe("profiles/p3/raw/x.json");
        });

        it("passes an absolute http(s) dataFile through unchanged", () => {
            mockGetActiveProfile.mockReturnValue({ id: "p3" });
            mockConfigGet.mockReturnValue(undefined);
            const path = TA._resolveDataFilePath({
                dataFile: "https://open.data.test/x.geojson",
                _layerDirectory: "layers/a",
            });
            expect(path).toBe("https://open.data.test/x.geojson");
        });

        it("a layer whose vector tiles are disarmed resolves to its data file, not the tile template", () => {
            mockGetActiveProfile.mockReturnValue({ id: "p3" });
            mockConfigGet.mockReturnValue(undefined);
            const path = TA._resolveDataFilePath({
                dataFile: "data/x.geojson",
                _layerDirectory: "layers/a",
                data: {
                    vectorTiles: { enabled: false, tilesUrl: "https://t.test/{z}/{x}/{y}.pbf" },
                },
            } as ProfileLayerConfig);
            expect(path).toBe("profiles/p3/layers/a/data/x.geojson");
        });

        it("reads the profile id as the boot loader does: data.activeProfile first", () => {
            mockGetActiveProfile.mockReturnValue({ id: "stale" });
            mockConfigGet.mockImplementation((key: string) =>
                key === "data.activeProfile" ? "current" : undefined
            );
            const path = TA._resolveDataFilePath({ dataFile: "d.json", _layerDirectory: "ly" });
            expect(path).toBe("profiles/current/ly/d.json");
        });

        it("uses Config.get data.profilesBasePath when set", () => {
            mockGetActiveProfile.mockReturnValue({ id: "p2" });
            mockConfigGet.mockImplementation((key: string) =>
                key === "data.profilesBasePath" ? "data/profiles" : undefined
            );
            const path = TA._resolveDataFilePath({
                dataFile: "f.geojson",
                _layerDirectory: "ly",
            });
            expect(path).toBe("data/profiles/p2/ly/f.geojson");
        });
    });

    describe("_getProfilesBasePath", () => {
        it("returns Config.get value when non-empty string", () => {
            mockConfigGet.mockReturnValue("  custom/  ");
            expect(TA._getProfilesBasePath({})).toBe("custom");
        });

        it("returns activeProfile.profilesBasePath when Config.get empty", () => {
            mockConfigGet.mockReturnValue("");
            expect(TA._getProfilesBasePath({ profilesBasePath: "app/profiles/" })).toBe(
                "app/profiles"
            );
        });

        it("returns default profiles when neither set", () => {
            mockConfigGet.mockReturnValue(undefined);
            expect(TA._getProfilesBasePath({})).toBe("profiles");
        });
    });

    describe("_loadLayerFromProfile", () => {
        beforeEach(() => {
            mockGetActiveProfile.mockReturnValue(null);
            loaderSlot._loadSingleLayer = null;
        });

        it("returns null when Config missing or getActiveProfile not a function", async () => {
            const a = await TA._loadLayerFromProfile("any");
            expect(a).toBeNull();
        });

        it("returns null when activeProfile is null or not an object", async () => {
            mockGetActiveProfile.mockReturnValue(null);
            expect(await TA._loadLayerFromProfile("l1")).toBeNull();
            mockGetActiveProfile.mockReturnValue("string");
            expect(await TA._loadLayerFromProfile("l1")).toBeNull();
        });

        it("returns null when no profile layers array (geojsonLayers / geojson.layers / layers / Layers)", async () => {
            mockGetActiveProfile.mockReturnValue({ id: "p1" });
            expect(await TA._loadLayerFromProfile("l1")).toBeNull();
        });

        it("returns null when layerId not in profile layers", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                geojsonLayers: [{ id: "other", dataFile: "x.json", _layerDirectory: "d" }],
            });
            mockConfigGet.mockReturnValue("profiles");
            loaderSlot._loadSingleLayer = null;
            expect(await TA._loadLayerFromProfile("l1")).toBeNull();
        });

        it("returns null when _resolveDataFilePath returns null", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                geojsonLayers: [{ id: "l1", _layerDirectory: "dir" }],
            });
            expect(await TA._loadLayerFromProfile("l1")).toBeNull();
        });

        it("returns null when LoaderSingleLayer._loadSingleLayer is null", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                geojsonLayers: [
                    { id: "l1", dataFile: "d.json", _layerDirectory: "dir", label: "Layer 1" },
                ],
            });
            mockConfigGet.mockReturnValue("profiles");
            loaderSlot._loadSingleLayer = null;
            expect(await TA._loadLayerFromProfile("l1")).toBeNull();
        });

        it("uses geojson.layers when geojsonLayers not array", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                geojson: { layers: [{ id: "l1", dataFile: "d.json", _layerDirectory: "dir" }] },
            });
            mockConfigGet.mockReturnValue("profiles");
            loaderSlot._loadSingleLayer = mockLoader;
            mockLoader.mockResolvedValue({ id: "layer" });
            const result = await TA._loadLayerFromProfile("l1");
            expect(result).toEqual({ id: "layer" });
        });

        it("loads layer with cache miss and normalizes popup/tooltip/sidepanel and clustering", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                geojsonLayers: [
                    {
                        id: "l1",
                        dataFile: "d.json",
                        _layerDirectory: "dir",
                        label: "L1",
                        popup: { fields: ["a"] },
                        tooltip: { fields: ["b"] },
                        sidepanel: { detailLayout: ["c"] },
                        clustering: {
                            enabled: true,
                            maxClusterRadius: 50,
                            disableClusteringAtZoom: 10,
                        },
                    },
                ],
            });
            mockConfigGet.mockReturnValue("profiles");
            mockThemeCacheGet.mockResolvedValue(null);
            loaderSlot._loadSingleLayer = mockLoader;
            mockLoader.mockResolvedValue({ id: "layer" });
            const result = await TA._loadLayerFromProfile("l1");
            expect(result).toEqual({ id: "layer" });
            const callArg = (mockLoader.mock.calls[0] as Parameters<LoadSingleLayer>)[2];
            expect(callArg.clustering).toBe(true);
            expect(callArg.maxClusterRadius).toBe(50);
            expect(callArg.disableClusteringAtZoom).toBe(10);
        });

        it("uses cached data when ThemeCache.get returns data and refreshes cache on success", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                geojsonLayers: [
                    { id: "l1", dataFile: "d.json", _layerDirectory: "dir", label: "L1" },
                ],
            });
            mockConfigGet.mockReturnValue("profiles");
            mockThemeCacheGet.mockResolvedValue({ cached: true });
            loaderSlot._loadSingleLayer = mockLoader;
            mockLoader.mockResolvedValue({ id: "layer" });
            await TA._loadLayerFromProfile("l1");
            expect(mockThemeCacheStore).toHaveBeenCalledWith("l1", "p1", { cached: true });
        });

        it("returns null and logs when loader throws", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                geojsonLayers: [
                    { id: "l1", dataFile: "d.json", _layerDirectory: "dir", label: "L1" },
                ],
            });
            mockConfigGet.mockReturnValue("profiles");
            loaderSlot._loadSingleLayer = mockLoader;
            mockLoader.mockRejectedValue(new Error("load failed"));
            const result = await TA._loadLayerFromProfile("l1");
            expect(result).toBeNull();
        });

        it("uses null profileId when activeProfile.id is undefined", async () => {
            mockGetActiveProfile.mockReturnValue({
                geojsonLayers: [
                    { id: "l1", dataFile: "d.json", _layerDirectory: "dir", label: "L1" },
                ],
            });
            mockConfigGet.mockReturnValue("profiles");
            // Return cached data so ThemeCache.store gets called (TTL refresh)
            mockThemeCacheGet.mockResolvedValue({ cached: true });
            loaderSlot._loadSingleLayer = mockLoader;
            mockLoader.mockResolvedValue({ id: "layer-data" });
            await TA._loadLayerFromProfile("l1");
            // profileId should be null because activeProfile has no .id
            expect(mockThemeCacheStore).toHaveBeenCalledWith("l1", null, expect.anything());
        });

        it("reads layers from profile.geojson.layers fallback", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p2",
                geojson: { layers: [{ id: "l2", dataFile: "d2.json", _layerDirectory: "dir2" }] },
            });
            mockConfigGet.mockReturnValue("profiles");
            mockThemeCacheGet.mockResolvedValue(null);
            loaderSlot._loadSingleLayer = mockLoader;
            mockLoader.mockResolvedValue({ id: "layer-data2" });
            const result = await TA._loadLayerFromProfile("l2");
            expect(result).not.toBeNull();
        });

        it("reads layers from profile.layers fallback", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p3",
                layers: [{ id: "l3", dataFile: "d3.json", _layerDirectory: "dir3" }],
            });
            mockConfigGet.mockReturnValue("profiles");
            mockThemeCacheGet.mockResolvedValue(null);
            loaderSlot._loadSingleLayer = mockLoader;
            mockLoader.mockResolvedValue({ id: "layer-data3" });
            const result = await TA._loadLayerFromProfile("l3");
            expect(result).not.toBeNull();
        });
    });

    // A layer whose data is written inline is off the default theme, so boot skips it,
    // and the theme that shows it is the only path that ever creates it. The engine
    // resolved addresses only: an inline layer resolved to nothing and its config waited
    // forever in the pending map, silently.
    describe("_loadLayerFromProfile — inline data (inlineData)", () => {
        const payload = { type: "FeatureCollection", features: [] };

        beforeEach(() => {
            loaderSlot._loadSingleLayer = mockLoader;
            mockLoader.mockResolvedValue({ id: "layer" });
            mockConfigGet.mockReturnValue("profiles");
        });

        it("loads a profile layer that declares inlineData and no address", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                layers: [{ id: "inline", _layerDirectory: "dir", inlineData: payload }],
            });
            const result = await TA._loadLayerFromProfile("inline");
            expect(result).toEqual({ id: "layer" });
            expect(mockLoader).toHaveBeenCalledTimes(1);
            const def = (mockLoader.mock.calls[0] as Parameters<LoadSingleLayer>)[2];
            expect(def._cachedData).toBe(payload);
            expect(def.url).toBeNull();
            // Handed over, not kept alongside: the stored definition must not retain it.
            expect("inlineData" in def).toBe(false);
        });

        it("never lets the theme cache stand in for, nor store, a host-held payload", async () => {
            mockThemeCacheGet.mockResolvedValue({ stale: true });
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                layers: [{ id: "inline", inlineData: payload }],
            });
            await TA._loadLayerFromProfile("inline");
            expect(mockThemeCacheGet).not.toHaveBeenCalled();
            expect(mockThemeCacheStore).not.toHaveBeenCalled();
            expect((mockLoader.mock.calls[0] as Parameters<LoadSingleLayer>)[2]._cachedData).toBe(
                payload
            );
        });

        it("warns, naming the layer, when a profile layer has no resolvable source", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                layers: [{ id: "sourceless", _layerDirectory: "dir" }],
            });
            expect(await TA._loadLayerFromProfile("sourceless")).toBeNull();
            expect(mockLoader).not.toHaveBeenCalled();
            const messages = vi.mocked(Log.warn).mock.calls.map((c) => String(c[0]));
            expect(messages.some((m) => m.includes('"sourceless"'))).toBe(true);
        });

        it("stays silent for a layer the profile does not declare (created later at runtime)", async () => {
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                layers: [{ id: "other", inlineData: payload }],
            });
            expect(await TA._loadLayerFromProfile("runtime-only")).toBeNull();
            expect(Log.warn).not.toHaveBeenCalled();
        });

        it("leaves an address-backed layer on its URL and its cache", async () => {
            mockThemeCacheGet.mockResolvedValue(null);
            mockGetActiveProfile.mockReturnValue({
                id: "p1",
                layers: [{ id: "remote", data: { dataUrl: "https://example.test/a.geojson" } }],
            });
            await TA._loadLayerFromProfile("remote");
            const def = (mockLoader.mock.calls[0] as Parameters<LoadSingleLayer>)[2];
            expect(def.url).toBe("https://example.test/a.geojson");
            expect(def._cachedData).toBeUndefined();
            expect(mockThemeCacheGet).toHaveBeenCalledWith("remote", "p1");
        });
    });
});
