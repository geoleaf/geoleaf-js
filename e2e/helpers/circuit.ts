/**
 * The demonstration circuit, opened the way a visitor opens it: its theme, then a click on the
 * line. Shared by the specs of the elevation profile and of the journey without a network.
 */
import type { BrowserContext, Locator, Page } from "@playwright/test";
import { expect } from "./test.js";
import { hillDemTile } from "./dem-tile.js";
import type { CoreMapApi, StoredFeature, Win } from "./page-api.js";

/** The layer of the circuit, its theme and its name, as the profile of the spec writes them. */
export interface Circuit {
    layer: string;
    theme: string;
    title: string;
}

/** The members of `GeoLeaf` the circuit is shown through. */
interface CircuitApi extends CoreMapApi {
    ThemeSelector: { setTheme(theme: string): Promise<void> };
    Layers: { getFeatures?: (layer: string) => StoredFeature[] | undefined };
}

/** The hosts elevation is read from: the demonstration basemap's, then the plugin's fallback. */
export const isElevationTile = (url: string): boolean =>
    /elevation-tiles-prod|tiles\.mapterhorn\.com/.test(url);

/**
 * Answers the elevation tiles with the same hill.
 *
 * @param context The context.
 */
export async function serveElevationLocally(context: BrowserContext): Promise<void> {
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
 * @param page The page.
 * @param circuit The circuit of the profile the page booted.
 * @returns The line, as the layer holds it.
 */
export async function showCircuit(page: Page, circuit: Circuit): Promise<[number, number][]> {
    await page.evaluate(
        (theme) => (window as Win<CircuitApi>).GeoLeaf.ThemeSelector.setTheme(theme),
        circuit.theme
    );
    await page.waitForFunction(
        (layer) =>
            ((window as Win<CircuitApi>).GeoLeaf.Layers.getFeatures?.(layer)?.length ?? 0) > 0,
        circuit.layer,
        { timeout: 30_000 }
    );
    return page.evaluate((layer) => {
        const gl = (window as Win<CircuitApi>).GeoLeaf;
        const coordinates = gl.Layers.getFeatures?.(layer)?.[0]?.geometry.coordinates as [
            number,
            number,
        ][];
        gl.Core.getMap()
            .getNativeMap()
            .jumpTo({
                center: coordinates[Math.floor(coordinates.length / 2)],
                zoom: 15,
                pitch: 0,
                bearing: 0,
            });
        return coordinates;
    }, circuit.layer);
}

/**
 * Clicks the circuit until its card opens: it is drawn some frames after the jump.
 *
 * @param page The page.
 * @param circuit The circuit of the profile the page booted.
 * @param surface The card expected.
 */
export async function clickCircuit(
    page: Page,
    circuit: Circuit,
    surface = ".gl-fi-popup-ml"
): Promise<void> {
    const card = page.locator(surface);
    await expect(async () => {
        const box = await page.locator(".maplibregl-canvas").first().boundingBox();
        if (!box) throw new Error("no map");
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await expect(card).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 30_000 });
    await expect(card).toContainText(circuit.title);
}

/**
 * The button of a card.
 *
 * @param page The page.
 * @param action The action it carries.
 * @param card The card it is in.
 */
export const cardButton = (page: Page, action: string, card = ".gl-fi-popup-ml"): Locator =>
    page.locator(`${card} [data-gl-action-id="${action}"]`);
