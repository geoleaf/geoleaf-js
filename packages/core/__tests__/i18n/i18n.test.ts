/**
 * Test suite: i18n module + lang files
 * 2026-03-13
 *
 * Coverage:
 *  - All 6 lang files contain every required key (including T5 new keys)
 *  - getLabel() default FR, fallback, interpolation
 *  - getLabel() language switching via initI18n()
 *  - getLabel() config label overrides
 *  - getLabel() unknown key falls back to key string
 */

import { describe, it, test, expect, vi, beforeEach, beforeAll, afterAll } from "vitest";

const mockConfigGet = vi.hoisted(() => vi.fn((_key: string, def?: unknown): unknown => def));
vi.mock("../../src/kernel/config/geoleaf-config/config-core.js", () => ({
    Config: { get: (...args: [string, unknown?]) => mockConfigGet(...args) },
}));

// ─────────────────────────────────────────────────────────────────────────────
// Keys that every lang file must provide (includes T5 additions)
// ─────────────────────────────────────────────────────────────────────────────
const REQUIRED_KEYS = [
    "toast.geoloc.position_found",
    "toast.geoloc.locating",
    "aria.toolbar.fullscreen",
    "aria.geoloc.toggle",
    "ui.proximity.point_placed",
    "ui.proximity.instruction_initial",
    // T5 new keys
    "ui.filter.activate",
    "ui.filter.disable",
    "ui.offline.badge",
    "ui.theme.select_placeholder",
    // pre-existing
    "ui.layer_manager.empty",
    "ui.filter_panel.apply",
    "ui.filter_panel.reset",
    "format.proximity.radius",
    "format.zoom.level",
    // labels that used to be hard-coded (filter panel, layer style warning)
    "toast.layer.style_missing",
    "ui.filter_panel.expand",
];

const LANG_CODES = ["fr", "en", "de", "es", "it", "pt"];

type I18nModule = typeof import("../../src/utils/i18n/i18n.ts");

