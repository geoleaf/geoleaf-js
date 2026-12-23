/**
 */

// Tests for GeoLeaf.Config module
// vi.mock() calls are hoisted before any require() — intercept the direct imports
// used by config-core.ts (_initSubModules, _applyConfig) which bypass global.GeoLeaf.*

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach,
    type Mock,
    type MockedObject,
} from "vitest";
import type {
    ConfigFacade,
    DataConfig,
    GeoLeafConfig,
} from "../../src/kernel/config/geoleaf-config/config-types.js";
import type { ConfigStore } from "../../src/kernel/config/storage.js";
import type { ProfileManager } from "../../src/kernel/config/profile.js";
import type { ConfigLoader } from "../../src/kernel/config/loader.js";
vi.mock("../../src/kernel/config/storage.js", () => ({
    ConfigStore: {
        init: vi.fn(),
        deepMerge: vi.fn((a, b) => Object.assign({}, a, b)),
        getAll: vi.fn().mockReturnValue({}),
        get: vi.fn(),
        set: vi.fn(),
        getSection: vi.fn(),
    },
}));
vi.mock("../../src/kernel/config/profile.js", () => ({
    ProfileManager: {
        init: vi.fn(),
        loadActiveProfileResources: vi.fn().mockResolvedValue({}),
        getActiveProfileId: vi.fn().mockReturnValue(null),
        getActiveProfile: vi.fn().mockReturnValue(null),
        getActiveProfileMapping: vi.fn().mockReturnValue(null),
        isProfilePoiMappingEnabled: vi.fn().mockReturnValue(true),
    },
}));
vi.mock("../../src/kernel/config/normalization.js", () => ({
    ConfigNormalizer: {},
}));
// config-loaders.ts imports ConfigLoader from loader.js
vi.mock("../../src/kernel/config/loader.js", () => ({
    ConfigLoader: {
        loadUrl: vi.fn().mockResolvedValue({}),
    },
}));

/** The slice of `globalThis.GeoLeaf` these tests set up and read. */
interface GeoLeafBridge {
    Log: { debug: Mock; info: Mock; warn: Mock; error: Mock; setLevel: Mock };
    Config?: ConfigFacade;
    _ConfigStorage?: MockedObject<typeof ConfigStore>;
    _ConfigProfile?: MockedObject<typeof ProfileManager>;
    _ConfigLoader?: MockedObject<typeof ConfigLoader>;
}

const G = global as { GeoLeaf?: GeoLeafBridge; fetch?: unknown };

/** The bridge once `beforeEach` has filled it in. */
const GL = () => G.GeoLeaf as Required<GeoLeafBridge>;

