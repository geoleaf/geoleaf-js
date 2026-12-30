// E2E: 03-storage-poi — full variant (port 8768): storage + editor coexistence.
// NOTE: deploy-full ships Editor in place of AddPOI (build-deploy.cjs supersede),
// so this scenario validates that the menu offers the offline panel and the drawing tool, each
// opened by its own button.

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { openPane, startTool } from "./helpers/shell.js";
import { scanPage } from "./helpers/axe-config.js";

test.use({ baseURL: baseURL("full") });

test.describe("03-storage-poi", () => {
    test("page loads and map is visible", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
    });

    test("the menu offers the offline panel and the editor", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
        await openPane(page, "offline-ui.cache");
        await expect(page.locator("#gl-cache-panel")).toBeVisible({ timeout: 10000 });
        const options = await startTool(page, "editor.draw");
        await expect(options.getByRole("button").first()).toBeVisible({ timeout: 10000 });
    });

    test("[a11y] storage-poi page passes WCAG 2.2 AA axe scan", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
        const results = await scanPage(page);
        expect(results.violations).toEqual([]);
    });
});
