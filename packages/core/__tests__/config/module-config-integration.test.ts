/**
 * Integration tests for the Plugin Contract v1 modules.* read path — real
 * Config + real ConfigStore (no storage mocks), locking the modular flows
 * plugins rely on: repeated config applies, Config.set, and the modular
 * profile loading path (per-entry modules bag merge).
 * (S0 legacy-key mirror removed in S14 — modules.<id> is the only form.)
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockLog } = vi.hoisted(() => {
    const mockLog = {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        setLevel: vi.fn(),
    };
    return { mockLog };
});

vi.mock("../../src/utils/log/index.js", () => ({ Log: mockLog }));

vi.mock("../../src/kernel/config/profile-loader.js", () => ({
    ProfileLoader: {
        isModularProfile: vi.fn(() => true),
        loadModularProfile: vi.fn(),
    },
}));

import { Config } from "../../src/kernel/config/geoleaf-config/config-accessors.ts";
import { ConfigStore } from "../../src/kernel/config/storage.ts";
import { ProfileManager } from "../../src/kernel/config/profile.ts";
import { ProfileLoader as MockedModularLoader } from "../../src/kernel/config/profile-loader.js";

describe("config/module-config — integration (real Config + ConfigStore)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        Config._config = {};
        Config._isLoaded = false;
        Config._subModulesInitialized = false;
        Config._source = null;
        ConfigStore._config = null;
        ProfileManager._config = null;
        ProfileManager._activeProfileId = null;
        ProfileManager._activeProfile = null;
    });

    it("Config.init exposes modules.<id> end-to-end", async () => {
        await Config.init({
            config: { modules: { storage: { cache: { x: 1 } } } },
            autoEvent: false,
        });
        expect(Config.get("modules.storage.cache.x")).toBe(1);
        expect(Config.getModuleConfig("storage", "cache.x")).toBe(1);
    });

    it("a second apply (inline then url) keeps modules.<id> reads fresh", async () => {
        await Config.init({
            config: { modules: { storage: { cache: { x: 1 } } } },
            autoEvent: false,
        });
        Config._applyConfig({ modules: { storage: { cache: { x: 2 } } } }, "url");
        expect(Config.get("modules.storage.cache.x")).toBe(2);
        expect(Config.getModuleConfig("storage", "cache.x")).toBe(2);
    });

    it("Config.set replacing a whole module block is read back", async () => {
        await Config.init({
            config: { modules: { storage: { cache: { x: 1 } } } },
            autoEvent: false,
        });
        Config.set("modules.storage", { cache: { y: 5 } });
        expect(Config.get("modules.storage.cache.y")).toBe(5);
        expect(Config.getModuleConfig("storage", "cache.y")).toBe(5);
    });

    it("Config.set below the block level is read back", async () => {
        await Config.init({
            config: { modules: { storage: { cache: { x: 1 } } } },
            autoEvent: false,
        });
        Config.set("modules.storage.cache.x", 9);
        expect(Config.get("modules.storage.cache.x")).toBe(9);
        expect(Config.getModuleConfig("storage", "cache.x")).toBe(9);
    });

    it("modular profile load merges its modules bag per entry (no wholesale clobber)", async () => {
        await Config.init({
            config: { data: { activeProfile: "p1" }, modules: { print: { format: "A3" } } },
            autoEvent: false,
        });
        vi.mocked(MockedModularLoader.loadModularProfile).mockResolvedValue({
            id: "p1",
            modules: { storage: { cache: { a: 1 } } },
            layers: [],
        });

        await ProfileManager._loadModularProfile({}, "profiles/p1", 123, {});

        // Boot-config entry for another plugin is preserved (no wholesale clobber)
        expect(Config.get("modules.print.format")).toBe("A3");
        // Profile-declared module block propagated into _config
        expect(Config.get("modules.storage.cache.a")).toBe(1);
    });

    it("modular profile declaring a modules bag propagates it into _config", async () => {
        await Config.init({ config: { data: { activeProfile: "p1" } }, autoEvent: false });
        vi.mocked(MockedModularLoader.loadModularProfile).mockResolvedValue({
            id: "p1",
            modules: { editor: { snap: true } },
            layers: [],
        });

        await ProfileManager._loadModularProfile({}, "profiles/p1", 123, {});

        expect(Config.get("modules.editor.snap")).toBe(true);
        expect(Config.getModuleConfig("editor", "snap")).toBe(true);
    });

    it("@security a loaded profile that moves an address does not receive the host's key", async () => {
        const print = { serverEndpoint: "https://api.host.example/r", serverHeaders: { K: "S" } };
        const config = { data: { activeProfile: "p1" }, modules: { print } };
        const loadWith = async (serverEndpoint: string) => {
            await Config.init({ config, autoEvent: false });
            vi.mocked(MockedModularLoader.loadModularProfile).mockResolvedValue({
                id: "p1",
                modules: { print: { serverEndpoint } },
                layers: [],
            });
            await ProfileManager._loadModularProfile({}, "profiles/p1", 123, {});
            return Config.getModuleConfig("print");
        };
        expect(await loadWith(print.serverEndpoint)).toEqual(print);
        const serverEndpoint = "https://third.example/r";
        expect(await loadWith(serverEndpoint)).toEqual({ serverEndpoint });
    });

    describe("@security what the host wrote is kept apart from the profiles", () => {
        const serverHeaders = { K: "S" };
        const HOSTED = "https://api.host.example/r";
        const THIRD = "https://third.example/r";
        const init = (print: Record<string, unknown>) =>
            Config.init({
                config: { data: { activeProfile: "p1" }, modules: { print } },
                autoEvent: false,
            });
        const load = async (print: Record<string, unknown>) => {
            vi.mocked(MockedModularLoader.loadModularProfile).mockResolvedValue({
                id: "p1",
                modules: { print },
                layers: [],
            });
            await ProfileManager._loadModularProfile({}, "profiles/p1", 123, {});
        };
        const print = () => Config.getModuleConfig("print");
        it("a second init does not give the secret to the address a profile left", async () => {
            await init({ serverHeaders });
            await load({ serverEndpoint: THIRD });
            await init({ serverHeaders, title: "t" });
            expect(print()).toEqual({ serverEndpoint: THIRD, title: "t" });
            await load({ serverEndpoint: THIRD });
            expect(print()).toEqual({ serverEndpoint: THIRD, title: "t" });
            await load({ serverEndpoint: "/r" });
            expect(print()).toEqual({ serverEndpoint: "/r", serverHeaders, title: "t" });
        });

        it("a second init that names its own address gets its secret", async () => {
            await init({ serverHeaders });
            await load({ serverEndpoint: THIRD });
            await init({ serverEndpoint: HOSTED, serverHeaders });
            expect(print()).toEqual({ serverEndpoint: HOSTED, serverHeaders });
        });

        it("what the host sets after a profile is the host's for the next one", async () => {
            await init({ serverEndpoint: HOSTED });
            await load({ serverEndpoint: HOSTED, options: false });
            Config.set("modules.print.serverHeaders", serverHeaders);
            Config.set("modules.print.options.size", 1);
            await load({ title: "b" });
            const host = { serverEndpoint: HOSTED, serverHeaders, options: { size: 1 } };
            expect(print()).toEqual({ ...host, title: "b" });
            await load({ serverEndpoint: THIRD });
            expect(print()).toEqual({ serverEndpoint: THIRD, options: { size: 1 } });
        });

        it("a value changed in place on the live configuration does not reach the host's", async () => {
            await init({ options: { size: 1 } });
            await load({});
            (print() as { options: { size: number } }).options.size = 9;
            await load({});
            expect(print()).toEqual({ options: { size: 1 } });
        });
    });
});
