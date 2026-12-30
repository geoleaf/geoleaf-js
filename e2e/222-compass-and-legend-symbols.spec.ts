/**
 * 222 — THE COMPASS STAYS CLEAR OF WHAT STANDS ON THE MAP, AND A LEGEND SYMBOL CAN BE SEEN
 *
 * Two things only a drawn page can tell. The compass went under what the interface draws at the
 * top of the map: the address search of a phone, and any pane that opens. And a stylesheet
 * took off the outline the legend gives a point, which left a white disc on a white panel.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";
import { openPane, pressFunction } from "./helpers/shell.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await armAppReadyWitness(page);
});

/** Of nine points of the compass, those another element covers. */
function coveredPoints(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const compass = document.querySelector(".maplibregl-ctrl-top-right button");
        const box = compass?.getBoundingClientRect();
        if (!compass || !box?.width) throw new Error("aucune boussole à l'écran");
        const covered: string[] = [];
        for (const x of [0.15, 0.5, 0.85]) {
            for (const y of [0.15, 0.5, 0.85]) {
                const hit = document.elementFromPoint(
                    box.left + x * box.width,
                    box.top + y * box.height
                );
                if (!compass.contains(hit)) covered.push(hit?.className.toString() ?? "rien");
            }
        }
        return covered;
    });
}

for (const width of [1920, 1440, 1280, 1024, 412]) {
    test(`la boussole reste libre à ${width} px, volet fermé puis ouvert`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/");
        await waitAppReadyWitness(page);
        // Turned, the map shows its compass.
        await page.evaluate(() =>
            (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ bearing: 30 })
        );
        await expect(page.locator(".gl-map-compass")).toBeVisible();
        await expect.poll(() => coveredPoints(page), { message: "volets fermés" }).toEqual([]);
        await openPane(page, "legend.panel", "legend");
        await expect(page.locator(".gl-shell__pane--left")).toBeVisible();
        await expect.poll(() => coveredPoints(page), { message: "volet gauche" }).toEqual([]);
        // Beside the legend, which stays open where the window has room for both.
        await pressFunction(page, "table.panel");
        await expect(page.locator(".gl-shell__pane--bottom")).toBeVisible();
        await expect.poll(() => coveredPoints(page), { message: "volet du bas" }).toEqual([]);
    });
}

test("un point garde son contour dans la légende, un trait sombre se lit sur le panneau sombre", async ({
    page,
}) => {
    await page.goto("/");
    await waitAppReadyWitness(page);
    const seen = await page.evaluate(() => {
        // The panel's own classes, on symbols written as the legend writes them.
        const item = document.createElement("div");
        item.className = "gl-legend__symbol";
        item.innerHTML =
            '<div class="gl-legend__circle"></div>' +
            '<div class="gl-legend__line gl-legend__dark-line"></div>' +
            '<svg class="gl-legend__dark-line"><line x2="40"></line></svg>' +
            '<svg><line x2="40"></line></svg>';
        document.body.append(item);
        // Set as the legend does: the page's policy refuses a `style` written in the markup.
        const outlined = item.querySelector<HTMLElement>(".gl-legend__circle");
        if (outlined) outlined.style.border = "2px solid rgb(180, 83, 9)";
        const [disc, bar, dashes, pale] = [...item.children].map((el) => getComputedStyle(el));
        const read = () => [bar, dashes, pale].map((style) => style?.filter !== "none");
        document.body.classList.remove("gl-theme-dark");
        const light = read();
        document.body.classList.add("gl-theme-dark");
        return { border: disc?.borderTopWidth, light, dark: read() };
    });
    expect(seen).toEqual({
        border: "2px",
        light: [false, false, false],
        dark: [true, true, false],
    });
});
