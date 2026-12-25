/**
 * 203 — ON A PHONE, A TOOL JUST OPENED IS IN FRONT, AND ITS CONTENT IS WITHIN REACH
 *
 * In landscape the bars of the top — search, themes — cover a third of a phone's height, and the
 * isochrone window, the measure menu and the editor's opened UNDER them: their first controls
 * could not be pressed. They open over the bars now, and give way to a panel opened at the
 * bottom. On a 320 px screen the table's toolbar pushed every row off the screen; and the
 * isochrone window took the keyboard 31 presses to enter.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilIdle } from "./helpers/boot.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const SURFACES = [
    { action: "isochrone", root: ".gl-isochrone" },
    { action: "measure", root: ".gl-measure-root" },
    { action: "editor", root: ".gl-editor-root" },
] as const;

/** The bars of the top of the map: the themes, and the address search. */
const BARS = "#gl-theme-primary-container, #gl-theme-secondary-container, [class*=geocoding]";

/** Presses a toolbar button, wherever this layout shows it. */
async function press(page: Page, action: string): Promise<void> {
    const button = page
        .locator(`[data-gl-toolbar-action="${action}"]`)
        .filter({ visible: true })
        .first();
    await button.scrollIntoViewIfNeeded();
    await button.click();
}

/**
 * The visible controls of a surface that something else covers at their centre. A control
 * scrolled out of its own list is not covered: it is asked only of those inside the surface.
 */
const covered = (page: Page, root: string) =>
    page.evaluate(
        ({ selector, bars }) => {
            const surface = document.querySelector(selector);
            if (!surface) return ["absent"];
            const found: string[] = [];
            for (const el of surface.querySelectorAll("button, input")) {
                const box = el.getBoundingClientRect();
                const x = box.x + box.width / 2;
                const y = box.y + box.height / 2;
                const top = document.elementFromPoint(x, y);
                if (!top || !box.width || surface.contains(top)) continue;
                if (top.closest(bars)) found.push(`${el.className} sous ${top.className}`);
            }
            return found;
        },
        { selector: root, bars: BARS }
    );

for (const { action, root } of SURFACES) {
    test(`🛑 téléphone en paysage : ${action} s'ouvre devant les barres du haut`, async ({
        page,
        context,
    }) => {
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
        await page.setViewportSize({ width: 863, height: 360 });
        await bootMapUntilIdle(page);
        await press(page, action);
        await expect(page.locator(root)).toBeVisible();
        await expect.poll(() => covered(page, root)).toEqual([]);
        const level = await page
            .locator(root)
            .evaluate((el) => Number(getComputedStyle(el).zIndex));
        const bars = await page.evaluate(
            (selector) =>
                Math.max(
                    ...[...document.querySelectorAll(selector)]
                        .map((el) => Number(getComputedStyle(el).zIndex))
                        .filter(Number.isFinite)
                ),
            BARS
        );
        expect(level).toBeGreaterThanOrEqual(bars);
    });
}

test("🛑 320 px : une ligne entière du tableau est à l'écran", async ({ page, context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await page.setViewportSize({ width: 320, height: 640 });
    await bootMapUntilIdle(page);
    await press(page, "table");
    const select = page.locator(".gl-table-panel__select");
    await expect(select).toBeVisible();
    await select.selectOption({ index: 1 });
    const row = page.locator(".gl-table-panel tbody tr").first();
    await expect(row).toBeVisible();
    await expect
        .poll(async () => {
            const box = await row.boundingBox();
            return box ? box.y + box.height : Infinity;
        })
        .toBeLessThanOrEqual(640);

    // And a search that finds nothing says so.
    await page.locator(".gl-table-panel__search-input").fill("aucune entité ne porte ce nom");
    await expect(page.locator(".gl-table-panel tfoot td")).toBeVisible();
});

test("🛑 la fenêtre d'isochrones prend le focus et le rend à son bouton", async ({
    page,
    context,
}) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await page.setViewportSize({ width: 1440, height: 900 });
    await bootMapUntilIdle(page);
    const button = page
        .locator('[data-gl-toolbar-action="isochrone"]')
        .filter({ visible: true })
        .first();
    await button.focus();
    await page.keyboard.press("Enter");
    const focusInside = () =>
        page.evaluate(() => !!document.activeElement?.closest(".gl-isochrone"));
    await expect.poll(focusInside).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.locator(".gl-isochrone__panel")).toBeHidden();
    await expect(button).toBeFocused();
});
