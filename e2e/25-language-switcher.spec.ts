// E2E — `language-switcher` capability.
//
// Browser-specific contribution:
//   • the choice is really drawn in the REAL settings, built by the real
//     boot — the menu, the declared function and the interface only meet there;
//   • the switch reloads the page AND the UI comes out translated: the
//     `?lang=` → `initI18n()` → labels-resolved-at-DOM-build chain can only
//     be played in real conditions;
//   • the URL's `?lang=` stays prioritary over the saved preference — the
//     property guaranteeing a shared link is reproducible.
//
// ⚠️ Opt-in: visible because `profiles/geoleaf.config.json` sets
// `modules.language-switcher.enabled: true`. Red after a config change →
// check that flag before the code.

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import type { Page } from "@playwright/test";
import type { EarlyCoreMapApi, EarlyWin } from "./helpers/page-api.js";
import { setting } from "./helpers/shell.js";

/** The members of `GeoLeaf` this suite reads, on a page that may not have booted. */
interface LangApi extends EarlyCoreMapApi {
    LanguageSwitcher?: { list?: () => { code: string }[] };
    I18n?: { getActiveLang?: () => string; getLabel?: (key: string) => string };
}

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** Drawn with the interface, by the boot module that comes after the languages. */
const SETTINGS = '[data-gl-function="shell.settings"]';

/** Opens the settings and returns the list of the languages. */
const languageList = async (page: Page) =>
    (await setting(page, "language-switcher.choice")).locator("select");

/**
 * Waits for the state this file USES — never a proxy, never a delay.
 *
 * ⚠️ The loaded map alone is an UPSTREAM proxy, not a "boot done". It is
 * created by the `core-map` module, whose DECLARED dependencies are
 * `["config"]` (`app/boot-modules/core-map.module.ts`); `initI18n()` is
 * called by the `shared` module (`app/boot-modules/shared.module.ts`), and
 * the settings button only exists once the interface is built by
 * `app/init-features.ts`, called by the `ui` module — the ONLY one
 * declaring `shared` among its dependencies
 * (`app/boot-modules/ui.module.ts`). Waiting for the map is thus waiting
 * for a step the graph places BEFORE everything read afterwards. The
 * `waitForTimeout(1200)` that followed was the only thing covering the gap: a
 * delay moves a window, it does not remove it, and MapLibre 6 moved them all
 * (the engine is a graph of 3 modules → two more serialised requests at every
 * boot).
 *
 * The button present in the DOM is the DOWNSTREAM state, and it is CAUSAL:
 * the interface is built by the `ui` module. Button present ⟹ `ui` started ⟹ `shared`
 * finished ⟹ `initI18n()` ran. Exactly the guarantee
 * `GeoLeaf.I18n.getActiveLang()` and `getLabel()` below demand: without
 * initialisation, `getActiveLang()` does NOT throw, it returns `"fr"`
 * (`utils/i18n/i18n.ts`) — a silent falsehood, the worst of symptoms.
 */
async function bootReady(page: Page) {
    await page.waitForFunction(
        (sel) => {
            const n = (window as EarlyWin<LangApi>).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            if (!(n && typeof n.loaded === "function" && n.loaded())) return false;
            return document.querySelector(sel) !== null;
        },
        SETTINGS,
        { timeout: 25000 }
    );
}

test.describe("language-switcher — sélecteur de langue", () => {
    test("le choix est présent et expose les langues compilées", async ({ page }) => {
        await page.goto("/");
        await bootReady(page);

        await expect(await languageList(page)).toBeVisible();

        const langs = await page.evaluate(
            () => (window as EarlyWin<LangApi>).GeoLeaf?.LanguageSwitcher?.list?.() ?? []
        );
        expect(langs.length).toBeGreaterThanOrEqual(2);
        expect(langs.map((l) => l.code)).toContain("en");
    });

    test("la liste marque la langue active", async ({ page }) => {
        await page.goto("/");
        await bootReady(page);

        const list = await languageList(page);
        expect(await list.locator("option").count()).toBeGreaterThan(1);
        const active = await page.evaluate(() =>
            (window as EarlyWin<LangApi>).GeoLeaf?.I18n?.getActiveLang?.()
        );
        await expect(list).toHaveValue(String(active));
    });

    test("changer de langue recharge et traduit l'interface", async ({ page }) => {
        // ⏱ The file's only test to boot TWICE, within the 60 s budget of
        // `playwright.config.js`. So the `load` event (every sub-resource)
        // is not awaited on each side only to then await the real state:
        // `bootReady` carries the guarantee, `load` only carried a bill. Same
        // gesture as `30-sync-cycle.spec.ts`, and what makes the margin
        // insensitive to the two serialised requests MapLibre 6 adds — here
        // counted twice, once per boot.
        await page.goto("/", { waitUntil: "domcontentloaded" });
        await bootReady(page);

        await (await languageList(page)).selectOption("en");

        await page.waitForURL(/lang=en/, { waitUntil: "domcontentloaded", timeout: 25000 });
        // ⚠️ The URL carrying `?lang=en` says NOTHING about the i18n state:
        // `initI18n()` reads it (`utils/i18n/i18n.ts`) at the `shared`
        // module, several boot steps later. The reload replays the WHOLE boot,
        // so this is where the window is widest — and `bootReady` is what
        // waits for the initialisation actually read below.
        await bootReady(page);

        expect(
            await page.evaluate(() =>
                (window as EarlyWin<LangApi>).GeoLeaf?.I18n?.getActiveLang?.()
            )
        ).toBe("en");

        // Proof the translation is APPLIED, not merely selected: a label of the
        // core's own catalogue, then the button that carries it.
        const label = await page.evaluate(
            () =>
                (window as EarlyWin<LangApi>).GeoLeaf?.I18n?.getLabel?.("ui.shell.settings") ?? null
        );
        expect(label).toBe("Settings");
        await expect(page.locator(SETTINGS)).toHaveAccessibleName("Settings");
    });

    test("le ?lang= de l'URL prime sur la préférence enregistrée", async ({ page }) => {
        // The property that makes a shared link reproducible: the recipient
        // sees the LINK's language, not their own.
        await page.addInitScript(() => {
            try {
                localStorage.setItem("gl-lang", "de");
            } catch (e) {
                void e;
            }
        });

        await page.goto("/?lang=es");
        await bootReady(page);

        expect(
            await page.evaluate(() =>
                (window as EarlyWin<LangApi>).GeoLeaf?.I18n?.getActiveLang?.()
            )
        ).toBe("es");
    });
});
