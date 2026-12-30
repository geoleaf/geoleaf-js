/**
 * 85 — A POINT LAYER BORN EMPTY DRAWS ITS ICONS AND ITS CLUSTERS ONCE FILLED
 *
 * Two things about a point layer were decided once, at creation, FROM ITS FIRST BATCH — so a
 * layer created with no feature and filled afterwards (`GeoLeaf.GeoJSON.updateLayerData`) never
 * got them:
 *
 * - **its icons.** The icon sub-layer draws the features that carry a `symbolId`, which the
 *   loader injects at the first load, and the sprite's images are registered when the layer is
 *   added — on a collection that holds an icon. A later write went to the source as it was:
 *   no `symbolId`, no image, a bare disc where the icon should be.
 * - **its clusters.** A source is built clustered or not, for good, and the strategy answered
 *   "no" to a collection with no point in it — which an empty one is.
 *
 * A host worked around both by creating the layer with a first feature. This spec is that
 * workaround removed: the layer the profile binds to its taxonomy is created EMPTY, then
 * filled, and what the engine draws is read.
 *
 * 🛑 THE CONTROL IS THE FIRST TEST, AND IT IS NOT DECORATION. The same layer created WITH its
 * batch must show the icon and the bubble: without it, a red on the born-empty leg could mean
 * the fixture never could (a taxonomy that resolves nothing, points too far apart to cluster).
 *
 * Target: `deploy-full`, the reference profile — its `modules.taxonomy` binds a point layer by
 * id and its `modules.cluster` draws the bubbles; the layer belongs to a theme the boot does not
 * load, so its id is free. Seen RED on the deployed build that preceded the fix: no `symbolId`
 * on the written features, no `-clusters` sub-layer.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { bootMapUntilIdle } from "./helpers/boot.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import type { EngineMap, StoredFeature, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE, boundTaxonomy } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

/** What this spec calls on the page. */
interface Api {
    Core: {
        getMap(): {
            getNativeMap(): EngineMap;
            getLayerRegistry(): { getSubLayerIds(layerId: string): string[] };
        };
    };
    Layers: {
        create(config: Record<string, unknown>): Promise<unknown>;
        getFeatures(layerId: string): StoredFeature[];
        mergeFeatures(layerId: string, features: unknown[]): unknown;
    };
    GeoJSON: { updateLayerData(layerId: string, collection: unknown): unknown };
}

/** How the points reach the layer. */
type FilledBy = "create" | "updateLayerData" | "mergeFeatures";

/** What the engine and the store hold for the layer. */
interface Reading {
    everyFeatureNamesAnIcon: boolean;
    everyIconHasItsImage: boolean;
    iconsDrawn: number | null;
    bubblesDrawn: number | null;
}

/** A point layer the profile's taxonomy binds by id, in a theme the boot does not load. */
const BOUND = boundTaxonomy(
    { geometry: "point", atBoot: false },
    "une couche de points hors du thème de départ"
);
/** The layer id the profile's taxonomy is bound to. */
const LAYER = BOUND.layer.id;
/** What the profile's taxonomy reads on a feature to resolve an icon: its first leaf. */
const ICON_PROPERTIES = (() => {
    const [leaf] = BOUND.leaves;
    if (!leaf) throw new Error("la taxonomie liée n'a aucune feuille");
    return { [BOUND.categoryField]: leaf[0], [BOUND.subCategoryField]: leaf[1] };
})();
const WAIT_MS = 20_000;

/**
 * Where the points sit, in pixels from the middle of the canvas: three within a few pixels
 * of one another — one bubble — and one alone, far from them, which keeps its icon.
 */
const TOGETHER_PX: [number, number][] = [
    [0, 0],
    [4, 3],
    [-3, 4],
];
const ALONE_PX: [number, number] = [260, -120];

/**
 * Boots, moves closer, lays the four points out on what the map shows, and creates the layer —
 * with them, or EMPTY and filled afterwards.
 *
 * @param page
 * @param opts How the points reach the layer: with its creation, or after it — as a whole
 *   collection, or as a merge.
 */
