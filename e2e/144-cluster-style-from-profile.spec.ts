/**
 * 144 — A CLUSTER IS DRAWN AS THE PROFILE SAYS
 *
 * The look of a cluster was frozen in the adapter: no profile could change a colour. It is now
 * read from `modules.cluster.style`, and a layer's own `clustering.style` overrides it key by key.
 *
 * What is read is what the engine EVALUATED for each bubble (`queryRenderedFeatures`), not the
 * expressions: two groups of points, one on each side of the 100-point step.
 *
 * Three ways a layer comes to the map are covered, for each takes its own path to the style: the
 * profile's (the loader, then the capability), `Layers.create` with a block of its own, and the
 * adapter called directly — a plugin reading a file does — which never meets the capability.
 * Two things are then done to the map that rebuild or restyle its layers: a basemap switch that
 * replaces the whole style, and a change of theme.
 */

import type { BrowserContext, Page } from "@playwright/test";
import type { FeatureCollection } from "geojson";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import type { EngineMap, ThemeSelectorApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    defaultTheme,
    layerDataPath,
    layerWith,
    otherTheme,
    rewriteBundle,
    themeShowing,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** A layer of points the profile clusters, read from a local file this spec answers for. */
const CLUSTERED = layerWith(
    { geometry: "point", clustered: true, localFile: true },
    "une couche de points regroupée, lue d'un fichier local"
);
const LAYER = CLUSTERED.id;
/** A theme that shows the layer — the page starts on it — and another one to leave it for. */
const THEME = themeShowing(LAYER);
const AWAY = THEME.id === defaultTheme().id ? otherTheme() : defaultTheme();
const WAIT_MS = 20_000;
const STYLE_NAME = "e2e-cluster-fixture";
const SMALL = 20;
const LARGE = 120;

/** A cluster style nobody ships: neither the built-in one nor a demo's could pass for it. */
const STYLE = {
    steps: [
        { from: 0, fillColor: "#aabbcc", radius: 17, color: "#ddeeff" },
        { from: 100, fillColor: "#ccbbaa", radius: 29 },
    ],
    color: "#445566",
    blur: 0.3,
    weight: 6,
};

/** What that style gives, by number of points. */
const OF_PROFILE = {
    [SMALL]: { fill: "#aabbcc", ring: "#ddeeff", radius: 17, blur: 0.3, weight: 6 },
    [LARGE]: { fill: "#ccbbaa", ring: "#445566", radius: 29, blur: 0.3, weight: 6 },
};

/** What a bubble looks like once the engine evaluated its paint. */
interface Look {
    fill: string;
    ring: string;
    radius: unknown;
    blur: unknown;
    weight: unknown;
}

/** A colour as the engine holds it once evaluated: premultiplied channels, 0 to 1. */
interface Rgba {
    r: number;
    g: number;
    b: number;
    a: number;
}

/** The members of `GeoLeaf` this spec calls. */
interface Api extends ThemeSelectorApi {
    Core: {
        getMap(): {
            getNativeMap(): EngineMap;
            addGeoJSONLayer(
                id: string,
                data: FeatureCollection,
                options: { cluster: boolean; clusterRadius: number }
            ): unknown;
        };
    };
    Layers: {
        getFeatureCount(layerId: string): number;
        setVisibility(layerId: string, visible: boolean, origin: string): unknown;
        create(config: {
            id: string;
            label: string;
            inlineData: FeatureCollection;
            clustering: { enabled: boolean; style: Record<string, unknown> };
        }): Promise<unknown>;
    };
    Baselayers: {
        registerBaseLayer(
            name: string,
            definition: { id: string; label: string; type: string; style: string }
        ): unknown;
        setBaseLayer(name: string): unknown;
    };
}

/** Two groups of points 5° apart, each within 0.02°. */
function points(): FeatureCollection {
    const pack = (count: number, [x, y]: [number, number]): FeatureCollection["features"] =>
        Array.from({ length: count }, (_, i) => ({
            type: "Feature",
            properties: { id: `g${count}-${i}`, name: `g${count}-${i}` },
            geometry: {
                type: "Point",
                coordinates: [x + (i % 11) * 0.002, y + Math.floor(i / 11) * 0.002],
            },
        }));
    return {
        type: "FeatureCollection",
        features: [...pack(SMALL, [-62, -34]), ...pack(LARGE, [-57, -34])],
    };
}

/** Boots on the points, shows the layer and frames both groups. */
async function boot(page: Page, context: BrowserContext): Promise<void> {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    // Routes on the CONTEXT: the GeoJSON loader fetches from a Web Worker.
    await context.route(`**${layerDataPath(CLUSTERED)}**`, (route) =>
        route.fulfill({ contentType: "application/geo+json", body: JSON.stringify(points()) })
    );
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.modules["cluster"] = { ...bundle.modules["cluster"], style: STYLE };
        // The page starts on a theme that shows the layer, and the layer clusters at every zoom:
        // a zoom past which the profile stops clustering it would leave no bubble to read where
        // both groups are framed.
        bundle.themes.defaultTheme = THEME.id;
        bundleLayer(bundle, CLUSTERED).clustering = { enabled: true };
    });
    await page.goto("/");
    await page.waitForFunction(
        ([id, count]) => {
            try {
                return (window as Win<Api>).GeoLeaf.Layers.getFeatureCount(id) === count;
            } catch {
                return false;
            }
        },
        [LAYER, SMALL + LARGE] as const,
        { timeout: WAIT_MS }
    );
    expect(witness.served, "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);
    await awaitSettledCamera(page);
    await show(page, LAYER);
}

