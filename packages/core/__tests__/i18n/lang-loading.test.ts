/**
 * One language downloaded — on the REAL store: the shared setup hands every other suite the six
 * languages, so this one undoes it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.unmock("../../src/utils/i18n/lang-store.ts");
const mockConfigGet = vi.hoisted(() => vi.fn((_key: string, def?: unknown): unknown => def));
vi.mock("../../src/kernel/config/geoleaf-config/config-core.js", () => ({
    Config: { get: (key: string, def?: unknown) => mockConfigGet(key, def) },
}));

type I18n = typeof import("../../src/utils/i18n/i18n.js");
type Store = typeof import("../../src/utils/i18n/lang-store.js");
let i18n: I18n;
let store: Store;

/** The profile's `ui.language`, and its `labels`. */
function configure(language: string, labels: Record<string, string> = {}): void {
    mockConfigGet.mockImplementation((key: string, def?: unknown) => {
        if (key === "ui.language") return language;
        return key === "labels" ? labels : def;
    });
}

/** A plugin's files, counting what is asked for. */
function files(tables: Record<string, Record<string, string> | Error>) {
    const asked: string[] = [];
    const langs = Object.fromEntries(
        Object.entries(tables).map(([code, table]) => [
            code,
            async () => {
                asked.push(code);
                if (table instanceof Error) throw table;
                return { default: table };
            },
        ])
    );
    return { asked, langs };
}

beforeEach(async () => {
    vi.resetModules();
    localStorage.clear();
    configure("de");
    store = await import("../../src/utils/i18n/lang-store.js");
    i18n = await import("../../src/utils/i18n/i18n.js");
});

describe("loadLang()", () => {
    it("starts with no language file, and loads the one displayed, alone", async () => {
        expect(store.loadedLangs.size).toBe(0);
        expect(i18n.getLabel("aria.toolbar.fullscreen")).toBe("aria.toolbar.fullscreen");
        expect(await i18n.loadLang()).toBe(true);
        expect([...store.loadedLangs.get("core")!.keys()]).toEqual(["de"]);
        expect(i18n.getLabel("aria.toolbar.fullscreen")).not.toBe("aria.toolbar.fullscreen");
    });

    it("says a boot failure in the language displayed before any file is there", () => {
        expect(i18n.getLabel("boot.failure.title")).toMatch(/Start/);
        configure("fr");
        expect(i18n.getLabel("boot.failure.title")).toMatch(/démarrage/);
    });

    it("loads the language `beforeBoot` changed to, on the second call", async () => {
        await i18n.loadLang();
        configure("es");
        await i18n.loadLang();
        i18n.initI18n();
        expect(i18n.getActiveLang()).toBe("es");
        expect(i18n.getLabel("common.close")).toBe("Cerrar");
    });

    it.each(["constructor", "__proto__", "zz"])("reads French for the code %s", async (code) => {
        configure(code);
        expect(await i18n.loadLang()).toBe(true);
        expect(i18n.getActiveLang()).toBe("fr");
        expect(i18n.getLabel("common.close")).toBe("Fermer");
    });
});

describe("a language that does not download", () => {
    /** Cuts the core's files of these languages. */
    async function cut(...codes: string[]): Promise<void> {
        const { CORE_LANGS } = await import("../../src/lang/index.js");
        for (const code of codes) {
            vi.spyOn(CORE_LANGS, code).mockRejectedValue(new TypeError("offline"));
        }
    }

    it("gives way to French for the WHOLE page, which says so", async () => {
        await cut("de");
        const { asked, langs } = files({ fr: { "x.a": "A fr" }, de: { "x.a": "A de" } });
        await i18n.registerLang("x", langs);
        expect(await i18n.loadLang()).toBe(true);
        i18n.initI18n();
        expect(i18n.getActiveLang()).toBe("fr");
        expect(i18n.getLabel("common.close")).toBe("Fermer");
        expect(asked).toContain("fr");
        expect(i18n.getLabel("x.a")).toBe("A fr");
    });

    it("🛑 opens in the only language at hand, when French is not there either", async () => {
        await cut("de", "fr", "en", "es", "pt");
        const { langs } = files({
            fr: new Error("offline"),
            de: new Error("offline"),
            it: { "x.a": "A it" },
        });
        await i18n.registerLang("x", langs);
        expect(await i18n.loadLang()).toBe(true);
        i18n.initI18n();
        expect(i18n.getActiveLang()).toBe("it");
        expect(i18n.getLabel("common.close")).toBe("Chiudi");
        expect(i18n.getLabel("x.a")).toBe("A it");
    });

    it("fails only when no language arrives at all", async () => {
        await cut("fr", "en", "es", "pt", "it", "de");
        expect(await i18n.loadLang()).toBe(false);
        // The sentences of a failed start are embedded: still in the language wanted.
        expect(i18n.getLabel("boot.failure.title")).toMatch(/Start/);
    });

    it("prepareLang() says whether a language can be displayed, and changes nothing", async () => {
        await i18n.loadLang();
        i18n.initI18n();
        await cut("es");
        expect(await i18n.prepareLang("es")).toBe(false);
        expect(await i18n.prepareLang("it")).toBe(true);
        expect(i18n.getActiveLang()).toBe("de");
        // An alias is the language it stands for; a code unknown to the core is not refused.
        expect(await i18n.prepareLang("al")).toBe(true);
        expect(await i18n.prepareLang("zz")).toBe(true);
    });
});