async function bootWithLayer(page: Page, { filledBy }: { filledBy: FilledBy }): Promise<void> {
    await bootMapUntilIdle(page);
    await awaitSettledCamera(page);
    await page.evaluate(
        async ([id, together, alone, how, iconProperties]) => {
            const empty = how !== "create";
            const G = (window as Win<Api>).GeoLeaf;
            const map = G.Core.getMap().getNativeMap();
            // Close enough for the world to be drawn once: repeated, it shows each point twice.
            map.jumpTo({ zoom: 3 });
            const canvas = map.getCanvas();
            const mid: [number, number] = [canvas.clientWidth / 2, canvas.clientHeight / 2];
            const point = (px: [number, number], n: number) => ({
                type: "Feature",
                id: `p${n}`,
                // What the profile's taxonomy reads to resolve an icon.
                properties: { id: `p${n}`, ...iconProperties },
                geometry: {
                    type: "Point",
                    coordinates: map.unproject([mid[0] + px[0], mid[1] + px[1]]).toArray(),
                },
            });
            const batch = {
                type: "FeatureCollection",
                features: [...together, alone].map(point),
            };
            await G.Layers.create({
                id,
                label: "E2E — born empty",
                geometry: "point",
                showIconsOnMap: true,
                clustering: { enabled: true },
                inlineData: empty ? { type: "FeatureCollection", features: [] } : batch,
            });
            if (how === "updateLayerData") G.GeoJSON.updateLayerData(id, batch);
            if (how === "mergeFeatures") G.Layers.mergeFeatures(id, batch.features);
        },
        [LAYER, TOGETHER_PX, ALONE_PX, filledBy, ICON_PROPERTIES] as const
    );
}

/** What the engine and the store hold for the layer, in one reading. */
function reading(page: Page): Promise<Reading> {
    return page.evaluate((id): Reading => {
        const G = (window as Win<Api>).GeoLeaf;
        const adapter = G.Core.getMap();
        const map = adapter.getNativeMap();
        const subs = adapter.getLayerRegistry().getSubLayerIds(id);
        const drawn = (suffix: string): number | null => {
            const sub = subs.find((s) => s.endsWith(suffix));
            return sub ? map.queryRenderedFeatures({ layers: [sub] }).length : null;
        };
        // Read on what the engine DRAWS: the icon's id is written for it alone, never into the
        // features the store hands out.
        const iconLayer = subs.find((s) => s.endsWith("-symbol"));
        const symbolIds = iconLayer
            ? [
                  ...new Set(
                      map
                          .queryRenderedFeatures({ layers: [iconLayer] })
                          .map((f) => f.properties?.["symbolId"] ?? null)
                  ),
              ]
            : [];
        return {
            // Every icon drawn has an id, and the engine holds its image.
            everyFeatureNamesAnIcon: symbolIds.length > 0 && !symbolIds.includes(null),
            everyIconHasItsImage: symbolIds.every((s) => typeof s === "string" && map.hasImage(s)),
            iconsDrawn: drawn("-symbol"),
            bubblesDrawn: drawn("-clusters"),
        };
    }, LAYER);
}

/** The point left alone draws its icon; the three others draw one bubble. */
const EXPECTED: Reading = {
    everyFeatureNamesAnIcon: true,
    everyIconHasItsImage: true,
    iconsDrawn: 1,
    bubblesDrawn: 1,
};

test.beforeEach(async ({ context }) => {
    // The basemap is not this spec's subject: its third-party latency must not decide it.
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

test("[geojson] témoin — la couche créée AVEC ses points dessine une icône et une grappe", async ({
    page,
}) => {
    await bootWithLayer(page, { filledBy: "create" });
    await expect.poll(() => reading(page), { timeout: WAIT_MS }).toEqual(EXPECTED);
});

test("[geojson] la même couche née VIDE puis remplie dessine la même icône et la même grappe", async ({
    page,
}) => {
    await bootWithLayer(page, { filledBy: "updateLayerData" });
    await expect.poll(() => reading(page), { timeout: WAIT_MS }).toEqual(EXPECTED);
});

// The unit mutations reach the engine as a DIFF, by another road than a whole-collection write:
// the features they add were not given their icon either.
test("[geojson] née VIDE puis remplie par `mergeFeatures` : la même icône et la même grappe", async ({
    page,
}) => {
    await bootWithLayer(page, { filledBy: "mergeFeatures" });
    await expect.poll(() => reading(page), { timeout: WAIT_MS }).toEqual(EXPECTED);
});
