/**
 * 203 — ON A PHONE, A TOOL JUST STARTED HAS ALL ITS OPTIONS WITHIN REACH
 *
 * In landscape a phone is 360 px high, and what covered the options of the isochrones, of the
 * measure and of the editor left their first controls out of reach. Each one can be pressed, and
 * the map keeps the room to work on. On a 320 px screen the table's toolbar pushed every row off
 * the screen; and the options of a tool come right after its button for the keyboard, where a
 * window took 31 presses to enter.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { openPane, pressFunction, startTool, toolOptions } from "./helpers/shell.js";
import { bootMapUntilIdle } from "./helpers/boot.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const TOOLS = ["isochrone.tool", "measure.tool", "editor.draw"] as const;

/**
 * The options of the running tool that cannot be pressed: once brought into view — the pane
 * scrolls —, something else answers at their centre, or they are off the screen.
 */
const outOfReach = (page: Page) =>
    page.evaluate(() => {
        const options = [...document.querySelectorAll(".gl-shell__options button")];
        if (options.length === 0) return ["absent"];
        const found: string[] = [];
        for (const el of options) {
            // Not drawn now: a gesture that has nothing to act on yet.
            if (el.getClientRects().length === 0) continue;
            el.scrollIntoView({ behavior: "instant", block: "nearest", inline: "center" });
            const box = el.getBoundingClientRect();
            const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
            if (!top || !el.contains(top)) {
                found.push(`${el.textContent} sous ${top?.className ?? "le bord"}`);
            }
        }
        return found;
    });

for (const id of TOOLS) {
    test(`🛑 téléphone en paysage : chaque option de ${id} est à portée`, async ({
        page,
        context,
    }) => {
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
        await page.setViewportSize({ width: 863, height: 360 });
        await bootMapUntilIdle(page);
        const options = await startTool(page, id);
        await expect(options).toBeVisible();
        await expect.poll(() => outOfReach(page)).toEqual([]);
        // And the tool leaves the map to work on: more than half of the screen's height.
        const box = await page.locator("#geoleaf-map canvas.maplibregl-canvas").boundingBox();
        expect(box?.height ?? 0).toBeGreaterThan(180);
    });
}

test("🛑 320 px : une ligne entière du tableau est à l'écran", async ({ page, context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await page.setViewportSize({ width: 320, height: 640 });
    await bootMapUntilIdle(page);
    await openPane(page, "table.panel", "table");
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

test("🛑 les options d'un outil suivent son bouton au clavier, et Échap le rend", async ({
    page,
    context,
}) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await page.setViewportSize({ width: 1440, height: 900 });
    await bootMapUntilIdle(page);
    await pressFunction(page, "isochrone.tool");
    await expect(toolOptions(page).locator("button").first()).toBeVisible();
    // Stopped and started again, by the keyboard alone this time.
    const button = page.locator('button[data-gl-function="isochrone.tool"]:visible');
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(toolOptions(page)).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(toolOptions(page).locator("button").first()).toBeVisible();
    // The pane takes the focus, as every pane a button opens: its options come next.
    await expect(
        page.locator(".gl-shell__pane--left :focus, .gl-shell__pane--left:focus")
    ).toHaveCount(1);
    const focusInside = () =>
        page.evaluate(() => !!document.activeElement?.closest(".gl-shell__options"));
    for (let k = 0; k < 4 && !(await focusInside()); k++) await page.keyboard.press("Tab");
    expect(await focusInside()).toBe(true);
    await page.keyboard.press("Escape");
    await expect(toolOptions(page)).toBeHidden();
    await expect(button).toBeFocused();
});
