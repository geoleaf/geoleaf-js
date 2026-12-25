// Witness — an application whose own files do not come says so, instead of a veil that turns.
//
// The failure screen of a boot is drawn by the library: it cannot speak when the library, or
// `init.js`, is what is missing. `apps/geoleaf-app/boot-guard.js` speaks then.
//
//   ① a bundle chunk in 404 → the message as soon as the page has loaded, with « Reload », in the
//      language asked for. Before: a veil turning forever, and no event.
//   ② `init.js` never answers → the message after the bounded delay.
//   ③ the boot starts late → the message leaves by itself and the map shows.
//   ④ files still land, slowly → nothing is said before twenty seconds without one.
//   ⑤ an optional plugin in 404 → nothing is said: the application starts.
//
// `serviceWorkers: 'block'` — the PWA worker of `deploy-core` would escape `page.route`.

import type { Page } from "@playwright/test";

import { baseURL } from "./helpers/base-url.js";
import { expect, test } from "./helpers/test.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const VEIL = "#gl-loader";
const message = (page: Page) => page.locator(`${VEIL} [role="alertdialog"]`);

test.describe("210 — les fichiers de l'application manquent", () => {
    test("un morceau du bundle absent : message, bouton, langue demandée", async ({ page }) => {
        await page.route("**/dist/chunks/geoleaf-bundle-esm-entry*", (route) =>
            route.fulfill({ status: 404, body: "" })
        );
        await page.goto("/?lang=de");
        const dialog = message(page);
        await expect(dialog).toBeVisible({ timeout: 15_000 });
        await expect(dialog).toContainText("Der Start ist fehlgeschlagen");
        await expect(dialog.getByRole("button", { name: "Neu laden" })).toBeFocused();
    });

    test("init.js muet : message après le délai, retiré quand le démarrage arrive", async ({
        page,
    }) => {
        await page.clock.install();
        let release = (): void => undefined;
        const held = new Promise<void>((resolve) => {
            release = resolve;
        });
        await page.route("**/init.js*", async (route) => {
            await held;
            await route.continue();
        });
        // The page's load waits for init.js: only its document is awaited here.
        await page.goto("/", { waitUntil: "commit" });
        await expect(page.locator(VEIL)).toBeAttached();
        await page.waitForTimeout(1_000);
        await expect(message(page)).toHaveCount(0);
        await page.clock.fastForward(21_000);
        await expect(message(page)).toContainText("Le démarrage a échoué");

        release();
        await expect(message(page)).toHaveCount(0, { timeout: 20_000 });
        await expect(page.locator(VEIL)).toHaveAttribute("data-gl-boot", "started");
    });

    test("une ligne très lente : tant que des fichiers arrivent, rien n'est annoncé", async ({
        page,
    }) => {
        await page.clock.install();
        await page.route("**/init.js*", () => new Promise<void>(() => undefined));
        await page.goto("/", { waitUntil: "commit" });
        await expect(page.locator(VEIL)).toBeAttached();
        await page.waitForTimeout(1_000);
        await page.clock.fastForward(15_000);
        const landed = page.waitForResponse("**/manifest.json?arrival");
        await page.evaluate(() => void fetch("manifest.json?arrival"));
        await landed;
        await page.waitForTimeout(300);
        await page.clock.fastForward(15_000);
        await expect(message(page)).toHaveCount(0);
        // Nothing lands any more: the wait ends.
        await page.clock.fastForward(6_000);
        await expect(message(page)).toContainText("Le démarrage a échoué");
    });

    test("un greffon facultatif absent : rien n'est annoncé, la carte s'ouvre", async ({
        page,
    }) => {
        await page.route("**/dist/geoleaf-routing.plugin.js*", (route) =>
            route.fulfill({ status: 404, body: "" })
        );
        await page.goto("/");
        await expect(page.locator(VEIL)).toBeHidden({ timeout: 45_000 });
        await expect(page.locator("#gl-boot-guard-title")).toHaveCount(0);
    });
});
