// The application shell: what the page itself owes a keyboard and screen-reader user before any
// component does — a way past the controls to the map, a page title and a level-one heading that
// say which map this is, a named main landmark, and a filter button named in the page's language.
//
// WHY. Every component was made accessible on its own, and the page around them still shipped a
// static `<title>`, no `<h1>` outside `<noscript>`, no skip link and an English filter button
// under `<html lang="fr">`. None of that is a component's defect, so no component spec sees it.
//
// The profile title is read from the page (`Config.getActiveProfile()`), never written here:
// the shell's contract is to follow the profile, whichever one the deploy serves.

import { test, expect } from "./helpers/test.js";
import type { Page } from "@playwright/test";
import { baseURL } from "./helpers/base-url.js";
import { installSignals } from "./helpers/mount.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import type { Win } from "./helpers/page-api.js";

/** The one member the title is read from. */
interface ConfigApi {
    Config: { getActiveProfile(): { displayLabel?: unknown; label?: unknown } | null };
}

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
});

async function boot(page: Page, path = "/"): Promise<void> {
    await installSignals(page);
    await armAppReadyWitness(page);
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
}

function profileTitle(page: Page): Promise<string | null> {
    return page.evaluate(() => {
        const p = (window as Win<ConfigApi>).GeoLeaf.Config.getActiveProfile() ?? {};
        for (const v of [p.displayLabel, p.label]) {
            if (typeof v === "string" && v.trim() !== "") return v.trim();
        }
        return null;
    });
}

test.describe("[a11y] application shell", () => {
    test("the first Tab reaches a visible skip link, and Enter lands on the map", async ({
        page,
    }) => {
        await boot(page);
        await page.locator("body").focus();
        await page.keyboard.press("Tab");
        const skip = page.getByRole("link", { name: /carte/i });
        await expect(skip, "the first Tab stop is the skip link").toBeFocused();

        // Visible while focused: a skip link only a screen reader can see fails 2.4.7 for the
        // sighted keyboard user it is first meant for.
        const box = await skip.boundingBox();
        expect(box, "the focused skip link is drawn").not.toBeNull();
        expect(box?.width ?? 0).toBeGreaterThan(20);
        expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);

        await page.keyboard.press("Enter");
        const map = page.locator("#geoleaf-map");
        await expect
            .poll(() => map.evaluate((el) => el.contains(document.activeElement)))
            .toBe(true);
    });

    test("one level-one heading and a named main, both the profile's title", async ({ page }) => {
        await boot(page);
        const title = await profileTitle(page);
        expect(title, "the served profile declares a title").not.toBeNull();

        const headings = page.getByRole("heading", { level: 1 });
        await expect(headings).toHaveCount(1);
        await expect(headings).toHaveAccessibleName(String(title));
        await expect(page.getByRole("main")).toHaveAccessibleName(String(title));
        await expect(page).toHaveTitle(new RegExp(`^${String(title)}\\b`));
    });

    test("shell labels follow the page language", async ({ page }) => {
        // The filter toggle is read by ATTRIBUTE: the filter's own stylesheet hides it in every
        // layout of the shipped app (the toolbar icon supersedes it), so it has no accessible
        // name to ask the tree for. It is still the host's button, shown by an integrator whose
        // page has no toolbar — and there it must speak the page's language.
        const toggle = page.locator("#gl-filter-toggle");
        await boot(page);
        await expect(toggle).toHaveAttribute("aria-label", "Filtres");

        await boot(page, "/?lang=en");
        await expect(page.locator("html")).toHaveAttribute("lang", "en");
        await expect(toggle).toHaveAttribute("aria-label", "Filters");
        await expect(toggle).toHaveAttribute("title", "Filters");
        await expect(page.locator(".gl-skip-link")).toHaveText("Skip to map");
    });

    test("the map's root says the map's language, and each language name says its own", async ({
        page,
    }) => {
        await boot(page, "/?lang=en");
        // The root carries it whatever `ui.syncDocumentLang` — embedded with the opt-out, it is
        // the only element that can say it (the opt-out itself is unit-tested in i18n.test.ts).
        await expect(page.locator("#geoleaf-map")).toHaveAttribute("lang", "en");

        // An endonym read in the page's language is mispronounced: « Deutsch » with English
        // phonetics. Each name carries its own `lang` (3.1.2).
        // Two copies exist (desktop and mobile toolbar); the visible one is clicked.
        await page.locator(".gl-rp-lang-btn:visible").first().click();
        const names = page.locator(".gl-lang-popover__name");
        await expect(names.first()).toBeVisible();
        const pairs = await names.evaluateAll((els) =>
            els.map((el) => [el.textContent?.trim(), el.getAttribute("lang")])
        );
        expect(pairs.length).toBeGreaterThan(1);
        for (const [name, lang] of pairs) {
            expect(lang, `« ${name} » carries a lang`).toMatch(/^[a-z]{2}$/);
        }
        expect(pairs).toContainEqual(["Deutsch", "de"]);
    });
});
