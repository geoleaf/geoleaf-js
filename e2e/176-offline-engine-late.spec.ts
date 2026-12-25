/**
 * The Export tab when the offline engine is expected and its file does not arrive.
 *
 * The engine is a module of its own, asked for at boot. On a stalled network the tab waited for
 * it without an end: no count, no message. It now says that offline storage is not available
 * after a bounded wait — and reads the queue by itself if the engine arrives after all.
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { bootPage, installSignals } from "./helpers/mount.js";

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
});

test("the engine's file stalls: said after a bounded wait, then the queue is read", async ({
    page,
}) => {
    let release = () => {};
    const arrived = new Promise<void>((resolve) => (release = resolve));
    let held = 0;
    await page.route("**/geoleaf-offline-engine-entry-*.js*", async (route) => {
        held += 1;
        await arrived;
        await route.continue();
    });
    await installSignals(page);
    await armAppReadyWitness(page);
    await bootPage(page);
    await waitAppReadyWitness(page);
    expect(held, "the engine's file was asked for, and held").toBeGreaterThan(0);

    await page
        .locator('[data-gl-toolbar-action="offline-ui"]')
        .filter({ visible: true })
        .first()
        .click();
    const dialog = page.getByRole("dialog").filter({ has: page.getByRole("tablist") });
    await dialog.getByRole("tab", { name: /export/i }).click();
    const stats = dialog.locator(".gl-cache-export__stats");
    await expect(stats).toBeVisible();
    await expect(stats.getByRole("status")).toBeVisible({ timeout: 10_000 });
    await expect(stats.locator(".gl-cache-export__stats-count")).toHaveCount(0);

    release();
    await expect(stats.locator(".gl-cache-export__stats-count")).toHaveText("0", {
        timeout: 15_000,
    });
    await expect(stats.getByRole("status")).toHaveCount(0);
});
