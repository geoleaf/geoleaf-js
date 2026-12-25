/**
 * 70 — HIDING A POINT OF A CLUSTERED LAYER KEEPS ITS CLUSTERS
 *
 * 🛑 THE DEFECT, traced on 27/09/2026 by the adversarial pass before the 3.12.0 publication.
 * A clustered layer's sub-layers are BUILT with the predicates that tell a cluster from a point:
 * the unclustered circle draws what has no `point_count`, the bubbles and their count what has
 * one. `setLayerFilter` substituted the caller's filter for them: once `hideFeatures` (or the
 * editor, hiding the feature it edits) wrote a filter, the circle drew every cluster centroid as
 * a point and the bubbles drew every point as a cluster — and clearing it removed the predicates
 * for good.
 *
 * The layer is a clustered point layer of the reference profile, read from a local file and
 * shown by the theme the served bundle starts on, served here as twenty points packed in one
 * cluster and three points far apart, each with a unique `properties.id`. What is read is what
 * the engine RENDERS (`queryRenderedFeatures`), not the filter expressions: a centroid among the
 * points, or a point among the bubbles, is the defect. Seen red by mutation of the served bundle
 * (the composition turned back into a substitution).
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import type { EngineMap, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    layerDataPath,
    layerWith,
    positionInExtent,
    rewriteBundle,
    themeShowing,
    titleProperty,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

const LAYER = layerWith(
    { geometry: "point", clustered: true, localFile: true, titled: true },
    "une couche de points regroupée, à fichier local"
);
const TITLE = titleProperty(LAYER);
const WAIT_MS = 20_000;
/** Where the packed points stand: the middle of the profile's extent. */
const HEART = positionInExtent(0.5, 0.5);
/**
 * Distance of the three single points from the pack, in degrees. The frame that holds them
 * spans eighty degrees: a zoom at which a profile that stops clustering a few levels in still
 * clusters, and at which the singles stand hundreds of pixels apart.
 */
const SPREAD = 32;
const SINGLES: [number, number][] = [
    [HEART.lng - SPREAD, HEART.lat],
    [HEART.lng, HEART.lat - SPREAD],
    [HEART.lng + SPREAD, HEART.lat],
];

/** One of the served points. */
interface ServedPoint {
    type: "Feature";
    properties: Record<string, string>;
    geometry: { type: "Point"; coordinates: [number, number] };
}

/** What this spec calls on the page. */
interface Api {
    Core: {
        getMap(): {
            getNativeMap(): EngineMap;
            getLayerRegistry(): { getSubLayerIds(layerId: string): string[] };
        };
    };
    Layers: {
        getFeatureCount(layerId: string): number;
        setVisibility(layerId: string, visible: boolean, origin: string): void;
        hideFeatures(layerId: string, ids: string[] | null): void;
    };
}

/** What the engine draws of the layer, by kind. */
interface Rendered {
    points: number;
    centroidsAmongPoints: number;
    bubbles: number;
    pointsAmongBubbles: number;
}

/** Twenty points within 0.01° of the heart — one cluster — and three points far away. */
function points(): { type: "FeatureCollection"; features: ServedPoint[] } {
    const packed = Array.from({ length: 20 }, (_, i) =>
        point(`h-packed-${i}`, [HEART.lng + (i % 5) * 0.002, HEART.lat + Math.floor(i / 5) * 0.002])
    );
    const singles = SINGLES.map((at, i) => point(`h-single-${i}`, at));
    return { type: "FeatureCollection", features: [...packed, ...singles] };
}

function point(id: string, coordinates: [number, number]): ServedPoint {
    return {
        type: "Feature",
        properties: { id, [TITLE]: id },
        geometry: { type: "Point", coordinates },
    };
}

/**
 * Serves the points, and starts the profile on a theme that shows the layer. Routes on the
 * CONTEXT: the GeoJSON loader fetches from a Web Worker.
 *
 * @returns The witness of the bundle's rewrite.
 */
async function armLayer(context: BrowserContext): Promise<{ served: number }> {
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
    });
    await context.route(`**${layerDataPath(LAYER)}**`, (route) =>
        route.fulfill({ contentType: "application/geo+json", body: JSON.stringify(points()) })
    );
    return witness;
}

