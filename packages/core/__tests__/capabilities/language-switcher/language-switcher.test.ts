/**
 * Unit tests — `language-switcher` capability.
 *
 * Covers in priority the TWO risks the CDC names as major:
 *   1. `initI18n()` runs before any `getLabel()` — a throwing `localStorage`
 *      access (private browsing) would break the whole boot;
 *   2. the URL's `?lang=` must stay PRIORITY over the saved preference,
 *      otherwise a shared link is no longer reproducible.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { CapabilityRegistry } = await import("../../../src/kernel/api/capability-registry.ts");
const { LANGUAGE_SWITCHER_CAPABILITY } =
    await import("../../../src/capabilities/language-switcher/language-switcher-capability.ts");
const { Config } = await import("../../../src/kernel/config/config-primitives.ts");
const { getLanguageSwitcherConfig, getOfferedLanguages } =
    await import("../../../src/capabilities/language-switcher/config.ts");
const { switchToLanguage } =
    await import("../../../src/capabilities/language-switcher/language-switch.ts");
const { initI18n, getActiveLang, LANG_STORAGE_KEY } =
    await import("../../../src/utils/i18n/i18n.ts");

/** Narrow a value the test relies on; throws, like the untyped access it replaces. */
function must<T>(value: T | null | undefined, what: string): T {
    if (value == null) throw new Error(`missing: ${what}`);
    return value;
}

const _originalGet = Config.get;
function stubConfig(cfg: Record<string, unknown>) {
    Config.get = <T>(path: string, def?: T): T => {
        const v = path
            .split(".")
            .reduce<unknown>((o, k) => (o as Record<string, unknown> | null | undefined)?.[k], cfg);
        return (v === undefined ? def : v) as T;
    };
}

/** Rewrites the query string initI18n / switchToLanguage see. */
function setSearch(search: string) {
    delete (window as { location?: unknown }).location;
    (window as { location: unknown }).location = {
        href: `https://example.test/${search}`,
        search,
    };
}

beforeEach(() => {
    document.body.innerHTML = "";
    localStorage.clear();
    setSearch("");
    CapabilityRegistry._reset();
});

afterEach(() => {
    vi.restoreAllMocks();
    if (_originalGet === undefined) delete (Config as { get?: unknown }).get;
    else Config.get = _originalGet;
});

describe("LANGUAGE_SWITCHER_CAPABILITY declaration", () => {
    it("has id 'language-switcher' and gates on modules.language-switcher.enabled", () => {
        expect(LANGUAGE_SWITCHER_CAPABILITY.id).toBe("language-switcher");
        expect(must(LANGUAGE_SWITCHER_CAPABILITY.gate, "gate").configPath).toBe(
            "modules.language-switcher.enabled"
        );
    });

    it("registers when absent but declares a user-facing default of OFF", () => {
        expect(must(LANGUAGE_SWITCHER_CAPABILITY.gate, "gate").enableWhenAbsent).toBe(true);
        expect(
            must(must(LANGUAGE_SWITCHER_CAPABILITY.configSchema, "configSchema").enabled, "enabled")
                .default
        ).toBe(false);
    });
});

describe("config", () => {
    it("defaults to disabled, every compiled language", () => {
        stubConfig({});
        const cfg = getLanguageSwitcherConfig();
        expect(cfg.enabled).toBe(false);
        // 6 = the dictionaries compiled into the kernel (`LANGS`, utils/i18n/i18n.ts).
        expect(getOfferedLanguages()).toHaveLength(6);
    });

    it("narrows the list to the configured codes", () => {
        stubConfig({ modules: { "language-switcher": { languages: ["fr", "en"] } } });
        expect(getOfferedLanguages().map((l) => l.code)).toEqual(["fr", "en"]);
    });

    it("ignores unknown codes rather than offering a dictionary-less language", () => {
        stubConfig({ modules: { "language-switcher": { languages: ["fr", "klingon"] } } });
        expect(getOfferedLanguages().map((l) => l.code)).toEqual(["fr"]);
    });

    it("falls back to the full list when the filter matches nothing (empty popover)", () => {
        stubConfig({ modules: { "language-switcher": { languages: ["klingon"] } } });
        // 6 = the dictionaries compiled into the kernel (`LANGS`, utils/i18n/i18n.ts).
        expect(getOfferedLanguages()).toHaveLength(6);
    });
});

