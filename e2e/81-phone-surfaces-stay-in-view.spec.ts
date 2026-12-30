/**
 * 81 — ON A PHONE, WHAT THE NETWORK STATE SHOWS STAYS IN VIEW, AND SO DOES THE HEADER
 *
 * 🛑 THREE DEFECTS OF ONE CLASS, all measured on the deployed bundle before the fix, on a
 * phone-wide viewport:
 *
 * - two things shared the row at the top of the map, one half hidden under the other for as long
 *   as the network was down. The strip says it now, and the address search stands under it;
 * - the sync strip scrolls sideways with no visible scrollbar, and carried its two buttons with
 *   it: the action began at 330 px of a 375 px screen and ended at 444 px;
 * - the status row of the offline window does the same: its action ended at 453 px against a
 *   row that ends at 347 px — in each of the six languages.
 *
 * ⚠️ WHAT IS LOOKED AT: rectangles. A button is "in view" when its box is inside the box of the
 * strip that holds it; two surfaces "do not overlap" when their boxes do not intersect. Nothing
 * here reads a colour.
 *
 * ⚠️ THE LANGUAGE IS FORCED for the offline window: its row is the longest in French, by two
 * pixels over German — measured across the six. A shorter language would pass on a narrower
 * margin than the one a French user gets.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilLoaded } from "./helpers/boot.js";
import { openPane } from "./helpers/shell.js";

/** A box, in viewport pixels. */
interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

/** Reads the box of the first element matching `selector`, in viewport pixels. */
async function box(page: Page, selector: string): Promise<Box> {
    const rect = await page.locator(selector).first().boundingBox();
    if (!rect) throw new Error(`[81] ${selector} has no box — it is not rendered.`);
    return {
        left: rect.x,
        top: rect.y,
        right: rect.x + rect.width,
        bottom: rect.y + rect.height,
    };
}

/**
 * Reads a box once the element has finished moving: no transition left running on it.
 *
 * ⚠️ Two reads that agree are NOT that: taken before the transition has started, they agree
 * on the starting position. Measured — one run in three settled on the row above that way.
 * The element's own animations are the fact; two frames are let through first, so a
 * transition triggered by the style change just made has had the time to exist.
 */
