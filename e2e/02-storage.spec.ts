// E2E: 02-storage — map + cache/offline UI (the critical offline-storage scenario).
// The offline panel is a function of the menu, opened by its button (`helpers/shell.ts`).

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { openPane } from "./helpers/shell.js";
import { scanPage, scanComponent } from "./helpers/axe-config.js";

/** The flag this spec lays on `window` when the app reports ready. */
type ReadyWin = Window & typeof globalThis & { __glAppReady?: boolean };

// Port 8767 (deploy-storage) is retired: storage ships in both gated variants now.
// ⚠️ This spec then targeted `deploy-addpoi`, "the closest neighbour of the
// old storage-only build". That variant no longer exists: `addpoi` merged
// into `editor`. The target becomes `deploy-full`, which carries editing AND
// `offline-ui` — so the editor's tool buttons now sit beside the offline
// function under test, which the note above named precisely as the
// difference. A change of VARIANT, not of port.
test.use({ baseURL: baseURL("full") });

test.describe("02-storage", () => {
    test("page loads and map is visible", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
    });

    test("page loads without critical JavaScript errors", async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (err) => errors.push(err.message));
        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
        const critical = errors.filter(
            (e) => !e.includes("favicon") && !e.includes("chrome-extension")
        );
        expect(critical).toHaveLength(0);
    });

    test("[a11y] storage page passes WCAG 2.2 AA axe scan", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
        const results = await scanPage(page);
        expect(results.violations).toEqual([]);
    });

    test("the menu function opens the styled offline panel", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
        await openPane(page, "offline-ui.cache");
        // The panel is mounted lazily and styled via bundled CSS: display must not be "none".
        const modal = page.locator("#gl-cache-panel");
        await expect(modal).toHaveCount(1, { timeout: 5000 });
        const display = await modal.evaluate((el) => getComputedStyle(el).display);
        expect(display).not.toBe("none");
    });

    // The page scan above runs with the panel CLOSED: none of its surfaces is in the DOM
    // it judges. The panel's primary button, its header and its action buttons wrote a
    // light text on the theme accent — 1.39:1 in the light theme — through every gate.
    // Scanned OPEN, in both themes: the dark header is a different background altogether.
    for (const theme of ["light", "dark"]) {
        test(`[a11y] the open offline panel passes the axe scan — ${theme} theme`, async ({
            page,
        }) => {
            // Captured BEFORE any page script: the event fires during the boot, and it is
            // the only milestone after the boot's last theme write — a class set earlier
            // is erased by `applyTheme`.
            await page.addInitScript(() => {
                document.addEventListener("geoleaf:app:ready", () => {
                    (window as ReadyWin).__glAppReady = true;
                });
            });
            await page.goto("/");
            await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
            await page.waitForFunction(() => (window as ReadyWin).__glAppReady === true, null, {
                timeout: 25000,
            });
            await page.evaluate((dark) => {
                document.body.classList.toggle("gl-theme-dark", dark);
                document.body.classList.toggle("gl-theme-light", !dark);
            }, theme === "dark");

            await openPane(page, "offline-ui.cache");
            await expect(page.locator("#gl-cache-panel")).toBeVisible({ timeout: 5000 });
            // The scan must have something to judge: a panel that mounted empty would
            // pass with no violation at all.
            await expect(page.locator("#gl-cache-panel .gl-btn--primary").first()).toBeVisible();

            const results = await scanComponent(page, "#gl-cache-panel");
            expect(results.violations).toEqual([]);
        });
    }
});
