/**
 * 243 — AN OBJECT OF ANOTHER MAP IS FOUND BY ITS NAME, AND CHOOSING IT OPENS THAT MAP.
 *
 * The search box reads the layers the map holds. An object of a map never opened was in none of
 * them: it was not found, and nothing said that it was one map away. A built profile now names
 * the objects of every map in one file, asked for at the first search.
 *
 * What only a browser gives: the file the real build wrote, the real box, the real theme change,
 * and the camera — framed once, on the object, by a map that has a view of its own.
 *
 * ⚠️ WHAT THIS SPEC DOES NOT SEE. Off-network the other maps are not proposed, since nothing says
 * they could be opened: unit-tested, not played here.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, EarlyWin, LayersApi, ThemeSelectorApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    defaultTheme,
    layerFeatures,
    layerWith,
    rewriteBundle,
    themeShowing,
    titleOf,
    visibleLayerIds,
} from "./helpers/reference-profile.js";

// Wide enough for the pane of the results to take its room from the map: the case where a place was
// framed beside the middle.
test.use({ baseURL: baseURL("core"), viewport: { width: 1440, height: 900 } });
test.setTimeout(120_000);

type Api = LayersApi & CoreMapApi & ThemeSelectorApi;

/** A searched layer the starting map does not show, and the first map that shows it. */
const LAYER = layerWith(
    {
        geometry: "polyline",
        localFile: true,
        atBoot: false,
        where: (layer) => layer.searchable !== undefined,
    },
    "une couche de lignes cherchée, lue d'un fichier local, absente du thème d'ouverture"
);
const MAP = themeShowing(LAYER.id);
const [FEATURE] = layerFeatures(LAYER);
if (!FEATURE) throw new Error(`la couche « ${LAYER.id} » n'a aucun objet`);
const NAME = titleOf(LAYER, FEATURE);
const INDEX = "**/search-index.json*";
const ADDRESS = "Une adresse";

const input = (page: Page) => page.locator(".gl-geocoding-field__input");
const results = (page: Page) => page.locator(".gl-geocoding-result-item");

/** Every position of a line, whether it is in one piece or several. */
function linePositions(coordinates: unknown): [number, number][] {
    if (!Array.isArray(coordinates)) return [];
    if (typeof coordinates[0] === "number") return [coordinates as [number, number]];
    return coordinates.flatMap(linePositions);
}

/** Lists the layers before an address service that always has one answer. */
async function openMap(context: BrowserContext, page: Page): Promise<void> {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await context.route("https://nominatim.openstreetmap.org/**", (route) =>
        route.fulfill({
            json: {
                type: "FeatureCollection",
                features: [
                    {
                        type: "Feature",
                        geometry: { type: "Point", coordinates: [20, 10] },
                        properties: { geocoding: { label: ADDRESS } },
                    },
                ],
            },
        })
    );
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.modules = bundle.modules ?? {};
        bundle.modules["geocoding"] = {
            ...bundle.modules["geocoding"],
            provider: ["layers", "nominatim"],
        };
    });
    await page.goto("/");
    await expect(input(page)).toBeVisible({ timeout: 60_000 });
    await page.waitForFunction(
        (id) => (window as EarlyWin<Partial<Api>>).GeoLeaf?.ThemeSelector?.getCurrentTheme() === id,
        defaultTheme().id,
        { timeout: 60_000 }
    );
    expect(witness.served).toBeGreaterThan(0);
}

test("its name finds it from another map, which choosing it opens, on it", async ({
    page,
    context,
}) => {
    expect(visibleLayerIds(defaultTheme())).not.toContain(LAYER.id);
    const asked: string[] = [];
    context.on("request", (request) => {
        // The worker's own fetch answers the page's: one request of the page, seen twice.
        if (request.serviceWorker()) return;
        if (request.url().includes("search-index.json")) asked.push(request.url());
    });
    await openMap(context, page);
    expect(asked, "the index is not part of the boot").toEqual([]);

    await input(page).pressSequentially(NAME);
    const first = results(page).first();
    await expect(first).toContainText(NAME, { timeout: 15_000 });
    await expect(first, "the result says which map it is on").toContainText(MAP.label);
    await expect(results(page).filter({ hasText: ADDRESS })).toHaveCount(1);
    expect(asked).toHaveLength(1);

    await first.click();
    await page.waitForFunction(
        ({ theme, layer }) => {
            const gl = (window as Win<Api>).GeoLeaf;
            return (
                gl.ThemeSelector.getCurrentTheme() === theme && gl.Layers.getFeatureCount(layer) > 0
            );
        },
        { theme: MAP.id, layer: LAYER.id },
        { timeout: 30_000 }
    );

    // Framed on the object and not on the map's own view: all of it is in sight, close, and in the
    // middle although the pane of the results closed in the same gesture.
    const lngs = linePositions(FEATURE.geometry?.coordinates).map(([lng]) => lng);
    const box = { west: Math.min(...lngs), east: Math.max(...lngs) };
    await expect
        .poll(
            () =>
                page.evaluate(({ west, east }) => {
                    const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                    const { width } = map.getCanvas().getBoundingClientRect();
                    const [left, right] = [map.project([west, 0]).x, map.project([east, 0]).x];
                    const isClose = left > 0 && right < width && right - left > width / 20;
                    const isCentred = Math.abs((left + right) / 2 - width / 2) < width / 20;
                    // Judged at rest: on its way, the object crosses the middle whatever follows.
                    return { isClose, isCentred, isStill: !map.isMoving() };
                }, box),
            { timeout: 15_000 }
        )
        .toEqual({ isClose: true, isCentred: true, isStill: true });
});

test("without the index, the address service still answers", async ({ page, context }) => {
    await openMap(context, page);
    await context.route(INDEX, (route) => route.fulfill({ status: 404, body: "" }));
    await input(page).pressSequentially(NAME);
    await expect(results(page)).toHaveText([new RegExp(ADDRESS)], { timeout: 15_000 });
});
