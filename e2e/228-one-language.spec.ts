// One language per page, in a real Chromium: six languages, one downloaded, kept offline, and a
// page that still opens when the language asked for does not arrive.
//
// The unit suites hold each rule alone. What only this spec sees is the built application: the
// names of the language files, what the network is asked for, and what the worker keeps.

import type { BrowserContext, Page } from "@playwright/test";

import { armAppReadyWitness, bootMap, waitAppReadyWitness } from "./helpers/boot.js";
import { baseURL } from "./helpers/base-url.js";
import { goOffline } from "./helpers/offline.js";
import type { EarlyCoreMapApi, EarlyWin } from "./helpers/page-api.js";
import { test, expect } from "./helpers/test.js";

const ORIGIN = baseURL("full");

/** The button of a plugin loaded on demand, in each language: `print.toolbar.button`. */
const PRINT: Readonly<Record<string, string>> = {
    fr: "Imprimer",
    en: "Print",
    es: "Imprimir",
    pt: "Imprimir",
    it: "Stampa",
    de: "Drucken",
};

/** A language file, as the builds name it; captures the code. */
const LANG_FILE = /[/.-]lang-([a-z]{2})-[^/]+\.js$/;

/** What this spec reads and calls on the page. */
interface LangApi extends EarlyCoreMapApi {
    I18n?: {
        getActiveLang(): string;
        getLabel(key: string): string;
        registerDict(name: string, langs: Record<string, Record<string, string>>): void;
    };
    LanguageSwitcher?: { switchTo(code: string): void };
}

/** The label of `key`, as the page reads it. */
function label(page: Page, key: string): Promise<string | undefined> {
    return page.evaluate((k) => (window as EarlyWin<LangApi>).GeoLeaf?.I18n?.getLabel(k), key);
}

/** Opens the application in `lang` and waits for its start to end. */
async function open(page: Page, lang: string): Promise<void> {
    await armAppReadyWitness(page);
    await page.goto(`${ORIGIN}/?lang=${lang}`, { waitUntil: "domcontentloaded" });
    await waitAppReadyWitness(page);
}

/** The languages of the files asked for, worker included. */
function recordLanguages(context: BrowserContext): Set<string> {
    const asked = new Set<string>();
    context.on("request", (request) => {
        const code = LANG_FILE.exec(new URL(request.url()).pathname)?.[1];
        if (code) asked.add(code);
    });
    return asked;
}

test.describe("une page, une langue", () => {
    test.use({ serviceWorkers: "block" });

    for (const [lang, print] of Object.entries(PRINT)) {
        test(`${lang} : un seul fichier par paquet, aucun nom resté à l'état de clé`, async ({
            page,
            context,
        }) => {
            const asked = recordLanguages(context);
            await open(page, lang);

            await expect(page.locator("html")).toHaveAttribute("lang", lang);
            expect(await label(page, "print.toolbar.button")).toBe(print);
            expect([...asked]).toEqual([lang]);

            // Every accessible name of the page, whatever drew it: a key is dotted, a name is not.
            const names = await page.evaluate(() =>
                [...document.querySelectorAll("[aria-label], [title], [placeholder]")].flatMap(
                    (el) =>
                        ["aria-label", "title", "placeholder"].flatMap(
                            (attr) => el.getAttribute(attr) ?? []
                        )
                )
            );
            expect(names.length).toBeGreaterThan(10);
            expect(names.filter((name) => /^[a-z][\w-]*(\.[\w-]+)+$/.test(name))).toEqual([]);
        });
    }

    test("un greffon tiers à l'ancien contrat est lu dans la langue de la page", async ({
        page,
    }) => {
        // As a third party does it: a script of its own, before the application's.
        await page.route("**/init.js*", async (route) => {
            const response = await route.fetch();
            const own = `window.GeoLeaf.I18n.registerDict("tiers", {
                fr: { "tiers.a": "Un", "tiers.b": "Deux" },
                de: { "tiers.a": "Eins" },
            });\n`;
            await route.fulfill({ response, body: own + (await response.text()) });
        });
        await open(page, "de");
        expect(await label(page, "tiers.a")).toBe("Eins");
        // Untranslated there: French, as before.
        expect(await label(page, "tiers.b")).toBe("Deux");
    });

    test("une langue qui ne se télécharge pas : la page s'ouvre en français, et le dit", async ({
        page,
    }) => {
        await page.route(/geoleaf-lang-de-[^/]+\.js/, (route) => route.abort());
        await open(page, "de");
        await expect(page.locator("html")).toHaveAttribute("lang", "fr");
        expect(await label(page, "print.toolbar.button")).toBe("Imprimer");
        await expect(page.locator(".maplibregl-canvas")).toBeVisible();
    });
});

test.describe("la langue hors ligne", () => {
    test.setTimeout(120_000);

    /** The languages the worker's caches hold. */
    const kept = (page: Page): Promise<string[]> =>
        page.evaluate(async (source) => {
            const codes = new Set<string>();
            for (const name of await caches.keys()) {
                for (const { url } of await (await caches.open(name)).keys()) {
                    const code = new RegExp(source).exec(new URL(url).pathname)?.[1];
                    if (code) codes.add(code);
                }
            }
            return [...codes];
        }, LANG_FILE.source);

    test("🛑 dès la première visite, la langue affichée est gardée, et elle seule", async ({
        page,
    }) => {
        await open(page, "es");
        // The page downloaded it before any worker held it: only the page's message puts it there.
        await expect.poll(() => kept(page), { timeout: 45_000 }).toEqual(["es"]);
    });

    test("🛑 sans réseau : changer de langue le dit, et un lien vers une autre langue s'ouvre", async ({
        page,
        context,
        request,
    }) => {
        const config = await request.get(`${ORIGIN}/profiles/geoleaf.config.json`);
        const cacheControl = config.headers()["cache-control"] ?? "";

        await open(page, "es");
        await expect.poll(() => kept(page), { timeout: 45_000 }).toEqual(["es"]);
        await page.reload({ waitUntil: "domcontentloaded" });
        await waitAppReadyWitness(page);
        await goOffline(context, page);

        const before = page.url();
        await page.evaluate(() =>
            (window as EarlyWin<LangApi>).GeoLeaf?.LanguageSwitcher?.switchTo("de")
        );
        await expect(
            page.locator(".gl-toast__message", {
                hasText: "Este idioma no está en este dispositivo",
            })
        ).toBeVisible();
        expect(page.url()).toBe(before);
        expect(await page.evaluate(() => localStorage.getItem("gl-lang"))).toBeNull();

        // The worker honours `no-store`: such a server leaves no profile to open offline (31).
        test.skip(cacheControl.includes("no-store"), `le serveur répond ${cacheControl}`);
        await page.goto(`${ORIGIN}/?lang=de`, { waitUntil: "domcontentloaded" });
        await bootMap(page);
        await expect(page.locator("html")).toHaveAttribute("lang", "es");
        expect(await label(page, "print.toolbar.button")).toBe("Imprimir");
    });
});
