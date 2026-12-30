/**
 * 231 — A PHONE HELD SIDEWAYS, AND THE INSTALL BANNER
 *
 * Three texts could not be read: the options of a running tool fell on the address field, the
 * list of maps opened with no name in it, and the install banner covered the zoom buttons while
 * the tabs or the status bar covered the banner.
 */
import type { Locator } from "@playwright/test";
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilLoaded } from "./helpers/boot.js";
import { startTool } from "./helpers/shell.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** Whether two elements share any area on the screen. */
async function overlap(one: Locator, two: Locator): Promise<boolean> {
    const [a, b] = [await one.boundingBox(), await two.boundingBox()];
    if (!a || !b) throw new Error("an element is not on the screen");
    const across = a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1;
    return across && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
}

test("sideways, the options of a tool leave the address field alone", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await bootMapUntilLoaded(page);
    const options = await startTool(page, "measure.tool");
    const field = page.locator(".gl-shell__map-fields");
    await expect(field).toBeVisible();
    expect(await overlap(options.getByRole("button").first(), field)).toBe(false);
});

test("sideways, the list of maps says their names", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await bootMapUntilLoaded(page);
    await page.locator('[data-gl-function="shell.title"]').click();
    const names = page.locator(".gl-shell__title .gl-shell__list .gl-shell__name");
    await expect(names.first()).toBeVisible();
    await expect(names.first()).not.toHaveText("");
});

test.describe("the install banner", () => {
    test.use({
        userAgent:
            "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    });
    for (const [width, height] of [
        [820, 1180],
        [390, 844],
        [844, 390],
    ] as const) {
        test(`covers no control at ${width} × ${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await bootMapUntilLoaded(page);
            const banner = page.locator("#gl-ios-install-banner");
            await expect(banner).toBeVisible();
            for (const control of ["zoom-in", "zoom-out"]) {
                const button = page.locator(`[data-gl-function="shell.${control}"]`);
                expect(await overlap(banner, button), control).toBe(false);
            }
            expect(await overlap(banner, page.locator(".gl-shell__status")), "credits").toBe(false);
            expect(await overlap(banner, page.locator(".gl-shell__nav")), "tabs").toBe(false);
        });
    }
});
