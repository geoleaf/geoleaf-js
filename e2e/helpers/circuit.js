// @ts-check
/**
 * The demonstration circuit, opened the way a visitor opens it: its theme, then a click on the
 * line. Shared by the specs of the elevation profile and of the journey without a network.
 */
import { expect } from "./test.js";
import { hillDemTile } from "./dem-tile.js";

/** The layer of the circuit, its theme and its name, as the demonstration profile writes them. */
export const CIRCUIT = { layer: "randonnees", theme: "tourisme", title: "Laguna de los Tres" };

/** The hosts elevation is read from: the demonstration basemap's, then the plugin's fallback. */
export const isElevationTile = (/** @type {string} */ url) =>
    /elevation-tiles-prod|tiles\.mapterhorn\.com/.test(url);

/**
 * Answers the elevation tiles with the same hill.
 *
 * @param {import("@playwright/test").BrowserContext} context The context.
 */
export async function serveElevationLocally(context) {
    const body = hillDemTile();
    await context.route(
        (url) => isElevationTile(url.href),
        (route) =>
            route.fulfill({
                contentType: "image/png",
                headers: { "access-control-allow-origin": "*" },
                body,
            })
    );
}

/**
 * Puts the circuit on the map, the camera on the middle of it.
 *
 * @param {import("@playwright/test").Page} page The page.
 * @returns {Promise<[number, number][]>} The line, as the layer holds it.
 */
export async function showCircuit(page) {
    await page.evaluate(
        (theme) => /** @type {any} */ (window).GeoLeaf.ThemeSelector.setTheme(theme),
        CIRCUIT.theme
    );
    await page.waitForFunction(
        (layer) => /** @type {any} */ (window).GeoLeaf.Layers.getFeatures?.(layer)?.length > 0,
        CIRCUIT.layer,
        { timeout: 30_000 }
    );
    return page.evaluate((layer) => {
        const gl = /** @type {any} */ (window).GeoLeaf;
        const { coordinates } = gl.Layers.getFeatures(layer)[0].geometry;
        gl.Core.getMap()
            .getNativeMap()
            .jumpTo({
                center: coordinates[Math.floor(coordinates.length / 2)],
                zoom: 15,
                pitch: 0,
                bearing: 0,
            });
        return coordinates;
    }, CIRCUIT.layer);
}

/**
 * Clicks the circuit until its card opens: it is drawn some frames after the jump.
 *
 * @param {import("@playwright/test").Page} page The page.
 * @param {string} [surface] The card expected.
 */
export async function clickCircuit(page, surface = ".gl-fi-popup-ml") {
    const card = page.locator(surface);
    await expect(async () => {
        const box = await page.locator(".maplibregl-canvas").first().boundingBox();
        if (!box) throw new Error("no map");
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await expect(card).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 30_000 });
    await expect(card).toContainText(CIRCUIT.title);
}

/**
 * The button of a card.
 *
 * @param {import("@playwright/test").Page} page The page.
 * @param {string} action The action it carries.
 * @param {string} [card] The card it is in.
 */
export const cardButton = (page, action, card = ".gl-fi-popup-ml") =>
    page.locator(`${card} [data-gl-action-id="${action}"]`);
