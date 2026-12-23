/**
 */
/* theme-loader */

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../src/utils/log/index.js", () => ({ Log: { debug: vi.fn(), warn: vi.fn() } }));
vi.mock("../../src/utils/general/fetch-helper.js", () => ({
    FetchHelper: {
        get: vi.fn(() => Promise.resolve({ themes: [{ id: "light", label: "Light" }] })),
    },
}));
import { ThemeLoader } from "../../src/kernel/themes/theme-loader.js";
import { FetchHelper } from "../../src/utils/general/fetch-helper.js";

/** The global slot the loader reads `Config` from. */
const G = globalThis as { GeoLeaf?: unknown };

/** First item of a list — throws, as the bare `[0]` read it replaces did, when there is none. */
function first<T>(items: readonly T[]): T {
    const item = items[0];
    if (item === undefined) throw new TypeError("expected at least one item");
    return item;
}

describe("themes/theme-loader", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        ThemeLoader.clearCache();
    });

    it("loadThemesConfig returns a Promise", () => {
        const p = ThemeLoader.loadThemesConfig("profile1");
        expect(p).toBeInstanceOf(Promise);
    });

    it("loadThemesConfig returns cached config on second call", async () => {
        const config = { themes: [{ id: "light", label: "Light" }] };
        vi.mocked(FetchHelper.get).mockResolvedValue(config);
        const first = await ThemeLoader.loadThemesConfig("p2");
        expect(first).toHaveProperty("themes");
        const second = await ThemeLoader.loadThemesConfig("p2");
        expect(second).toEqual(first);
        expect(FetchHelper.get).toHaveBeenCalledTimes(1);
    });

    it("_validateConfig throws for non-object config", () => {
        expect(() => ThemeLoader._validateConfig(null as never)).toThrow(
            "Invalid theme configuration"
        );
    });

    it("_validateConfig returns default config when themes missing", () => {
        const cfg = ThemeLoader._validateConfig({ config: {} });
        expect(Array.isArray(cfg.themes)).toBe(true);
        expect(cfg.themes.length).toBe(0);
    });

    it("_validateConfig filters out themes without id and normalizes defaultTheme", () => {
        const cfg = ThemeLoader._validateConfig({
            config: {},
            themes: [{ label: "no-id" }, { id: "ok", label: "OK" }],
            defaultTheme: "missing",
        });
        expect(cfg.themes.length).toBe(1);
        expect(first(cfg.themes).id).toBe("ok");
        expect(cfg.defaultTheme).toBe("ok");
    });

    it("clearCache removes cached entry for a profile", async () => {
        vi.mocked(FetchHelper.get).mockResolvedValue({ themes: [{ id: "light", label: "Light" }] });
        await ThemeLoader.loadThemesConfig("p3");
        ThemeLoader.clearCache("p3");
        const second = await ThemeLoader.loadThemesConfig("p3");
        expect(second).toHaveProperty("themes");
    });

    it("clearCache with no profileId clears all caches", async () => {
        vi.mocked(FetchHelper.get).mockResolvedValue({ themes: [{ id: "t1", label: "T1" }] });
        await ThemeLoader.loadThemesConfig("pa");
        await ThemeLoader.loadThemesConfig("pb");
        ThemeLoader.clearCache();
        vi.mocked(FetchHelper.get).mockClear();
        vi.mocked(FetchHelper.get).mockResolvedValue({ themes: [{ id: "t2", label: "T2" }] });
        const a = await ThemeLoader.loadThemesConfig("pa");
        const b = await ThemeLoader.loadThemesConfig("pb");
        expect(FetchHelper.get).toHaveBeenCalledTimes(2);
        expect(first(a.themes).id).toBe("t2");
        expect(first(b.themes).id).toBe("t2");
    });

    it("loadThemesConfig returns same promise when load already in progress", async () => {
        let resolveFirst: (value: unknown) => void = () => {};
        const firstPromise = new Promise((r) => {
            resolveFirst = r;
        });
        vi.mocked(FetchHelper.get).mockReturnValue(firstPromise);
        const p1 = ThemeLoader.loadThemesConfig("p-concurrent");
        const p2 = ThemeLoader.loadThemesConfig("p-concurrent");
        expect(p1).toBe(p2);
        resolveFirst({ themes: [{ id: "c", label: "C" }] });
        const result = await p1;
        expect(first(result.themes).id).toBe("c");
    });

    it("loadThemesConfig catch path on fetch failure", async () => {
        vi.mocked(FetchHelper.get).mockRejectedValue(new Error("network error"));
        await expect(ThemeLoader.loadThemesConfig("p-fail")).rejects.toThrow("network error");
    });

    it("_validateConfig with defaultTheme that does not exist uses first theme", () => {
        const cfg = ThemeLoader._validateConfig({
            themes: [{ id: "a" }, { id: "b" }],
            defaultTheme: "nonexistent",
        });
        expect(cfg.defaultTheme).toBe("a");
    });

    // 🛑 The GeoJSON loader and the boot reveal honoured the legacy `config.defautTheme`; this
    // loader ignored it and applied `themes[0]`. On a profile declaring only the legacy key, the
    // kernel loaded one theme's layers and `theme-engine` applied another.
    it("_validateConfig honours the legacy config.defautTheme, like every other reader", () => {
        const cfg = ThemeLoader._validateConfig({
            config: { defautTheme: "second" },
            themes: [{ id: "first" }, { id: "second" }],
        });
        expect(cfg.defaultTheme).toBe("second");
    });

    it("_validateConfig with no defaultTheme uses first theme", () => {
        const cfg = ThemeLoader._validateConfig({
            themes: [{ id: "first" }, { id: "second" }],
        });
        expect(cfg.defaultTheme).toBe("first");
    });

    it("_validateConfig uses theme.layers array when provided", () => {
        const cfg = ThemeLoader._validateConfig({
            themes: [{ id: "t1", layers: ["layer-a", "layer-b"] }],
        });
        expect(Array.isArray(first(cfg.themes).layers)).toBe(true);
        expect(first(cfg.themes).layers).toHaveLength(2);
    });

    it("_validateConfig falls back to empty layers array when layers is not an array", () => {
        const cfg = ThemeLoader._validateConfig({
            themes: [{ id: "t2", layers: "not-an-array" }],
        });
        expect(first(cfg.themes).layers).toEqual([]);
    });

    it("_validateConfig throws when all themes are invalid (empty after filter)", () => {
        expect(() =>
            ThemeLoader._validateConfig({
                themes: [null, undefined, false],
            })
        ).toThrow();
    });

    // The legacy file used to be asked under a hard-coded `profiles/`, whatever the configured
    // base: a profile served by another server had its themes looked up on the app's server.
    it("loadThemesConfig asks the legacy themes.json under the configured profilesBasePath", async () => {
        G.GeoLeaf = {
            Config: {
                get: (key: string) =>
                    key === "data.profilesBasePath" ? "https://cdn.test/geoleaf/" : undefined,
                getActiveProfile: () => null,
            },
        };
        try {
            vi.mocked(FetchHelper.get).mockResolvedValueOnce({ themes: [{ id: "light" }] });
            await ThemeLoader.loadThemesConfig("p-remote");
            expect(FetchHelper.get).toHaveBeenCalledWith(
                "https://cdn.test/geoleaf/p-remote/themes.json",
                expect.any(Object)
            );
        } finally {
            delete G.GeoLeaf;
        }
    });

    it("loadThemesConfig uses demo basePath when pathname includes /demo/", async () => {
        Object.defineProperty(window, "location", {
            value: { pathname: "/demo/index.html", search: "" },
            writable: true,
        });
        vi.mocked(FetchHelper.get).mockResolvedValueOnce({ themes: [{ id: "light" }] });
        await ThemeLoader.loadThemesConfig("p-demo");
        expect(FetchHelper.get).toHaveBeenCalledWith(
            expect.stringContaining("../profiles/p-demo/themes.json"),
            expect.any(Object)
        );
    });
    // 🛑 A load in flight when the cache is cleared must not write the cache behind the clear:
    // the next read asks again, it does not get what the cleared load brought.
    it("a load in flight when the cache is cleared does not repopulate it", async () => {
        let resolveOld: (value: unknown) => void = () => {};
        vi.mocked(FetchHelper.get).mockReturnValueOnce(new Promise((r) => (resolveOld = r)));
        const old = ThemeLoader.loadThemesConfig("p-race");
        ThemeLoader.clearCache("p-race");
        resolveOld({ themes: [{ id: "old", label: "Old" }] });
        await old;
        vi.mocked(FetchHelper.get).mockResolvedValueOnce({ themes: [{ id: "new", label: "New" }] });
        const next = await ThemeLoader.loadThemesConfig("p-race");
        expect(first(next.themes).id).toBe("new");
        expect(FetchHelper.get).toHaveBeenCalledTimes(2);
    });

    it("a load cleared while in flight does not drop the load that replaced it", async () => {
        let resolveOld: (value: unknown) => void = () => {};
        vi.mocked(FetchHelper.get).mockReturnValueOnce(new Promise((r) => (resolveOld = r)));
        const old = ThemeLoader.loadThemesConfig("p-race2");
        ThemeLoader.clearCache();
        let resolveNew: (value: unknown) => void = () => {};
        vi.mocked(FetchHelper.get).mockReturnValueOnce(new Promise((r) => (resolveNew = r)));
        const fresh = ThemeLoader.loadThemesConfig("p-race2");
        resolveOld({ themes: [{ id: "old" }] });
        await old;
        expect(ThemeLoader.loadThemesConfig("p-race2")).toBe(fresh);
        resolveNew({ themes: [{ id: "new" }] });
        expect(first((await fresh).themes).id).toBe("new");
    });

    // 🛑 Contract: a profile that declares `themes` gets NO request, even when what it declares is
    // invalid — the load rejects with the validation error instead of asking for themes.json.
    it("themes declared in the active profile but invalid: rejected, no request", async () => {
        const prev = G.GeoLeaf;
        G.GeoLeaf = {
            Config: { getActiveProfile: () => ({ id: "p-bad", themes: { themes: [{}] } }) },
        };
        try {
            await expect(ThemeLoader.loadThemesConfig("p-bad")).rejects.toThrow(
                "No valid theme found"
            );
            expect(FetchHelper.get).not.toHaveBeenCalled();
        } finally {
            G.GeoLeaf = prev;
        }
    });
});
