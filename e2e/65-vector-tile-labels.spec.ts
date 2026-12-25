/**
 * 65 — A VECTOR-TILE LAYER DRAWS THE LABELS IT DECLARES
 *
 * 🛑 THE DEFECT, MEASURED ON 26/09/2026 on the shipped bundle, with a vector-tile layer armed over
 * it. The label layer was added on the layer's `vector` source without a `source-layer`. MapLibre
 * refuses such a layer, and says so as an `error` EVENT on the map, never a throw: the label toggle
 * read "on", the renderer logged the layer as created, and nothing was drawn. And a vector-tile
 * layer created through `Layers.create()` never armed its declared labels at all — the GeoJSON
 * loader arms them as it loads a layer, the vector-tile branch did not.
 *
 * The reference profile labels none of its vector-tile layers, so this spec arms one: a labelled
 * polygon layer of the profile, served as MVT tiles cut here from the layer's own GeoJSON.
 * Asserted where the user sees it: the symbols MapLibre renders on the label layer. Seen red on
 * the bundle built before the fix, on both paths.
 */

import { GeoJSONVT } from "@maplibre/geojson-vt";
import { fromGeojsonVt } from "@maplibre/vt-pbf";
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import type { CoreMapApi, EarlyWin, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    defaultStyleLabel,
    layerFeatures,
    layerWith,
    rewriteBundle,
    themeShowing,
    type StyleLabel,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

/** What this spec calls on the page. */
type Api = CoreMapApi & {
    GeoJSON: { getLayerById(layerId: string): { isVectorTile?: boolean } | null | undefined };
    Layers: { create(definition: Record<string, unknown>): Promise<unknown> };
};

/** A polygon layer of the reference profile, on local data, whose default style labels it. */
const LAYER_CONFIG = layerWith(
    {
        geometry: "polygon",
        localFile: true,
        where: (layer) => typeof defaultStyleLabel(layer)?.field === "string",
    },
    "une couche de polygones locale dont le style par défaut porte une étiquette"
);
const LAYER = LAYER_CONFIG.id;
/** The label block of that style: the style it is read from, and the field it labels by. */
const LABEL = defaultStyleLabel(LAYER_CONFIG);
if (!LABEL?.field) throw new Error(`\`${LAYER}\` ne déclare plus d'étiquette`);
const LABEL_STYLE = LABEL.styleId;
/** The label field of the layer's shipped style. */
const FIELD = LABEL.field;
/** The theme that shows the layer. */
const THEME = themeShowing(LAYER);
/** Tiles are served under this path segment, on the page's own origin. */
const TILE_SEGMENT = "__e2e_vt__";
const WAIT_MS = 20_000;

const tileIndex = new GeoJSONVT(
    { type: "FeatureCollection", features: layerFeatures(LAYER_CONFIG) as GeoJSON.Feature[] },
    { maxZoom: 14, indexMaxZoom: 5 }
);

/** Serves every `{z}/{x}/{y}.pbf` under the tile segment, cut from the layer's GeoJSON. */
async function serveVectorTiles(context: BrowserContext): Promise<void> {
    await context.route(`**/${TILE_SEGMENT}/**`, async (route) => {
        const [z = NaN, x = NaN, y = NaN] = new URL(route.request().url()).pathname
            .replace(/\.pbf$/, "")
            .split("/")
            .slice(-3)
            .map((n) => Number.parseInt(n, 10));
        const tile = tileIndex.getTile(z, x, y);
        if (!tile) return route.fulfill({ status: 204, body: "" });
        const body = Buffer.from(fromGeojsonVt({ [LAYER]: tile }, { version: 2, extent: 4096 }));
        return route.fulfill({ status: 200, contentType: "application/x-protobuf", body });
    });
}

/** The vector-tile block that arms a layer, pointing at the tiles served above. */
function vectorTilesBlock(origin: string): {
    enabled: boolean;
    tilesUrl: string;
    layerName: string;
    minZoom: number;
    maxNativeZoom: number;
    maxZoom: number;
} {
    return {
        enabled: true,
        tilesUrl: `${origin}/${TILE_SEGMENT}/{z}/{x}/{y}.pbf`,
        layerName: LAYER,
        minZoom: 0,
        maxNativeZoom: 14,
        maxZoom: 18,
    };
}

/** How many symbols MapLibre renders on the layer's label layer, and the source-layer it reads. */
function renderedLabels(
    page: Page,
    layerId: string
): Promise<{ sourceLayer: string | null; count: number }> {
    return page.evaluate((id) => {
        const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const labelLayer = map.getLayer(`gl-${id}-label-text`);
        if (!labelLayer) return { sourceLayer: null, count: 0 };
        return {
            sourceLayer: labelLayer.sourceLayer ?? null,
            count: map.queryRenderedFeatures({ layers: [labelLayer.id] }).length,
        };
    }, layerId);
}

test.beforeEach(async ({ context }) => {
    // The basemap is not this spec's subject: its third-party latency must not decide it.
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await serveVectorTiles(context);
});

test("[vector-tiles] une couche en tuiles armée par le profil dessine ses étiquettes", async ({
    page,
}) => {
    const origin = new URL(baseURL("full")).origin;
    const witness = await rewriteBundle(page, (bundle) => {
        // The theme that shows the layer: it is created at boot, by the profile loader.
        bundle.themes.defaultTheme = THEME.id;
        const cfg = bundleLayer(bundle, LAYER_CONFIG);
        const style = bundle.layerStyleDocuments?.[LAYER]?.[LABEL_STYLE] as
            { label?: StyleLabel } | undefined;
        if (!cfg.data || !style?.label || style.label.field !== FIELD)
            throw new Error(
                `\`${LAYER}\` n'est plus une couche étiquetée sur \`${FIELD}\` : la spec ne mord plus`
            );
        cfg.data.vectorTiles = vectorTilesBlock(origin);
        // Shown at load, so the assertion needs no click on the toggle.
        style.label.visibleByDefault = true;
    });
    // 🛑 Measured on 26/09/2026: at boot, the profile loader created the layer before the map's
    // style had loaded, and MapLibre threw "Style is not done loading" — logged as a failed layer.
    // The theme applier's deferred pass created it again, so the labels below were drawn anyway:
    // only the console said a layer had failed. Seen red on the bundle built before the fix.
    const failures: string[] = [];
    page.on("console", (msg) => {
        const text = msg.text();
        if (/Failed to load layer|Style is not done loading/.test(text)) failures.push(text);
    });
    await page.goto("/");
    await page.waitForFunction(
        (id) =>
            (window as EarlyWin<Partial<Api>>).GeoLeaf?.GeoJSON?.getLayerById?.(id)?.isVectorTile,
        LAYER,
        { timeout: WAIT_MS }
    );
    expect(witness.served, "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);
    await awaitSettledCamera(page);

    await expect
        .poll(async () => (await renderedLabels(page, LAYER)).count, {
            timeout: WAIT_MS,
            message: "les étiquettes de la couche en tuiles sont dessinées",
        })
        .toBeGreaterThan(0);
    expect((await renderedLabels(page, LAYER)).sourceLayer).toBe(LAYER);
    expect(failures, "la couche en tuiles a échoué au boot avant d'être recréée").toEqual([]);
});

test("[vector-tiles] une couche en tuiles créée par `Layers.create()` arme les étiquettes qu'elle déclare", async ({
    page,
}) => {
    const ID = "e2e_vt_labels";
    await page.goto("/");
    await page.waitForFunction(
        () => (window as EarlyWin<Partial<Api>>).GeoLeaf?.Layers?.create,
        null,
        {
            timeout: WAIT_MS,
        }
    );
    await awaitSettledCamera(page);

    await page.evaluate(
        async ([id, vectorTiles, field]) => {
            await (window as Win<Api>).GeoLeaf.Layers.create({
                id,
                label: "E2E — tuiles étiquetées",
                geometry: "polygon",
                data: { vectorTiles },
                labels: { enabled: true, visibleByDefault: true, field },
            });
        },
        [ID, vectorTilesBlock(new URL(page.url()).origin), FIELD] as const
    );

    await expect
        .poll(async () => (await renderedLabels(page, ID)).count, {
            timeout: WAIT_MS,
            message: "les étiquettes déclarées par la définition sont dessinées",
        })
        .toBeGreaterThan(0);
    expect((await renderedLabels(page, ID)).sourceLayer).toBe(LAYER);
});
