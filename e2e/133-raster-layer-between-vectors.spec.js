// @ts-check
/**
 * 133 — A RASTER LAYER STACKS BETWEEN VECTOR LAYERS, AND STAYS THERE
 *
 * The `metropole` demonstration profile declares a WMS layer (`data.raster`, the shrink-swell clay
 * hazard) at a rank between two vector layers: the departments under it, the railway lines above. What only the delivered bundle in a real engine establishes:
 *
 * - the raster sub-layer is drawn between the two layers' sub-layers, under the points of interest;
 * - the themes show and hide it like any layer;
 * - two basemap changes — a vector style downloaded, then a raster basemap — leave it in place, at
 *   the same rank;
 * - the layer manager's slider sets its opacity on the map;
 * - the legend shows the image the layer declares.
 *
 * The WMS server is answered locally (`context.route`): its host is the profile's, the image is a
 * stub — the subject is where the layer sits, not what the server draws. The same route answers
 * the legend image the layer declares on that host.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, selectProfile, waitAppReadyWitness } from "./helpers/boot.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const PROFILE = "metropole";
const RASTER = "argiles";
const BELOW = "departements";
const ABOVE = "reseau_ferre";
const RASTER_SUB = `gl-${RASTER}-raster`;
/** The opacity the profile declares, which the layer manager's slider starts from. */
const DECLARED_OPACITY = JSON.parse(
    readFileSync(
        fileURLToPath(
            new URL(
                `../profiles/${PROFILE}/layers/${RASTER}/${RASTER}_config.json`,
                import.meta.url
            )
        ),
        "utf8"
    )
).data.raster.opacity;
/** The layer's WMS host, as the profile declares it. */
const RASTER_HOST = "www.georisques.gouv.fr";
const VECTOR_KEY = "e2e-vector";
const STYLE_PATH = "/__e2e__/raster-layer-vector-style.json";
const STYLE_NAME = "e2e-raster-layer-fixture";
const WAIT_MS = 30_000;

/** A 1×1 transparent PNG — a valid answer for any tile. */
const TILE = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64"
);

/** The fixture vector basemap: a background and one empty source. */
const FIXTURE_STYLE = {
    version: 8,
    name: STYLE_NAME,
    sources: {
        "e2e-base": { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
        { id: "e2e-background", type: "background", paint: { "background-color": "#e8eef2" } },
        { id: "e2e-base-fill", type: "fill", source: "e2e-base" },
    ],
};

/**
 * Where the three layers sit in the engine's order, and whether the raster is shown.
 * @param {import('@playwright/test').Page} page
 */
async function survey(page) {
    return page.evaluate(
        ({ raster, below, above, sub }) => {
            const m = /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap();
            const ids = /** @type {string[]} */ (m.getLayersOrder());
            const ranks = (/** @type {string} */ id) =>
                ids.map((l, i) => (l.startsWith(`gl-${id}-`) ? i : -1)).filter((i) => i >= 0);
            return {
                style: m.getStyle()?.name ?? null,
                raster: ids.indexOf(sub),
                below: ranks(below),
                above: ranks(above),
                ownRaster: ranks(raster),
                sentinel: ids.indexOf("gl-sentinel-poi"),
                visibility: ids.includes(sub)
                    ? (m.getLayoutProperty(sub, "visibility") ?? "visible")
                    : null,
                opacity: ids.includes(sub) ? m.getPaintProperty(sub, "raster-opacity") : null,
            };
        },
        { raster: RASTER, below: BELOW, above: ABOVE, sub: RASTER_SUB }
    );
}

/**
 * The raster sits strictly above every sub-layer of the layer below, and under every sub-layer of
 * the layer above.
 * @param {Awaited<ReturnType<typeof survey>>} s
 * @param {string} when
 */
function expectBetween(s, when) {
    expect(s.raster, `${when} : sous-couche raster absente`).toBeGreaterThanOrEqual(0);
    expect(s.ownRaster, `${when} : une seule sous-couche raster`).toEqual([s.raster]);
    expect(s.below.length, `${when} : couche du dessous absente, rien de mesuré`).toBeGreaterThan(
        0
    );
    expect(s.above.length, `${when} : couche du dessus absente, rien de mesuré`).toBeGreaterThan(0);
    expect(s.raster, `${when} : raster sous la couche du dessous`).toBeGreaterThan(
        Math.max(...s.below)
    );
    expect(s.raster, `${when} : raster au-dessus de la couche du dessus`).toBeLessThan(
        Math.min(...s.above)
    );
    expect(s.sentinel, `${when} : sentinelle des points d'intérêt absente`).toBeGreaterThan(-1);
    expect(s.raster, `${when} : raster au-dessus des points d'intérêt`).toBeLessThan(s.sentinel);
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} theme
 */
async function setTheme(page, theme) {
    await page.evaluate(
        (t) => /** @type {any} */ (window).GeoLeaf.ThemeSelector.setTheme(t),
        theme
    );
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} want
 */
async function waitRasterVisibility(page, want) {
    await page.waitForFunction(
        ({ sub, v }) => {
            const m = /** @type {any} */ (window).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            if (!m?.getLayer?.(sub)) return false;
            return (m.getLayoutProperty(sub, "visibility") ?? "visible") === v;
        },
        { sub: RASTER_SUB, v: want },
        { timeout: WAIT_MS }
    );
}

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context);
});