describe("initI18n() — ordre de résolution (risque CDC n°2)", () => {
    it("le ?lang= de l'URL PRIME sur la préférence enregistrée", () => {
        // Otherwise a shared link would display the recipient's language, not the link's.
        localStorage.setItem(LANG_STORAGE_KEY, "de");
        setSearch("?lang=es");
        stubConfig({ ui: { language: "fr" } });
        initI18n();
        expect(getActiveLang()).toBe("es");
    });

    it("la préférence enregistrée prime sur ui.language", () => {
        localStorage.setItem(LANG_STORAGE_KEY, "de");
        stubConfig({ ui: { language: "fr" } });
        initI18n();
        expect(getActiveLang()).toBe("de");
    });

    it("ui.language s'applique sans URL ni préférence", () => {
        stubConfig({ ui: { language: "it" } });
        initI18n();
        expect(getActiveLang()).toBe("it");
    });

    it("un code inconnu retombe sur le français sans casser le boot", () => {
        localStorage.setItem(LANG_STORAGE_KEY, "klingon");
        stubConfig({});
        initI18n();
        expect(getActiveLang()).toBe("fr");
    });

    it("NE JETTE PAS quand localStorage est inaccessible (risque CDC n°1)", () => {
        // initI18n() runs before the first getLabel(): an exception here
        // would take the whole boot down.
        const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("SecurityError: localStorage is not available");
        });
        stubConfig({ ui: { language: "en" } });
        expect(() => initI18n()).not.toThrow();
        expect(getActiveLang()).toBe("en"); // repli silencieux sur ui.language
        spy.mockRestore();
    });
});

describe("switchToLanguage()", () => {
    let assigned: unknown;

    beforeEach(() => {
        assigned = null;
        setSearch("?a=1");
        Object.defineProperty(window.location, "href", {
            get: () => "https://example.test/?a=1",
            set: (v: unknown) => {
                assigned = v;
            },
            configurable: true,
        });
    });

    it("persiste le choix et recharge avec ?lang=", async () => {
        await switchToLanguage("en");
        expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe("en");
        expect(assigned).toContain("lang=en");
    });

    it("refuse un code forgé sans rien persister ni naviguer", async () => {
        await switchToLanguage("../../etc");
        expect(localStorage.getItem(LANG_STORAGE_KEY)).toBeNull();
        expect(assigned).toBeNull();
    });

    it("bascule quand même si localStorage est indisponible", async () => {
        const setItem = vi.fn(() => {
            throw new Error("QuotaExceededError");
        });
        vi.stubGlobal("localStorage", { getItem: () => null, setItem });
        await switchToLanguage("de");
        vi.unstubAllGlobals();
        expect(setItem).toHaveBeenCalled();
        expect(assigned).toContain("lang=de");
    });

    it("🛑 une langue qui ne se télécharge pas : ni rechargement, ni choix retenu, un message", async () => {
        const files = await import("../../../src/utils/i18n/lang-store.ts");
        const { CORE_LANGS } = await import("../../../src/lang/index.ts");
        const german = files.loadedLangs.get("core")!.get("de")!;
        files.loadedLangs.get("core")!.delete("de");
        const fetchFile = vi.spyOn(CORE_LANGS, "de").mockRejectedValue(new TypeError("offline"));
        const error = vi.fn();
        const { notifyPrimitive } = await import("../../../src/utils/notify/notify.primitive.ts");
        notifyPrimitive.registerRenderer(error);
        try {
            await switchToLanguage("de");
        } finally {
            notifyPrimitive.unregisterRenderer(error);
            files.loadedLangs.get("core")!.set("de", german);
        }
        expect(fetchFile).toHaveBeenCalledOnce();
        expect(assigned).toBeNull();
        expect(localStorage.getItem(LANG_STORAGE_KEY)).toBeNull();
        expect(error).toHaveBeenCalledWith(expect.stringContaining("needs a connection"), "error");
    });
});