// ─────────────────────────────────────────────────────────────────────────────
describe("lang-fr — typographie des guillemets", () => {
    // « followed by an ordinary space can be left alone at the end of a line: the iOS install
    // sheet showed a lone « with its words on the next line. French guillemets take a narrow
    // no-break space (U+202F) inside.
    it("aucun guillemet français suivi ou précédé d'une espace sécable", async () => {
        const dict = (await import("../../src/lang/lang-fr.js")).default;
        const bad = Object.entries(dict).filter(
            ([, v]) => typeof v === "string" && (v.includes("\u00ab ") || v.includes(" \u00bb"))
        );
        expect(bad.map(([k]) => k)).toEqual([]);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("lang files — key completeness", () => {
    // ── parametric: each lang file must have every required key ──────────────
    test.each(LANG_CODES)(
        "lang-%s exports all required keys as non-empty strings",
        async (code) => {
            const dict = (await import(/* @vite-ignore */ `../../src/lang/lang-${code}.js`))
                .default;
            expect(typeof dict).toBe("object");
            REQUIRED_KEYS.forEach((key) => {
                expect(typeof dict[key]).toBe("string");
                expect(dict[key].length).toBeGreaterThan(0);
            });
        }
    );

    // ── spot-checks for T5 new key values ────────────────────────────────────
    it("lang-fr: ui.layer_manager.empty is correct French (T4 fix)", async () => {
        const fr = (await import("../../src/lang/lang-fr.ts")).default;
        expect(fr["ui.layer_manager.empty"]).toBe("Aucune couche \u00e0 afficher.");
    });

    it("lang-en: ui.filter.activate is 'Activate'", async () => {
        const en = (await import("../../src/lang/lang-en.ts")).default;
        expect(en["ui.filter.activate"]).toBe("Activate");
    });

    it("lang-en: ui.filter.disable is 'Disable'", async () => {
        const en = (await import("../../src/lang/lang-en.ts")).default;
        expect(en["ui.filter.disable"]).toBe("Disable");
    });

    it("lang-en: ui.offline.badge contains 'Offline'", async () => {
        const en = (await import("../../src/lang/lang-en.ts")).default;
        expect(en["ui.offline.badge"]).toContain("Offline");
    });

    it("lang-en: ui.theme.select_placeholder is 'Select a theme...'", async () => {
        const en = (await import("../../src/lang/lang-en.ts")).default;
        expect(en["ui.theme.select_placeholder"]).toBe("Select a theme...");
    });

    it("lang-de: ui.filter.activate is 'Aktivieren'", async () => {
        const de = (await import("../../src/lang/lang-de.ts")).default;
        expect(de["ui.filter.activate"]).toBe("Aktivieren");
    });

    it("lang-fr: ui.offline.badge contains warning emoji", async () => {
        const fr = (await import("../../src/lang/lang-fr.ts")).default;
        expect(fr["ui.offline.badge"]).toContain("\u26a0");
    });

    it("lang-fr: ui.filter.activate is 'Activer'", async () => {
        const fr = (await import("../../src/lang/lang-fr.ts")).default;
        expect(fr["ui.filter.activate"]).toBe("Activer");
    });

    it("lang-fr: ui.filter.disable is 'D\u00e9sactiver'", async () => {
        const fr = (await import("../../src/lang/lang-fr.ts")).default;
        expect(fr["ui.filter.disable"]).toBe("D\u00e9sactiver");
    });

    // franglais guards: aria labels FR must not contain 'hide'/'layer'
    it("lang-fr: aria.layer.toggle is idiomatic French (no 'hide'/'layer' anglicism)", async () => {
        const fr = (await import("../../src/lang/lang-fr.ts")).default;
        expect(fr["aria.layer.toggle"]).toBe("Afficher / masquer la couche");
        expect(fr["aria.layer.toggle"]).not.toMatch(/hide|layer/i);
    });

    it("lang-fr: aria.labels.toggle is idiomatic French (no 'hide' anglicism)", async () => {
        const fr = (await import("../../src/lang/lang-fr.ts")).default;
        expect(fr["aria.labels.toggle"]).toBe("Afficher/masquer les \u00e9tiquettes");
        expect(fr["aria.labels.toggle"]).not.toMatch(/hide/i);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("getLabel() — default French", () => {
    let getLabel: I18nModule["getLabel"], initI18n: I18nModule["initI18n"];

    beforeAll(async () => {
        mockConfigGet.mockImplementation((_key, def) => def); // no language override → FR default
        ({ getLabel, initI18n } = await import("../../src/utils/i18n/i18n.ts"));
        initI18n();
    });

    it("returns French label for a known key", () => {
        expect(getLabel("toast.geoloc.position_found")).toBe("Position trouv\u00e9e");
    });

    it("returns the raw key for an unknown key (fallback)", () => {
        expect(getLabel("nonexistent.key.xyz")).toBe("nonexistent.key.xyz");
    });

    it("interpolates {0} in format.zoom.level", () => {
        expect(getLabel("format.zoom.level", "12")).toBe("Zoom : 12");
    });

    it("leaves {0} intact when no interpolation arg provided", () => {
        expect(getLabel("format.zoom.level")).toContain("{0}");
    });

    it("ui.filter.activate returns French 'Activer'", () => {
        expect(getLabel("ui.filter.activate")).toBe("Activer");
    });

    it("ui.filter.disable returns French 'D\u00e9sactiver'", () => {
        expect(getLabel("ui.filter.disable")).toBe("D\u00e9sactiver");
    });

    it("ui.offline.badge contains warning emoji", () => {
        expect(getLabel("ui.offline.badge")).toContain("\u26a0");
    });

    it("ui.theme.select_placeholder returns a non-empty string", () => {
        const val = getLabel("ui.theme.select_placeholder");
        expect(typeof val).toBe("string");
        expect(val.length).toBeGreaterThan(0);
    });

    it("ui.layer_manager.empty contains French text (no 'display' anglicism)", () => {
        const val = getLabel("ui.layer_manager.empty");
        expect(val).not.toContain("display");
        expect(val.length).toBeGreaterThan(0);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("getLabel() — language switching via initI18n()", () => {
    let getLabel: I18nModule["getLabel"], initI18n: I18nModule["initI18n"];

    beforeAll(async () => {
        ({ getLabel, initI18n } = await import("../../src/utils/i18n/i18n.ts"));
    });

    it("switches to English when Config returns 'en'", () => {
        mockConfigGet.mockImplementation((key, def) => (key === "ui.language" ? "en" : def));
        initI18n();
        expect(getLabel("toast.geoloc.position_found")).toBe("Position found");
        expect(getLabel("ui.filter.activate")).toBe("Activate");
        expect(getLabel("ui.filter.disable")).toBe("Disable");
    });

    it("switches to German when Config returns 'de'", () => {
        mockConfigGet.mockImplementation((key, def) => (key === "ui.language" ? "de" : def));
        initI18n();
        expect(getLabel("ui.filter.activate")).toBe("Aktivieren");
        expect(getLabel("ui.filter.disable")).toBe("Deaktivieren");
    });

    it("switches to Spanish when Config returns 'es'", () => {
        mockConfigGet.mockImplementation((key, def) => (key === "ui.language" ? "es" : def));
        initI18n();
        expect(getLabel("ui.filter.activate")).toBe("Activar");
        expect(getLabel("ui.filter.disable")).toBe("Desactivar");
    });

    it("falls back to French for unknown language code 'zz'", () => {
        mockConfigGet.mockImplementation((key, def) => (key === "ui.language" ? "zz" : def));
        initI18n();
        expect(getLabel("toast.geoloc.position_found")).toBe("Position trouv\u00e9e");
    });

    afterAll(() => {
        // Reset to FR default for isolation
        mockConfigGet.mockImplementation((_key, def) => def);
        initI18n();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("getCountLabel() — zero, one, several", () => {
    let mod: I18nModule;
    const use = (lang: string, labels: Record<string, string> = {}) => {
        mockConfigGet.mockImplementation((key, def) => {
            if (key === "ui.language") return lang;
            return key === "labels" ? labels : def;
        });
        mod.initI18n();
    };
    const theme = (count: number) =>
        mod.getCountLabel("toast.theme.applied", count, "T", String(count));

    beforeAll(async () => {
        mod = await import("../../src/utils/i18n/i18n.ts");
    });

    it.each([
        ["fr", "aucune couche visible", "1 couche visible", "2 couches visibles"],
        ["en", "no visible layers", "1 visible layer", "2 visible layers"],
        ["de", "keine sichtbare Ebene", "1 sichtbare Ebene", "2 sichtbare Ebenen"],
        ["es", "ninguna capa visible", "1 capa visible", "2 capas visibles"],
        ["it", "nessun livello visibile", "1 livello visibile", "2 livelli visibili"],
        ["pt", "nenhuma camada visível", "1 camada visível", "2 camadas visíveis"],
    ])("%s: the applied theme counts its layers in words that agree", (lang, zero, one, many) => {
        use(lang);
        expect(theme(0)).toContain(`(${zero})`);
        expect(theme(1)).toContain(`(${one})`);
        expect(theme(2)).toContain(`(${many})`);
    });

    it.each(["fr", "en", "de", "es", "it", "pt"])(
        "%s: every form of a counted label is in the dictionary",
        async (lang) => {
            const dict = (await import(/* @vite-ignore */ `../../src/lang/lang-${lang}.js`))
                .default;
            for (const key of [
                "toast.theme.applied_zero",
                "toast.theme.applied_one",
                "toast.layer.truncated.known_one",
                "toast.layer.truncated.unknown_one",
                "ui.sync.other_session_one",
            ])
                expect(dict[key], key).toBeTruthy();
        }
    );

    it("a label without a form for zero keeps the form for several", () => {
        use("fr");
        expect(mod.getCountLabel("ui.sync.other_session", 0, "0")).toBe(
            "0 attendent une autre session"
        );
    });

    it("a profile that rewords the label rewords every count, and may reword one alone", () => {
        use("fr", { "toast.theme.applied": "{0} : {1}" });
        expect([theme(0), theme(1), theme(2)]).toEqual(["T : 0", "T : 1", "T : 2"]);
        use("fr", { "toast.theme.applied": "{0} : {1}", "toast.theme.applied_one": "{0} seul" });
        expect([theme(1), theme(2)]).toEqual(["T seul", "T : 2"]);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("getLabel() — config label overrides", () => {
    let getLabel: I18nModule["getLabel"], initI18n: I18nModule["initI18n"];

    beforeAll(async () => {
        ({ getLabel, initI18n } = await import("../../src/utils/i18n/i18n.ts"));
    });

    it("config 'labels' override takes precedence over lang dict", () => {
        mockConfigGet.mockImplementation((key, def) => {
            if (key === "ui.language") return "fr";
            if (key === "labels") return { "ui.filter.activate": "Custom Activate" };
            return def;
        });
        initI18n();
        expect(getLabel("ui.filter.activate")).toBe("Custom Activate");
    });

    it("non-overridden key still returns lang dict value", () => {
        expect(getLabel("toast.geoloc.position_found")).toBe("Position trouv\u00e9e");
    });

    it("override can inject brand-new keys not in any lang file", () => {
        mockConfigGet.mockImplementation((key, def) => {
            if (key === "ui.language") return "en";
            if (key === "labels") return { "custom.brand.name": "My App" };
            return def;
        });
        initI18n();
        expect(getLabel("custom.brand.name")).toBe("My App");
        // Unknown key without override still falls back to raw key
        expect(getLabel("custom.other.missing")).toBe("custom.other.missing");
    });

    afterAll(() => {
        // Restore defaults
        mockConfigGet.mockImplementation((_key, def) => def);
        initI18n();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("getLabel() — 'al' alias (French shorthand for German)", () => {
    let getLabel: I18nModule["getLabel"], initI18n: I18nModule["initI18n"];

    beforeAll(async () => {
        ({ getLabel, initI18n } = await import("../../src/utils/i18n/i18n.ts"));
    });

    it("'al' resolves to the same labels as 'de'", () => {
        mockConfigGet.mockImplementation((key, def) => (key === "ui.language" ? "de" : def));
        initI18n();
        const labelDe = getLabel("ui.filter.activate");

        mockConfigGet.mockImplementation((key, def) => (key === "ui.language" ? "al" : def));
        initI18n();
        const labelAl = getLabel("ui.filter.activate");

        expect(labelAl).toBe(labelDe);
    });

    afterAll(() => {
        mockConfigGet.mockImplementation((_key, def) => def);
        initI18n();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("getLabel() — initI18n() resilience", () => {
    let getLabel: I18nModule["getLabel"], initI18n: I18nModule["initI18n"];

    beforeAll(async () => {
        mockConfigGet.mockImplementation((_key, def) => def);
        ({ getLabel, initI18n } = await import("../../src/utils/i18n/i18n.ts"));
    });

    it("initI18n() can be called multiple times without crashing", () => {
        expect(() => {
            initI18n();
            initI18n();
            initI18n();
        }).not.toThrow();
    });

    it("getLabel() still returns correct value after multiple initI18n() calls", () => {
        initI18n();
        initI18n();
        expect(getLabel("ui.filter.activate")).toBe("Activer");
    });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("getLabel() — multi-arg interpolation {0} and {1}", () => {
    let getLabel: I18nModule["getLabel"], initI18n: I18nModule["initI18n"];

    beforeAll(async () => {
        mockConfigGet.mockImplementation((key, def) => {
            if (key === "ui.language") return "en";
            if (key === "labels") return { "test.two_args": "Hello {0} and {1}!" };
            return def;
        });
        ({ getLabel, initI18n } = await import("../../src/utils/i18n/i18n.ts"));
        initI18n();
    });

    it("{0} and {1} are both substituted in order", () => {
        expect(getLabel("test.two_args", "Alice", "Bob")).toBe("Hello Alice and Bob!");
    });

    it("only {0} substituted when only one arg provided", () => {
        const result = getLabel("test.two_args", "Alice");
        expect(result).toBe("Hello Alice and {1}!");
    });

    afterAll(() => {
        mockConfigGet.mockImplementation((_key, def) => def);
        initI18n();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// RM-P2 #7 — `t(key, fallback)` seam mounted as GeoLeaf.I18n.t. Distinct from
// getLabel: 2nd arg is a fallback, not an interpolation value. Consumers
// (feature-info aria-labels) used to always fall back because `.t` was unmounted.
describe("t() — i18n seam (RM-P2 #7)", () => {
    let t: I18nModule["t"],
        initI18n: I18nModule["initI18n"],
        registerDict: I18nModule["registerDict"];

    beforeAll(async () => {
        mockConfigGet.mockImplementation((_key, def) => def); // FR default
        ({ t, initI18n, registerDict } = await import("../../src/utils/i18n/i18n.ts"));
        initI18n();
    });

    it("returns the provided fallback when the key is unresolved", () => {
        expect(t("no.such.key.rmp2", "Fallback")).toBe("Fallback");
    });

    it("returns the key itself when unresolved and no fallback is given", () => {
        expect(t("no.such.key.rmp2")).toBe("no.such.key.rmp2");
    });

    it("returns the resolved core label (ignoring the fallback) for a known key", () => {
        expect(t("toast.geoloc.position_found", "IGNORED")).toBe("Position trouvée");
    });

    it("resolves a key registered via a plugin dict — the seam now reads dicts", () => {
        registerDict("rmp2-test", { fr: { "aria.rmp2.close": "Fermer-RMP2" } });
        initI18n();
        expect(t("aria.rmp2.close", "fallback")).toBe("Fermer-RMP2");
    });

    afterAll(() => {
        mockConfigGet.mockImplementation((_key, def) => def);
        initI18n();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// `<html lang>` follows the RESOLVED language
//
// The deployed application shipped `<html lang="en">` hardcoded while
// serving six languages: the attribute was wrong for five profiles out of
// six, including the French default, and a screen reader announced French
// with English phonetics.
//
// The property guarded here is "a single source of truth": the attribute is
// written by the function that RESOLVES the language, so it cannot diverge
// from `?lang=`, the stored preference or `ui.language`. A test settling
// for "lang is no longer en" would pass on an implementation writing a
// constant — hence the successive switches.
// ─────────────────────────────────────────────────────────────────────────────
describe("initI18n() — <html lang> suit la langue résolue", () => {
    let initI18n: I18nModule["initI18n"], getActiveLang: I18nModule["getActiveLang"];

    beforeAll(async () => {
        ({ initI18n, getActiveLang } = await import("../../src/utils/i18n/i18n.ts"));
    });

    it("pose le français par défaut, pas la valeur écrite dans le HTML", () => {
        document.documentElement.lang = "en"; // the deliverable's starting value
        mockConfigGet.mockImplementation((_key, def) => def);
        initI18n();
        expect(document.documentElement.lang).toBe("fr");
    });

    it.each([
        ["en", "en"],
        ["de", "de"],
        ["es", "es"],
        ["it", "it"],
        ["pt", "pt"],
    ])("suit ui.language=%s", (configured, expected) => {
        mockConfigGet.mockImplementation((key, def) => (key === "ui.language" ? configured : def));
        initI18n();
        expect(document.documentElement.lang).toBe(expected);
    });

    // 🛑 The case justifying going through `getActiveLang()` rather than the
    // resolved code. `al` is a French shorthand for German that LANGS
    // accepts — but it is NOT a language subtag. Writing it into `lang=`
    // would produce an attribute no user agent can interpret, hence WORSE
    // than the hardcoded `en` being replaced.
    it("normalise l'alias 'al' vers la forme canonique 'de'", () => {
        mockConfigGet.mockImplementation((key, def) => (key === "ui.language" ? "al" : def));
        initI18n();
        expect(getActiveLang()).toBe("de");
        expect(document.documentElement.lang).toBe("de");
    });

    // An unknown language falls back on the French dictionary: the
    // attribute must follow the REALLY active dictionary, not the requested
    // code, otherwise it would announce a language the page does not display.
    it("retombe sur 'fr' quand le code demandé n'existe pas", () => {
        mockConfigGet.mockImplementation((key, def) => (key === "ui.language" ? "xx" : def));
        initI18n();
        expect(document.documentElement.lang).toBe("fr");
    });

    afterAll(() => {
        mockConfigGet.mockImplementation((_key, def) => def);
        initI18n();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// `ui.syncDocumentLang` — the opt-out
//
// `<html lang>` is a PAGE-WIDE attribute, and the map does not always own the
// page. Embedded in a host that sets it for its own session, a map mounted in
// a form rewrites the locale of everything around it.
//
// The property guarded here is that the opt-out suppresses the WRITE and
// nothing else: an implementation that also skipped the resolution would pass
// a test asserting only "lang did not change", so every case below asserts
// `getActiveLang()` as well. The default stays `true`, which is why the block
// above needed no edit — its mock returns the default for every key other
// than `ui.language`.
// ─────────────────────────────────────────────────────────────────────────────
describe("initI18n() — ui.syncDocumentLang", () => {
    let initI18n: I18nModule["initI18n"],
        getActiveLang: I18nModule["getActiveLang"],
        publishMapLang: I18nModule["publishMapLang"];

    beforeAll(async () => {
        ({ initI18n, getActiveLang, publishMapLang } =
            await import("../../src/utils/i18n/i18n.ts"));
    });

    it("n'écrit pas <html lang> quand la clé vaut false — mais résout la langue", () => {
        document.documentElement.lang = "en"; // the host's own value
        mockConfigGet.mockImplementation((key, def) => {
            if (key === "ui.syncDocumentLang") return false;
            if (key === "ui.language") return "de";
            return def;
        });
        initI18n();
        expect(document.documentElement.lang).toBe("en"); // untouched
        expect(getActiveLang()).toBe("de"); // resolution unaffected
    });

    it("écrit <html lang> quand la clé vaut true explicitement", () => {
        document.documentElement.lang = "en";
        mockConfigGet.mockImplementation((key, def) => {
            if (key === "ui.syncDocumentLang") return true;
            if (key === "ui.language") return "es";
            return def;
        });
        initI18n();
        expect(document.documentElement.lang).toBe("es");
    });

    // Embedded with the opt-out, nothing said the map's language: a German map in a French
    // page was read with French phonetics. The map's root carries it, whatever the opt-out —
    // that attribute is the map's own, unlike the page's.
    it("publishMapLang pose lang sur la racine de la carte, même quand <html lang> est laissé à l'hôte", () => {
        document.documentElement.lang = "fr";
        const root = document.createElement("div");
        mockConfigGet.mockImplementation((key, def) => {
            if (key === "ui.syncDocumentLang") return false;
            if (key === "ui.language") return "de";
            return def;
        });
        initI18n();
        publishMapLang(root);
        expect(root.getAttribute("lang")).toBe("de");
        expect(document.documentElement.lang).toBe("fr");
    });

    it("publishMapLang pose lang sur la racine de la carte quand la page suit aussi", () => {
        const root = document.createElement("div");
        mockConfigGet.mockImplementation((key, def) => (key === "ui.language" ? "it" : def));
        initI18n();
        publishMapLang(root);
        expect(root.getAttribute("lang")).toBe("it");
        expect(document.documentElement.lang).toBe("it");
    });

    afterAll(async () => {
        vi.resetModules();
        mockConfigGet.mockImplementation((_key, def) => def);
        const fresh = await import("../../src/utils/i18n/i18n.ts");
        fresh.initI18n();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Before the boot: the language RESOLVES, but is neither frozen nor published.
//
// A label can be asked for before the boot's `initI18n()`: by a module at
// import, by a plugin, or by a kernel module that initialises before `shared`.
// At that moment the configuration is incomplete. A host has not yet called
// `Config.set`, and the profile has not loaded. The first label used to freeze
// the language on those defaults for the rest of the page. It also wrote
// `<html lang>` with them, before any host could say `ui.syncDocumentLang: false`.
//
// Every case re-imports the module fresh, because `initI18n()` is the one-way
// door under test. The last case pins the other side of the contract: once the
// boot has resolved, nothing re-reads the configuration, and a language switch
// reloads the page.
// ─────────────────────────────────────────────────────────────────────────────
describe("avant le boot — la langue se résout en direct, sans figer ni publier", () => {
    /** @returns {Promise<typeof import("../../src/utils/i18n/i18n.ts")>} */
    const fresh = async () => {
        vi.resetModules();
        return import("../../src/utils/i18n/i18n.ts");
    };
    const configure = (values: Record<string, unknown>) =>
        mockConfigGet.mockImplementation((key, def) => (key in values ? values[key] : def));

    beforeEach(() => {
        document.documentElement.lang = "en-US"; // the host page's own value
        configure({});
    });

    it("getLabel() n'écrit jamais <html lang> avant initI18n() — même sans opt-out", async () => {
        const i18n = await fresh();
        i18n.getLabel("ui.layer_manager.title");
        expect(document.documentElement.lang).toBe("en-US");
    });

    it("la résolution suit ui.language d'un libellé au suivant", async () => {
        const i18n = await fresh();
        configure({ "ui.language": "en" });
        expect(i18n.getLabel("ui.layer_manager.title")).toBe("Layer manager");
        configure({ "ui.language": "es" });
        expect(i18n.getLabel("ui.layer_manager.title")).toBe("Gestor de capas");
    });

    it("un override `labels` posé entre deux libellés est lu", async () => {
        const i18n = await fresh();
        i18n.getLabel("ui.layer_manager.title");
        configure({ labels: { "ui.layer_manager.title": "Réseau" } });
        expect(i18n.getLabel("ui.layer_manager.title")).toBe("Réseau");
    });

    it("getActiveLang() suit la configuration en direct", async () => {
        const i18n = await fresh();
        configure({ "ui.language": "pt" });
        expect(i18n.getActiveLang()).toBe("pt");
        configure({ "ui.language": "al" });
        expect(i18n.getActiveLang()).toBe("de"); // the alias still resolves to its canonical code
    });

    it("un dictionnaire de plugin suit la langue en direct", async () => {
        const i18n = await fresh();
        i18n.registerDict("probe", { fr: { "probe.k": "fr" }, en: { "probe.k": "en" } });
        configure({ "ui.language": "en" });
        expect(i18n.getLabel("probe.k")).toBe("en");
    });

    it("initI18n() fige et publie : la configuration n'est plus relue après le boot", async () => {
        const i18n = await fresh();
        configure({ "ui.language": "en" });
        i18n.initI18n();
        expect(document.documentElement.lang).toBe("en"); // the boot is the one writer
        configure({ "ui.language": "es" });
        expect(i18n.getLabel("ui.layer_manager.title")).toBe("Layer manager");
        expect(i18n.getActiveLang()).toBe("en");
    });

    afterAll(async () => {
        configure({});
        (await fresh()).initI18n();
    });
});