test.describe("133 — a raster layer between vector layers", () => {
    test.setTimeout(120_000);

    test("sits between its neighbours, follows the themes, survives two basemap changes", async ({
        page,
        context,
    }) => {
        let rasterServed = 0;
        await context.route(
            (url) => url.hostname === RASTER_HOST,
            (route) => {
                rasterServed += 1;
                return route.fulfill({ status: 200, contentType: "image/png", body: TILE });
            }
        );
        await context.route(`**${STYLE_PATH}*`, (route) => route.fulfill({ json: FIXTURE_STYLE }));
        /** @type {string[]} */
        const pageErrors = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));

        await selectProfile(page, PROFILE);
        await armAppReadyWitness(page);
        await page.goto("/");
        await waitAppReadyWitness(page, WAIT_MS);

        // 1. The themes: shown on the clay theme, with the layer below it; hidden on energy.
        await setTheme(page, "risques-argiles");
        await waitRasterVisibility(page, "visible");
        await setTheme(page, "energie");
        await waitRasterVisibility(page, "none");
        // The mobility theme loads the layer above it; back on the clay theme, the three are in
        // the engine.
        await setTheme(page, "mobilites");
        await waitRasterVisibility(page, "none");
        await setTheme(page, "risques-argiles");
        await waitRasterVisibility(page, "visible");
        await page.waitForFunction(
            (above) =>
                /** @type {any} */ (window).GeoLeaf.Core.getMap()
                    .getNativeMap()
                    .getLayersOrder()
                    .some((/** @type {string} */ l) => l.startsWith(`gl-${above}-`)),
            ABOVE,
            { timeout: WAIT_MS }
        );
        const atBoot = await survey(page);
        expectBetween(atBoot, "au boot");
        expect(
            rasterServed,
            "aucune tuile de la couche demandée : la couche n'est pas dessinée"
        ).toBeGreaterThan(0);

        // 2. Raster → vector basemap: the style downloads, the layer is carried across.
        await page.evaluate(
            ({ key, url }) => {
                const bl = /** @type {any} */ (window).GeoLeaf.Baselayers;
                bl.registerBaseLayer(key, {
                    type: "maplibre",
                    label: "E2E vector",
                    style: location.origin + url,
                });
                bl.setBaseLayer(key);
            },
            { key: VECTOR_KEY, url: STYLE_PATH }
        );
        await page.waitForFunction(
            (name) => {
                const m = /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap();
                return m.getStyle().name === name && m.isStyleLoaded() === true;
            },
            STYLE_NAME,
            { timeout: WAIT_MS }
        );
        expectBetween(await survey(page), "après le fond vectoriel");

        // 3. Vector → raster basemap: the layer again keeps its rank.
        await page.evaluate(() =>
            /** @type {any} */ (window).GeoLeaf.Baselayers.setBaseLayer("street")
        );
        await page.waitForFunction(
            (name) => {
                const m = /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap();
                return m.getStyle().name !== name && m.isStyleLoaded() === true;
            },
            STYLE_NAME,
            { timeout: WAIT_MS }
        );
        const back = await survey(page);
        expectBetween(back, "après le retour au fond raster");
        expect(back.visibility, "la couche s'est éteinte au changement de fond").toBe("visible");

        // 4. The layer manager's slider sets the opacity the map draws.
        // This profile opens the layers panel from the toolbar; the panel's tab is hidden.
        const tab = page.locator("#gl-rp-tab-layers");
        if ((await tab.getAttribute("aria-selected")) !== "true") {
            await page.getByRole("button", { name: "Couches", exact: true }).click();
        }
        const slider = page.locator(
            `.gl-layer-manager__item[data-layer-id='${RASTER}'] input[type='range']`
        );
        await expect(slider).toBeVisible({ timeout: 10_000 });
        // The slider starts from the profile's opacity — a value other than the default, or the
        // check could not tell the declared value from the default one.
        expect(DECLARED_OPACITY, "le profil ne déclare plus d'opacité propre").toBeLessThan(1);
        await expect(slider).toHaveValue(String(Math.round(DECLARED_OPACITY * 100)));
        await slider.fill("20");
        await expect.poll(async () => (await survey(page)).opacity).toBeCloseTo(0.2, 5);
        await expect(slider).toHaveAttribute("aria-valuetext", "20 %");
        // Only the raster layer's row carries one.
        await expect(
            page.locator(`.gl-layer-manager__item[data-layer-id='${ABOVE}'] input[type='range']`)
        ).toHaveCount(0);

        // 5. The legend shows the declared image.
        const legend = await page.evaluate(
            (id) =>
                /** @type {any} */ (window).GeoLeaf.Legend.getAllLayers().get(id)?.legendData
                    ?.sections?.[0]?.items?.[0]?.symbol ?? null,
            RASTER
        );
        expect(legend?.type).toBe("image");
        expect(String(legend?.url)).toMatch(/REQUEST=GetLegendGraphic.*LAYER=ALEARG_REALISE$/);

        expect(pageErrors, `exceptions non rattrapées : ${pageErrors.join(" | ")}`).toEqual([]);
    });
});
