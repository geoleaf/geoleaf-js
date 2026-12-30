/**
 * 197 — WHAT CSS ALONE HOLDS: REACH, SIZE AND FOCUS
 *
 * No unit test sees a layout. Measured here in a real page: the skip link reaches the map, whose
 * arrow keys then answer; the controls that are drawn small are hit on 24 px; with the text at
 * 200 %, both buttons of the filter stay in its panel; the iOS install banner does not cover
 * them.
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";
import { openPane } from "./helpers/shell.js";
import type { Page } from "@playwright/test";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await armAppReadyWitness(page);
});

async function boot(page: Page): Promise<void> {
    await page.goto("/");
    await waitAppReadyWitness(page);
}

/** Whether every point 11.5 px from the center of the element, on both axes, hits it. */
function hitOn24(page: Page, selector: string): Promise<boolean> {
    return page
        .locator(`${selector}:visible`)
        .first()
        .evaluate((element) => {
            const box = element.getBoundingClientRect();
            const x = box.left + box.width / 2;
            const y = box.top + box.height / 2;
            return [
                [x - 11.5, y],
                [x + 11.5, y],
                [x, y - 11.5],
                [x, y + 11.5],
            ].every(([px = 0, py = 0]) => element.contains(document.elementFromPoint(px, py)));
        });
}

test.describe("grand écran", () => {
    test.use({ viewport: { width: 1600, height: 900 } });

    test("« Aller à la carte » y arrive, et les flèches la déplacent", async ({ page }) => {
        await boot(page);
        await page.locator(".gl-skip-link").focus();
        await page.keyboard.press("Enter");
        await expect(page.locator(".maplibregl-canvas")).toBeFocused();
        const outline = await page
            .locator(".maplibregl-canvas")
            .evaluate((canvas) => getComputedStyle(canvas).outlineWidth);
        // The ring of the interface, 3 px, drawn on the canvas like on any of its controls.
        expect(outline).toBe("3px");
        const lng = (): Promise<number> =>
            page.evaluate(
                () =>
                    (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap().getCenter().lng
            );
        const before = await lng();
        await page.keyboard.press("ArrowRight");
        await expect.poll(lng).not.toBe(before);
    });

    test("interrupteurs et étiquettes des couches : 24 px à toucher", async ({ page }) => {
        await boot(page);
        await openPane(page, "core.layers", "layers");
        await expect(page.locator(".gl-layer-manager__item-toggle:visible").first()).toBeVisible();
        // Polled: the panel slides in from outside the screen, and a loaded machine starts that
        // slide late — up to 430 ms measured, for a fixed wait of 500 ms.
        for (const toggle of [
            ".gl-layer-manager__item-toggle",
            ".gl-layer-manager__label-toggle",
        ]) {
            await expect.poll(() => hitOn24(page, toggle), { message: toggle }).toBe(true);
        }
    });

    test("texte à 200 % : les boutons du filtre restent dans leur panneau, ses curseurs gardent une course", async ({
        page,
    }) => {
        await boot(page);
        await page.evaluate(() => {
            document.documentElement.style.fontSize = "200%";
        });
        await openPane(page, "filter.panel", "filters");
        const panel = page.locator(".gl-filter-panel");
        await expect(panel).toBeVisible();
        await page.waitForTimeout(500);
        const outside = await panel.evaluate((root) => {
            const edge = root.getBoundingClientRect();
            return [...root.querySelectorAll(".gl-filter-panel__action")].filter((button) => {
                const box = button.getBoundingClientRect();
                return box.left < edge.left - 1 || box.right > edge.right + 1;
            }).length;
        });
        expect(outside).toBe(0);
        const widths = await panel
            .locator('input[type="range"]')
            .evaluateAll((sliders) => sliders.map((slider) => slider.clientWidth));
        expect(widths.length).toBeGreaterThan(0);
        expect(Math.min(...widths), "un curseur garde une course").toBeGreaterThan(100);
    });
});

test.describe("iPhone", () => {
    test.use({
        userAgent:
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
        viewport: { width: 390, height: 844 },
    });

    test("le bandeau d'installation passe sous le panneau du filtre", async ({ page }) => {
        await boot(page);
        await expect(page.locator("#gl-ios-install-banner")).toBeVisible({ timeout: 15_000 });
        await openPane(page, "filter.panel", "filters");
        const last = page.locator("#gl-filter-panel :is(button, summary, input):visible").last();
        await last.click({ timeout: 5_000 });
    });
});