/** Boots, shows the layer, and frames the four groups once the boot's camera work is over. */
async function boot(page: Page): Promise<void> {
    await page.goto("/");
    await page.waitForFunction(
        (id) => {
            try {
                return (window as Win<Api>).GeoLeaf.Layers.getFeatureCount(id) === 23;
            } catch {
                return false;
            }
        },
        LAYER.id,
        { timeout: WAIT_MS }
    );
    await awaitSettledCamera(page);
    await page.evaluate(
        ([id, west, south, east, north]) => {
            const G = (window as Win<Api>).GeoLeaf;
            G.Layers.setVisibility(id, true, "user");
            G.Core.getMap()
                .getNativeMap()
                .fitBounds(
                    [
                        [west, south],
                        [east, north],
                    ],
                    { animate: false, padding: 40 }
                );
        },
        [
            LAYER.id,
            HEART.lng - SPREAD * 1.25,
            HEART.lat - SPREAD * 1.25,
            HEART.lng + SPREAD * 1.25,
            HEART.lat + SPREAD * 0.25,
        ] as const
    );
}

/**
 * What the engine draws on the unclustered circle and on the bubbles, deduplicated across tiles:
 * how many of each, and how many of each are of the OTHER kind.
 */
function rendered(page: Page): Promise<Rendered> {
    return page.evaluate((id) => {
        const adapter = (window as Win<Api>).GeoLeaf.Core.getMap();
        const map = adapter.getNativeMap();
        const subs = adapter.getLayerRegistry().getSubLayerIds(id);
        const circle = subs.find((s) => s.endsWith("-circle"));
        const bubbles = subs.find((s) => s.endsWith("-clusters"));
        if (!circle || !bubbles) throw new Error("la couche n'a pas ses sous-couches de grappe");
        type Drawn = { properties: Record<string, unknown> | null };
        const key = (f: Drawn): string =>
            String(f.properties?.["id"] ?? `cluster:${String(f.properties?.["cluster_id"])}`);
        const distinct = (layer: string): Drawn[] => [
            ...new Map(
                map
                    .queryRenderedFeatures({ layers: [layer] })
                    .map((f): [string, Drawn] => [key(f), f])
            ).values(),
        ];
        const onCircle = distinct(circle);
        const onBubbles = distinct(bubbles);
        return {
            points: onCircle.length,
            centroidsAmongPoints: onCircle.filter((f) => f.properties?.["point_count"] != null)
                .length,
            bubbles: onBubbles.length,
            pointsAmongBubbles: onBubbles.filter((f) => f.properties?.["point_count"] == null)
                .length,
        };
    }, LAYER.id);
}

/** Every sub-layer's filter, by id. */
function filters(page: Page): Promise<Record<string, unknown>> {
    return page.evaluate((id) => {
        const adapter = (window as Win<Api>).GeoLeaf.Core.getMap();
        const map = adapter.getNativeMap();
        return Object.fromEntries(
            adapter
                .getLayerRegistry()
                .getSubLayerIds(id)
                .map((s): [string, unknown] => [s, map.getFilter(s) ?? null])
        );
    }, LAYER.id);
}

test("🛑 hiding a point of a clustered layer keeps its clusters, and releasing gives them back", async ({
    page,
    context,
}) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    const rewritten = await armLayer(context);
    await boot(page);
    expect(rewritten.served, "le bundle servi n'a pas été réécrit").toBeGreaterThan(0);

    const drawn = { points: 3, centroidsAmongPoints: 0, bubbles: 1, pointsAmongBubbles: 0 };
    await expect
        .poll(() => rendered(page), {
            timeout: WAIT_MS,
            message: "le premier rendu n'est pas une bulle et trois points isolés",
        })
        .toEqual(drawn);
    const built = await filters(page);

    await page.evaluate((id) => {
        (window as Win<Api>).GeoLeaf.Layers.hideFeatures(id, ["h-single-0"]);
    }, LAYER.id);
    await expect
        .poll(() => rendered(page), {
            timeout: WAIT_MS,
            message: "masquer un point a fait dessiner une grappe en point, ou un point en bulle",
        })
        .toEqual({ ...drawn, points: 2 });

    await page.evaluate((id) => {
        (window as Win<Api>).GeoLeaf.Layers.hideFeatures(id, null);
    }, LAYER.id);
    expect(await filters(page), "relâcher n'a pas rendu leurs filtres aux sous-couches").toEqual(
        built
    );
    await expect
        .poll(() => rendered(page), {
            timeout: WAIT_MS,
            message: "le rendu d'origine ne revient pas",
        })
        .toEqual(drawn);
});
