/**
 * 133 — A RASTER LAYER STACKS BETWEEN VECTOR LAYERS, AND STAYS THERE
 *
 * The reference profile declares a raster layer (`data.raster`) that one of its themes shows with
 * vector layers. The profile ranks it under all of them, so the served bundle is rewritten to
 * rank it BETWEEN two of them (witnessed): one under it, one above. What only the delivered
 * bundle in a real engine establishes:
 *
 * - the raster sub-layer is drawn between the two layers' sub-layers, under the points of interest;
 * - the themes show and hide it like any layer;
 * - two basemap changes — a vector style downloaded, then a raster basemap — leave it in place, at
 *   the same rank;
 * - the layer manager's slider sets its opacity on the map;
 * - the legend shows the image the layer declares.
 *
 * The raster server is answered locally (`context.route`): its host is the profile's, the image is
 * a stub — the subject is where the layer sits, not what the server draws. The same route answers
 * the legend image the layer declares on that host.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import type { CoreMapApi, EarlyCoreMapApi, EarlyWin, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    defaultBasemap,
    layerById,
    layerWith,
    rewriteBundle,
    themes,
    visibleLayerIds,
} from "./helpers/reference-profile.js";
import type { LayerConfig, ProfileTheme } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** What the spec reads of a `data.raster` block. */
interface RasterSource {
    url: string;
    opacity: number;
    legendUrl: string;
}

const RASTER_LAYER = layerWith(
    { where: (layer) => layer.plugin === undefined && layer.data?.raster !== undefined },
    "une couche raster (`data.raster`)"
);
const RASTER = RASTER_LAYER.id;
const SOURCE = RASTER_LAYER.data?.raster as Partial<RasterSource>;
if (!SOURCE.url || !SOURCE.legendUrl || typeof SOURCE.opacity !== "number") {
    throw new Error(`133: ${RASTER} ne déclare pas d'adresse, de légende et d'opacité`);
}

/** Whether a layer is drawn from a local vector file — a neighbour the raster can sit between. */
function isLocalVector(layer: LayerConfig): boolean {
    return typeof layer.data?.file === "string" && /\.(geo)?json$/.test(layer.data.file);
}

/**
 * The theme that shows the raster with two local vector layers, and those two: the lowest and
 * the highest by declared rank.
 */
function rasterThemeAndNeighbours(): {
    theme: ProfileTheme;
    below: LayerConfig;
    above: LayerConfig;
} {
    for (const theme of themes()) {
        const shown = visibleLayerIds(theme);
        if (!shown.includes(RASTER)) continue;
        const vectors = shown
            .filter((id) => id !== RASTER)
            .map((id) => layerById(id))
            .filter(isLocalVector)
            .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
        const below = vectors[0];
        const above = vectors[vectors.length - 1];
        if (below && above && (above.zIndex ?? 0) - (below.zIndex ?? 0) >= 2) {
            return { theme, below, above };
        }
    }
    throw new Error(`133: aucun thème ne montre ${RASTER} avec deux couches vectorielles`);
}

const { theme: RASTER_THEME, below: BELOW_LAYER, above: ABOVE_LAYER } = rasterThemeAndNeighbours();
const BELOW = BELOW_LAYER.id;
const ABOVE = ABOVE_LAYER.id;
/** The rank posed on the raster layer: half-way between its two neighbours. */
const POSED_RANK = Math.round(((BELOW_LAYER.zIndex ?? 0) + (ABOVE_LAYER.zIndex ?? 0)) / 2);

/** A theme that shows neither the raster nor the layer above it. */
function themeWithoutBoth(): ProfileTheme {
    const found = themes().find((theme) => {
        const shown = visibleLayerIds(theme);
        return !shown.includes(RASTER) && !shown.includes(ABOVE);
    });
    if (!found) throw new Error("133: tous les thèmes montrent la couche raster ou sa voisine");
    return found;
}

/** A theme that shows the layer above the raster, without the raster. */
function themeWithAboveOnly(): ProfileTheme {
    const found = themes().find((theme) => {
        const shown = visibleLayerIds(theme);
        return !shown.includes(RASTER) && shown.includes(ABOVE);
    });
    if (!found) throw new Error("133: aucun thème ne montre la voisine du dessus sans le raster");
    return found;
}

const HIDING_THEME = themeWithoutBoth();
const ABOVE_THEME = themeWithAboveOnly();
const RASTER_SUB = `gl-${RASTER}-raster`;
/** The opacity the profile declares, which the layer manager's slider starts from. */
const DECLARED_OPACITY = SOURCE.opacity;
/** The layer's raster host, as the profile declares it. */
const RASTER_HOST = new URL(SOURCE.url).hostname;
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

/** A symbol of the legend, as the legend store keeps it. */
interface LegendSymbol {
    type?: string;
    url?: string;
}

/** The members of `GeoLeaf` this spec calls. */
interface RasterApi extends CoreMapApi {
    ThemeSelector: { setTheme(themeId: string): unknown };
    Baselayers: {
        registerBaseLayer(key: string, definition: Record<string, string>): unknown;
        setBaseLayer(key: string): unknown;
    };
    Legend: {
        getAllLayers(): Map<
            string,
            { legendData?: { sections?: { items?: { symbol?: LegendSymbol }[] }[] } }
        >;
    };
}