describe("registerLang()", () => {
    it("before the boot, downloads nothing; the boot downloads one language", async () => {
        const { asked, langs } = files({ fr: { "x.a": "A fr" }, de: { "x.a": "A de" } });
        await i18n.registerLang("x", langs);
        expect(asked).toEqual([]);
        await i18n.loadLang();
        expect(asked).toEqual(["de"]);
        expect(i18n.getLabel("x.a")).toBe("A de");
    });

    it("after it, downloads at once, and the plugin's load waits for the labels", async () => {
        await i18n.loadLang();
        i18n.initI18n();
        const { PluginRegistry } = await import("../../src/kernel/api/plugin-registry.js");
        let arrive: () => void = () => undefined;
        const file = new Promise<{ default: Record<string, string> }>((resolve) => {
            arrive = () => resolve({ default: { "late.a": "Spät" } });
        });
        PluginRegistry.registerLazy("late", async () => {
            void i18n.registerLang("late", { fr: () => file, de: () => file });
            PluginRegistry.register("late", {});
        });
        let loaded = false;
        const load = PluginRegistry.load("late").then(() => (loaded = true));
        await new Promise((r) => setTimeout(r, 0));
        expect(PluginRegistry.isLoaded("late")).toBe(true);
        expect(loaded).toBe(false);
        // A second click meanwhile is held too, instead of drawing raw keys.
        expect(PluginRegistry.isLazyAvailable("late")).toBe(true);
        arrive();
        await load;
        expect(PluginRegistry.isLazyAvailable("late")).toBe(false);
        expect(i18n.getLabel("late.a")).toBe("Spät");
    });

    it("falls back to French when the file does not arrive, and tries again later", async () => {
        const lang: Record<string, Record<string, string> | Error> = {
            fr: { "x.a": "A fr" },
            de: new Error("offline"),
        };
        const { asked, langs } = files(lang);
        await i18n.registerLang("x", langs);
        expect(await i18n.loadLang()).toBe(true);
        expect(asked).toEqual(["de", "fr"]);
        expect(i18n.getLabel("x.a")).toBe("A fr");
        await i18n.loadLang();
        expect(asked).toEqual(["de", "fr", "de"]);
    });

    it("falls back to French for a plugin that has no file in the language", async () => {
        const { asked, langs } = files({ fr: { "x.a": "A fr" } });
        await i18n.registerLang("x", langs);
        await i18n.loadLang();
        expect(asked).toEqual(["fr"]);
        expect(i18n.getLabel("x.a")).toBe("A fr");
    });

    it("leaves a third-party plugin's registerDict as it was, core shared words included", async () => {
        i18n.registerDict("tiers", {
            fr: { "tiers.a": "Un", "tiers.b": "Deux" },
            de: { "tiers.a": "Eins" },
        });
        await i18n.loadLang();
        i18n.initI18n();
        expect(i18n.getLabel("tiers.a")).toBe("Eins");
        expect(i18n.getLabel("tiers.b")).toBe("Deux");
    });
});

describe("shared words", () => {
    it("a key without a text says the word it shares; a profile rewords one, or all", async () => {
        const { langs } = files({ fr: {}, de: {} });
        await i18n.registerLang("x", langs, {
            "x.close": "common.close",
            "x.other": "common.close",
        });
        await i18n.loadLang();
        expect(i18n.getLabel("x.close")).toBe("Schließen");
        configure("de", { "x.close": "Weg" });
        expect(i18n.getLabel("x.close")).toBe("Weg");
        expect(i18n.getLabel("x.other")).toBe("Schließen");
        configure("de", { "common.close": "Zu" });
        expect(i18n.getLabel("x.close")).toBe("Zu");
        expect(i18n.getLabel("aria.lightbox.close")).toBe("Zu");
    });

    it("a plugin cannot redirect a key of the core", async () => {
        await i18n.registerLang("x", files({ fr: {} }).langs, { "aria.lightbox.close": "x.evil" });
        await i18n.loadLang();
        expect(i18n.getLabel("aria.lightbox.close")).toBe("Schließen");
    });
});