async function settledBox(page: Page, selector: string): Promise<Box> {
    await page.evaluate(
        () =>
            new Promise<number>((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    );
    await page.waitForFunction(
        (sel) => document.querySelector(sel)?.getAnimations({ subtree: true }).length === 0,
        selector,
        { timeout: 5_000 }
    );
    return box(page, selector);
}

/** Whether two boxes do not intersect. */
const areApart = (a: Box, b: Box): boolean =>
    a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom;

test.describe("phone, core variant", () => {
    test.use({
        baseURL: baseURL("core"),
        serviceWorkers: "block",
        viewport: { width: 375, height: 812 },
        hasTouch: true,
    });

    test("offline, the state is said and the address search does not sit under it", async ({
        page,
        context,
    }) => {
        await bootMapUntilLoaded(page);
        await page
            .locator("#gl-loader")
            .waitFor({ state: "hidden", timeout: 10_000 })
            .catch(() => {});

        await context.setOffline(true);
        await page.evaluate(() => window.dispatchEvent(new Event("offline")));
        const strip = page.locator(".gl-sync-banner");
        await expect(strip).toHaveAttribute("data-network", "offline");
        await expect(page.locator(".gl-sync-banner__action")).toBeVisible({ timeout: 10_000 });
        // The strip pushes the search down by its height: both are read at rest.
        const field = await settledBox(page, ".gl-shell__map-fields .gl-geocoding-field");
        const said = await box(page, ".gl-sync-banner__net");
        expect(said.left, "the state starts on screen").toBeGreaterThanOrEqual(0);
        const whole = await box(page, ".gl-sync-banner");
        expect(
            areApart(whole, field),
            `strip ${JSON.stringify(whole)} intersects the search ${JSON.stringify(field)}`
        ).toBe(true);
    });

    // The title of the map shares the header with the buttons of the interface. A long one is cut:
    // it neither runs under them nor pushes them off the screen. The name is lengthened in the
    // page: how long a profile names itself is not the subject.
    for (const width of [320, 375]) {
        test(`the title stays clear of the header's buttons at ${width} px`, async ({ page }) => {
            await page.setViewportSize({ width, height: 812 });
            await bootMapUntilLoaded(page);
            const title = 'button[data-gl-function="shell.title"]';
            await page.locator(title).waitFor();
            await page.locator(`${title} .gl-shell__name`).evaluate((name) => {
                name.textContent = "A map whose name is far too long for a phone. ".repeat(3);
            });
            const name = await settledBox(page, title);
            const settings = await box(page, '[data-gl-function="shell.settings"]');
            const hide = await box(page, '[data-gl-function="shell.hide"]');
            expect(name.right - name.left, "the title keeps a readable width").toBeGreaterThan(90);
            for (const button of [settings, hide]) {
                expect(
                    areApart(name, button),
                    `title ${JSON.stringify(name)} runs over ${JSON.stringify(button)}`
                ).toBe(true);
                expect(button.right, "the button ends inside the screen").toBeLessThanOrEqual(
                    width
                );
            }

            // Its list, the maps of the profile, opens inside the screen too.
            await page.locator(title).click();
            const list = await settledBox(page, ".gl-shell__title .gl-shell__list");
            expect(list.left, "the list starts inside the screen").toBeGreaterThanOrEqual(0);
            expect(list.right, "the list ends inside the screen").toBeLessThanOrEqual(width);
            expect(list.bottom, "the list ends inside the screen").toBeLessThanOrEqual(812);
        });
    }

    test("the sync strip keeps its action and its close button on screen", async ({
        page,
        context,
    }) => {
        await bootMapUntilLoaded(page);
        // The strip shows itself once it has something to say: being offline is one.
        await context.setOffline(true);
        await page.evaluate(() => window.dispatchEvent(new Event("offline")));
        await expect(page.locator(".gl-sync-banner__action")).toBeVisible({ timeout: 10_000 });

        const strip = await box(page, ".gl-sync-banner");
        for (const selector of [".gl-sync-banner__action", ".gl-sync-banner__close"]) {
            const button = await box(page, selector);
            expect(button.left, `${selector} starts before the strip`).toBeGreaterThanOrEqual(
                strip.left
            );
            expect(button.right, `${selector} ends past the strip`).toBeLessThanOrEqual(
                strip.right
            );
        }
    });
});

test.describe("phone, full variant", () => {
    test.use({
        baseURL: baseURL("full"),
        serviceWorkers: "block",
        viewport: { width: 390, height: 844 },
        hasTouch: true,
    });

    test("the offline window keeps its sync action inside the status row", async ({ page }) => {
        await page.addInitScript(() => {
            try {
                localStorage.setItem("gl-lang", "fr");
            } catch {
                // Storage refused: the page falls back on its own language, and says so below.
            }
        });
        await bootMapUntilLoaded(page);
        await page
            .locator("#gl-loader")
            .waitFor({ state: "hidden", timeout: 10_000 })
            .catch(() => {});

        await openPane(page, "offline-ui.cache");
        await expect(page.locator(".gl-cache-sync-status__action")).toBeVisible({
            timeout: 15_000,
        });
        await expect(page.locator(".gl-cache-sync-status__action")).toHaveText("Synchroniser");

        const row = await box(page, ".gl-cache-sync-status");
        const action = await box(page, ".gl-cache-sync-status__action");
        expect(action.left, "the action starts before the row").toBeGreaterThanOrEqual(row.left);
        expect(action.right, "the action ends past the row").toBeLessThanOrEqual(row.right);
    });
});