/** Where the three layers sit in the engine's order, and whether the raster is shown. */
interface Survey {
    style: string | null;
    raster: number;
    below: number[];
    above: number[];
    ownRaster: number[];
    sentinel: number;
    visibility: string | null;
    opacity: unknown;
}

/** Where the three layers sit in the engine's order, and whether the raster is shown. */
async function survey(page: Page): Promise<Survey> {
    return page.evaluate(
        ({ raster, below, above, sub }) => {
            const m = (window as Win<RasterApi>).GeoLeaf.Core.getMap().getNativeMap();
            const ids = m.getLayersOrder();
            const ranks = (id: string): number[] =>
                ids.map((l, i) => (l.startsWith(`gl-${id}-`) ? i : -1)).filter((i) => i >= 0);
            return {
                style: m.getStyle()?.name ?? null,
                raster: ids.indexOf(sub),
                below: ranks(below),
                above: ranks(above),
                ownRaster: ranks(raster),
                sentinel: ids.indexOf("gl-sentinel-poi"),
                visibility: ids.includes(sub)
                    ? ((m.getLayoutProperty(sub, "visibility") as string | undefined) ?? "visible")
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
 */
function expectBetween(s: Survey, when: string): void {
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

async function setTheme(page: Page, theme: ProfileTheme): Promise<void> {
    await page.evaluate(
        (t) => (window as Win<RasterApi>).GeoLeaf.ThemeSelector.setTheme(t),
        theme.id
    );
}

async function waitRasterVisibility(page: Page, want: string): Promise<void> {
    await page.waitForFunction(
        ({ sub, v }) => {
            const m = (
                window as EarlyWin<EarlyCoreMapApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            if (!m?.getLayer?.(sub)) return false;
            return (m.getLayoutProperty(sub, "visibility") ?? "visible") === v;
        },
        { sub: RASTER_SUB, v: want },
        { timeout: WAIT_MS }
    );
}

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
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
        const ranked = await rewriteBundle(context, (bundle) => {
            bundleLayer(bundle, RASTER_LAYER).zIndex = POSED_RANK;
        });
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));

        await armAppReadyWitness(page);
        await page.goto("/");
        await waitAppReadyWitness(page, WAIT_MS);
        expect(ranked.served, "le rang de la couche raster n'a pas été posé").toBeGreaterThan(0);

        // 1. The themes: shown on the raster's theme, with the layer below it; hidden on another.
        await setTheme(page, RASTER_THEME);
        await waitRasterVisibility(page, "visible");
        await setTheme(page, HIDING_THEME);
        await waitRasterVisibility(page, "none");
        // A theme without the raster shows the layer above it; back on the raster's theme, the
        // three are in the engine.
        await setTheme(page, ABOVE_THEME);
        await waitRasterVisibility(page, "none");
        await setTheme(page, RASTER_THEME);
        await waitRasterVisibility(page, "visible");
        await page.waitForFunction(
            (above) =>
                (window as Win<RasterApi>).GeoLeaf.Core.getMap()
                    .getNativeMap()
                    .getLayersOrder()
                    .some((l) => l.startsWith(`gl-${above}-`)),
            ABOVE,
            { timeout: WAIT_MS }
        );
        const atBoot = await survey(page);
        expectBetween(atBoot, "au boot");
        // The engine asks for the tiles at a later frame than the one that ranks the sub-layer:
        // on this profile the three layers are in the engine before the first tile leaves.
        await expect
            .poll(() => rasterServed, {
                message: "aucune tuile de la couche demandée : la couche n'est pas dessinée",
                timeout: WAIT_MS,
            })
            .toBeGreaterThan(0);

        // 2. Raster → vector basemap: the style downloads, the layer is carried across.
        await page.evaluate(
            ({ key, url }) => {
                const bl = (window as Win<RasterApi>).GeoLeaf.Baselayers;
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
                const m = (window as Win<RasterApi>).GeoLeaf.Core.getMap().getNativeMap();
                return m.getStyle().name === name && m.isStyleLoaded() === true;
            },
            STYLE_NAME,
            { timeout: WAIT_MS }
        );
        expectBetween(await survey(page), "après le fond vectoriel");

        // 3. Vector → raster basemap: the layer again keeps its rank.
        await page.evaluate(
            (key) => (window as Win<RasterApi>).GeoLeaf.Baselayers.setBaseLayer(key),
            defaultBasemap().id
        );
        await page.waitForFunction(
            (name) => {
                const m = (window as Win<RasterApi>).GeoLeaf.Core.getMap().getNativeMap();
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
                (window as Win<RasterApi>).GeoLeaf.Legend.getAllLayers().get(id)?.legendData
                    ?.sections?.[0]?.items?.[0]?.symbol ?? null,
            RASTER
        );
        expect(legend?.type).toBe("image");
        expect(String(legend?.url)).toBe(SOURCE.legendUrl);

        expect(pageErrors, `exceptions non rattrapées : ${pageErrors.join(" | ")}`).toEqual([]);
    });
});