describe("GeoLeaf.Config", () => {
    let Config: ConfigFacade;

    beforeEach(async () => {
        G.fetch = vi.fn();

        // Only Log needs to be pre-set — modules call globalThis.GeoLeaf.Log.*
        G.GeoLeaf = {
            Log: {
                debug: vi.fn(),
                info: vi.fn(),
                warn: vi.fn(),
                error: vi.fn(),
                setLevel: vi.fn(),
            },
        };

        // Clear module cache, then load the wired Config helper
        // (replaces the former geoleaf.config.ts facade — removed in S2).
        // The helper is ESM but require() dragged it — and, transitively, the whole
        // built-in/config source subgraph — through Node's CJS loader, where coverage is
        // attributed to the wrong lines. It was the last consumer of the setup.js shims.
        vi.resetModules();
        await import("../_helpers/load-wired-config.js");
        Config = GL().Config;

        // Bridge global.GeoLeaf.* to the same vi.mock'd instances that
        // config-core/accessors/loaders use internally (direct imports).
        // This makes expect(GL()._ConfigStorage.get).toHaveBeenCalled()
        // work because it checks the same vi.fn() that the module called.
        const mStorage = await import("../../src/kernel/config/storage.js");
        const mProfile = await import("../../src/kernel/config/profile.js");
        const mLoader = await import("../../src/kernel/config/loader.js");
        GL()._ConfigStorage = vi.mocked(mStorage.ConfigStore);
        GL()._ConfigProfile = vi.mocked(mProfile.ProfileManager);
        GL()._ConfigLoader = vi.mocked(mLoader.ConfigLoader);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe("init()", () => {
        it("should initialize with inline config", async () => {
            const cfg: GeoLeafConfig = { map: { center: [48, 2] } };

            await Config.init({ config: cfg });

            expect(Config.isLoaded()).toBe(true);
            expect(Config.getSource()).toBe("inline");
        });

        it("should call onLoaded callback with inline config", async () => {
            const onLoaded = vi.fn();

            await Config.init({ config: {}, onLoaded });

            expect(onLoaded).toHaveBeenCalled();
        });

        it("should load config from URL", async () => {
            const mockConfig = { map: { zoom: 10 } };
            GL()._ConfigLoader.loadUrl.mockResolvedValue(mockConfig);

            await Config.init({ url: "/config.json" });

            expect(GL()._ConfigLoader.loadUrl).toHaveBeenCalledWith(
                "/config.json",
                expect.any(Object)
            );
        });

        it("should set profileId in config", async () => {
            await Config.init({ config: {}, profileId: "tourism" });

            expect((Config._config.data as DataConfig).activeProfile).toBe("tourism");
        });

        it("should initialize with empty config if no options", async () => {
            await Config.init({});

            expect(Config.isLoaded()).toBe(true);
        });

        it("should propagate an error raised during URL loading", async () => {
            GL()._ConfigLoader.loadUrl.mockRejectedValue(new Error("Load failed"));

            // 🔻 AMENDED on 19/08/2026 — `Config.loadUrl` no longer catches:
            // the failure climbs to the caller, who can finally attribute it.
            await expect(Config.init({ url: "/bad.json" })).rejects.toThrow("Load failed");

            expect(GL().Log.error).toHaveBeenCalled();
        });

        it("should handle onLoaded error gracefully", async () => {
            const onLoaded = vi.fn(() => {
                throw new Error("Callback error");
            });

            await Config.init({ config: {}, onLoaded });

            expect(GL().Log.error).toHaveBeenCalled();
        });
    });

    describe("loadUrl()", () => {
        it("should load and merge config from URL", async () => {
            const mockCfg = { ui: { theme: "dark" } };
            GL()._ConfigLoader.loadUrl.mockResolvedValue(mockCfg);

            await Config.loadUrl("/config.json");

            expect(GL()._ConfigStorage.deepMerge).toHaveBeenCalled();
        });

        it("should validate loaded config", async () => {
            GL()._ConfigLoader.loadUrl.mockResolvedValue({});

            await Config.loadUrl("/config.json");

            expect(Config.isLoaded()).toBe(true);
        });

        // 🔻 AMENDED on 19/08/2026 — returning the in-place configuration on
        // a failure was precisely what made a SUCCESS be read where nothing
        // had been loaded.
        it("should reject rather than hand back the configuration already in place", async () => {
            GL()._ConfigLoader.loadUrl.mockRejectedValue(new Error("fail"));
            Config._config = { existing: true } as never;

            await expect(Config.loadUrl("/bad.json")).rejects.toThrow("fail");

            // What was in place is not destroyed — it is simply no longer
            // returned as though it had just been loaded.
            expect((Config._config as { existing?: unknown }).existing).toBe(true);
        });

        it("should log error when loader fails", async () => {
            GL()._ConfigLoader.loadUrl.mockRejectedValue(new Error("Network error"));

            // 🔻 AMENDED on 19/08/2026 — the promise rejects; the cause stays logged.
            await Config.loadUrl("/config.json").catch(() => undefined);

            expect(GL().Log.error).toHaveBeenCalled();
        });
    });

    describe("get()", () => {
        it("should delegate to Storage.get", () => {
            GL()._ConfigStorage.get.mockReturnValue("value");

            Config.get("map.zoom");

            expect(GL()._ConfigStorage.get).toHaveBeenCalledWith("map.zoom", undefined);
        });

        it("should return default value if path not found", () => {
            GL()._ConfigStorage.get.mockReturnValue("default");

            const result = Config.get("missing", "default");

            expect(result).toBe("default");
        });
    });

    describe("set()", () => {
        it("should delegate to Storage.set", () => {
            Config.set("map.zoom", 15);

            expect(GL()._ConfigStorage.set).toHaveBeenCalledWith("map.zoom", 15);
        });

        it("should warn if Storage not available", () => {
            // Remove 'set' to simulate the storage-unavailable code path
            GL()._ConfigStorage.set = undefined as never;

            Config.set("key", "value");

            expect(GL().Log.warn).toHaveBeenCalled();
        });
    });

    describe("getAll()", () => {
        it("should delegate to Storage.getAll", () => {
            const mockConfig = { data: "test" };
            GL()._ConfigStorage.getAll.mockReturnValue(mockConfig as never);

            const result = Config.getAll();

            expect(result).toBe(mockConfig);
        });
    });

    describe("getSection()", () => {
        it("should delegate to Storage.getSection", () => {
            GL()._ConfigStorage.getSection.mockReturnValue({ center: [48, 2] });

            Config.getSection("map");

            expect(GL()._ConfigStorage.getSection).toHaveBeenCalledWith("map", undefined);
        });
    });

    describe("loadActiveProfileResources()", () => {
        it("should delegate to Profile.loadActiveProfileResources", async () => {
            await Config.loadActiveProfileResources();

            expect(GL()._ConfigProfile.loadActiveProfileResources).toHaveBeenCalled();
        });

        it("should reject if Profile module not available", async () => {
            GL()._ConfigProfile.loadActiveProfileResources.mockRejectedValue(
                new Error("Profile error")
            );

            await expect(Config.loadActiveProfileResources()).rejects.toThrow();
        });
    });

    describe("Profile API delegations", () => {
        it("getActiveProfileId should delegate", () => {
            GL()._ConfigProfile.getActiveProfileId.mockReturnValue("tourism");
            expect(Config.getActiveProfileId()).toBe("tourism");
        });

        it("getActiveProfile should delegate", () => {
            const profile = { name: "Test" };
            GL()._ConfigProfile.getActiveProfile.mockReturnValue(profile);
            expect(Config.getActiveProfile()).toBe(profile);
        });

        it("getActiveProfileMapping should delegate", () => {
            const mapping = { mapping: {} };
            GL()._ConfigProfile.getActiveProfileMapping.mockReturnValue(mapping);
            expect(Config.getActiveProfileMapping()).toBe(mapping);
        });

        it("isProfilePoiMappingEnabled should delegate", () => {
            GL()._ConfigProfile.isProfilePoiMappingEnabled.mockReturnValue(false);
            expect(Config.isProfilePoiMappingEnabled()).toBe(false);
        });
    });

    describe("isLoaded()", () => {
        it("should return false initially", () => {
            expect(Config.isLoaded()).toBe(false);
        });

        it("should return true after init", async () => {
            await Config.init({ config: {} });
            expect(Config.isLoaded()).toBe(true);
        });
    });

    describe("getSource()", () => {
        it("should return null initially", () => {
            expect(Config.getSource()).toBe(null);
        });

        it('should return "inline" for inline config', async () => {
            await Config.init({ config: {} });
            expect(Config.getSource()).toBe("inline");
        });
    });
});