async function show(page: Page, layer: string): Promise<void> {
    await page.evaluate((id) => {
        const G = (window as Win<Api>).GeoLeaf;
        G.Layers.setVisibility(id, true, "user");
        G.Core.getMap()
            .getNativeMap()
            .fitBounds(
                [
                    [-64, -36],
                    [-55, -32],
                ],
                { animate: false, padding: 40 }
            );
    }, layer);
}

/** The evaluated look of a layer's bubbles, by number of points. */
function bubbles(page: Page, layer: string): Promise<Record<string, Look> | null> {
    return page.evaluate((id) => {
        const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const hex = (value: unknown): string => {
            const c = value as Rgba;
            return `#${[c.r, c.g, c.b]
                .map((v) =>
                    Math.round((v / (c.a || 1)) * 255)
                        .toString(16)
                        .padStart(2, "0")
                )
                .join("")}`;
        };
        const layerId = `gl-${id}-clusters`;
        if (!map.getLayer(layerId)) return null;
        return Object.fromEntries(
            map.queryRenderedFeatures({ layers: [layerId] }).map((f) => {
                const paint: Record<string, unknown> = { ...f.layer.paint };
                return [
                    String(f.properties["point_count"]),
                    {
                        fill: hex(paint["circle-color"]),
                        ring: hex(paint["circle-stroke-color"]),
                        radius: paint["circle-radius"],
                        blur: paint["circle-blur"],
                        weight: paint["circle-stroke-width"],
                    },
                ];
            })
        );
    }, layer);
}

async function expectBubbles(
    page: Page,
    layer: string,
    look: Record<string, Look>,
    message: string
): Promise<void> {
    await expect.poll(() => bubbles(page, layer), { timeout: WAIT_MS, message }).toEqual(look);
}

test("🛑 a layer's clusters take the profile's style, through a basemap switch and a theme", async ({
    page,
    context,
}) => {
    await boot(page, context);
    await expectBubbles(page, LAYER, OF_PROFILE, "le style du profil n'est pas dessiné");

    // A vector basemap replaces the whole style: the adapter carries its layers into the new one.
    await context.route(`**/${STYLE_NAME}.json`, (route) =>
        route.fulfill({
            json: {
                version: 8,
                name: STYLE_NAME,
                sources: {},
                layers: [
                    { id: "bg", type: "background", paint: { "background-color": "#e8eef2" } },
                ],
            },
        })
    );
    await page.evaluate((name) => {
        const bl = (window as Win<Api>).GeoLeaf.Baselayers;
        bl.registerBaseLayer(name, {
            id: name,
            label: name,
            type: "maplibre",
            style: `/${name}.json`,
        });
        bl.setBaseLayer(name);
    }, STYLE_NAME);
    await page.waitForFunction(
        (name) =>
            (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().getStyle()?.name === name,
        STYLE_NAME,
        { timeout: WAIT_MS }
    );
    await expectBubbles(page, LAYER, OF_PROFILE, "la bascule de fond a perdu le style");

    await page.evaluate(
        async ([away, back]) => {
            await (window as Win<Api>).GeoLeaf.ThemeSelector.setTheme(away);
            await (window as Win<Api>).GeoLeaf.ThemeSelector.setTheme(back);
        },
        [AWAY.id, THEME.id] as const
    );
    await show(page, LAYER);
    await expectBubbles(page, LAYER, OF_PROFILE, "le changement de thème a perdu le style");
});

test("🛑 a layer's own style wins key by key, and a layer made by the adapter follows the profile", async ({
    page,
    context,
}) => {
    await boot(page, context);
    const made = await page.evaluate(async (data) => {
        const G = (window as Win<Api>).GeoLeaf;
        await G.Layers.create({
            id: "e2e-own",
            label: "own",
            inlineData: data,
            clustering: { enabled: true, style: { color: "#112233", weight: 4 } },
        });
        G.Core.getMap().addGeoJSONLayer("e2e-direct", data, { cluster: true, clusterRadius: 80 });
        return true;
    }, points());
    expect(made).toBe(true);
    await show(page, "e2e-own");

    const own = Object.fromEntries(
        Object.entries(OF_PROFILE).map(([n, look]) => [n, { ...look, ring: "#112233", weight: 4 }])
    );
    await expectBubbles(page, "e2e-own", own, "la surcharge de la couche n'est pas dessinée");
    await expectBubbles(page, "e2e-direct", OF_PROFILE, "la couche directe ignore le profil");
});
