/**
 * 69 — WHAT READS A LAYER FOLLOWS ITS UNIT MUTATIONS, AND EDITING DOES NOT LIFT ITS FILTER
 *
 * 🛑 THE TWO DEFECTS, traced on 27/09/2026 while settling the editor's creations.
 *
 * ① The layer store (`GeoLeaf.Layers`) changes by unit mutations — a creation, an edit, a
 *   deletion, a restore — and announced none of them. What derives from the store did not
 *   follow: an open table kept its rows until the next filter or visibility change, and an
 *   active filter was not re-applied — on its GPU path a new feature was absent from the id list
 *   of its `match`, so HIDDEN even when it passed.
 * ② Editing a feature hides its original by a layer filter, and the panel's filter, on its GPU
 *   path, IS a layer filter on the same layer: selecting a feature under an active filter put
 *   every filtered-out feature back on the map, and releasing it cleared the filter outright,
 *   while the panel still said a filter was active.
 *
 * The layer is a line layer of the reference profile, read from a local file and not clustered,
 * served here as ten straight lines carrying a unique `properties.id` — the conditions of the
 * filter's GPU path: on the re-feed path, the second defect cannot happen. The served bundle is
 * rewritten to start on a theme that shows it, to make it editable and tabled, and to put it in
 * the scope of the panel's text search. Each test was seen red on the bundle built before the
 * fix.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import { armEditor } from "./helpers/editor.js";
import type { EarlyWin, EngineMap, PluginsApi, StoredFeature, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    filterField,
    layerDataPath,
    layerWith,
    positionInExtent,
    rewriteBundle,
    themeShowing,
    titleProperty,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

const LAYER = layerWith(
    { geometry: "polyline", localFile: true, titled: true, clustered: false },
    "une couche de lignes titrée, à fichier local, sans regroupement"
);
/** The property the lines carry their name in: the layer's own title property. */
const TITLE = titleProperty(LAYER);
/** The panel's text search, as the profile declares it. */
const SEARCH = filterField("text");
/** North-west end of the fan of lines: a place of the extent away from the profile's data. */
const ORIGIN = positionInExtent(0.45, 0.25);
const COUNT = 10;
const TARGET = "Route E2E 3";
const WAIT_MS = 20_000;

/** One of the served lines. */
interface Line {
    type: "Feature";
    properties: Record<string, string>;
    geometry: { type: "LineString"; coordinates: [number, number][] };
}

/** The served collection. */
interface Lines {
    type: "FeatureCollection";
    features: Line[];
}

/** The drawing engine's source, read through whichever of its two faces is there. */
interface DrawnSource {
    serialize?: () => { data?: { features?: unknown[] } };
    _data?: { features?: unknown[] };
}

/** What this spec calls on the page. */
interface Api extends PluginsApi {
    Core: {
        getMap(): {
            getNativeMap(): EngineMap;
            getLayerRegistry(): { getSubLayerIds(layerId: string): string[] };
        };
    };
    Layers: {
        getFeatureCount(layerId: string): number;
        getFeatures(layerId: string): StoredFeature[];
        setVisibility(layerId: string, visible: boolean, origin: string): void;
        addFeature(layerId: string, feature: Line): unknown;
    };
    Filter: {
        isEnabled(): boolean;
        applyFilter(state: { fields: { id: string; kind: string; text: string }[] }): void;
    };
    GeoJSON: { updateLayerData(layerId: string, collection: Lines): unknown };
    Table: { setLayer(layerId: string): void };
}

/** Ten parallel lines, 0.05° apart — ids `r-0`…`r-9`, names `Route E2E 0`…`Route E2E 9`. */
function lines(): Lines {
    return {
        type: "FeatureCollection",
        features: Array.from({ length: COUNT }, (_, i) => line(`r-${i}`, `Route E2E ${i}`, i)),
    };
}

/** A straight five-vertex line, the `row`-th of the fan. */
function line(id: string, name: string, row: number): Line {
    const lat = ORIGIN.lat - row * 0.05;
    return {
        type: "Feature",
        properties: { id, [TITLE]: name },
        geometry: {
            type: "LineString",
            coordinates: [0, 1, 2, 3, 4].map((k): [number, number] => [ORIGIN.lng + k * 0.1, lat]),
        },
    };
}

/**
 * Serves the ten lines, and makes the layer editable, tabled and searched by the panel's text
 * field. Routes on the CONTEXT: the GeoJSON loader fetches from a Web Worker.
 *
 * @returns The witness of the rewrite: a bundle served as shipped would leave the layer
 *   neither editable nor in the search's scope.
 */
async function armLayer(context: BrowserContext): Promise<{ served: number }> {
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        const cfg = bundleLayer(bundle, LAYER);
        cfg.edition = { create: true, update: true, delete: true };
        cfg.editableGeometryTypes = ["LineString"];
        cfg.interactiveShape = true;
        cfg.table = {
            enabled: true,
            columns: [{ field: `properties.${TITLE}`, label: "Nom" }],
        };
        // The layer is kept unclustered, as the profile declares it: the filter takes the GPU
        // path this spec is about.
        //
        // The profile scopes its text search to the layers it lists: this one joins them, and
        // the search reads the property the lines are named in.
        const fields = bundle.modules["filter"]?.["fields"];
        const text = (Array.isArray(fields) ? fields : []).find(
            (f: { id?: string }) => f.id === SEARCH.id
        ) as { layers?: string[]; searchFields?: string[] } | undefined;
        if (!text) throw new Error("le bundle ne porte plus le champ de recherche textuelle");
        if (text.layers && !text.layers.includes(LAYER.id)) text.layers.push(LAYER.id);
        text.searchFields = [...new Set([...(text.searchFields ?? []), `properties.${TITLE}`])];
    });
    await context.route(`**${layerDataPath(LAYER)}**`, (route) =>
        route.fulfill({ contentType: "application/geo+json", body: JSON.stringify(lines()) })
    );
    return witness;
}

/** Boots, shows the layer, and frames the ten lines once the boot's camera work is over. */
async function boot(page: Page): Promise<void> {
    await page.goto("/");
    await page.waitForFunction(
        (id) => {
            const w = window as EarlyWin<Partial<Api>>;
            try {
                return (
                    w.GeoLeaf?.Filter?.isEnabled() === true &&
                    (w.GeoLeaf.Layers?.getFeatureCount(id) ?? 0) > 0
                );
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
            ORIGIN.lng - 0.1,
            ORIGIN.lat - 0.55,
            ORIGIN.lng + 0.5,
            ORIGIN.lat + 0.05,
        ] as const
    );
    await expect
        .poll(async () => (await renderedNames(page)).length, {
            timeout: WAIT_MS,
            message: "les dix lignes ne sont jamais dessinées",
        })
        .toBe(COUNT);
}

/**
 * The distinct names MapLibre renders on the layer's OWN sub-layers — an edit copy lives in
 * the drawing engine's layers, not here.
 */
function renderedNames(page: Page): Promise<string[]> {
    return page.evaluate(
        ([id, title]) => {
            const adapter = (window as Win<Api>).GeoLeaf.Core.getMap();
            const map = adapter.getNativeMap();
            const layers = adapter
                .getLayerRegistry()
                .getSubLayerIds(id)
                .filter((l) => map.getLayer(l));
            const names = new Set(
                map.queryRenderedFeatures({ layers }).map((f) => String(f.properties[title] ?? ""))
            );
            return [...names].sort();
        },
        [LAYER.id, TITLE] as const
    );
}

/** Applies the panel's text search. */
function search(page: Page, text: string): Promise<void> {
    return page.evaluate(
        ([fieldId, t]) => {
            (window as Win<Api>).GeoLeaf.Filter.applyFilter({
                fields: [{ id: fieldId, kind: "text", text: t }],
            });
        },
        [SEARCH.id, text] as const
    );
}

/** Adds a feature through the store's unit mutation. */
function addFeature(page: Page, feature: Line): Promise<unknown> {
    return page.evaluate(([id, f]) => (window as Win<Api>).GeoLeaf.Layers.addFeature(id, f), [
        LAYER.id,
        feature,
    ] as const);
}

/**
 * Rewrites the layer's WHOLE collection around `GeoLeaf.Layers` — what a real-time tick, an OGC
 * auto-refresh or a host calling `GeoLeaf.GeoJSON.updateLayerData` does.
 */
function writeWholeCollection(page: Page, features: Line[]): Promise<unknown> {
    return page.evaluate(
        ([id, list]) =>
            (window as Win<Api>).GeoLeaf.GeoJSON.updateLayerData(id, {
                type: "FeatureCollection",
                features: [...list],
            }),
        [LAYER.id, features] as const
    );
}

/** The witness of the bundle's rewrite, read by every test once the page has booted. */
let rewritten: { served: number };

test.beforeEach(async ({ context }) => {
    // The basemap is not this spec's subject: its third-party latency must not decide it.
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    rewritten = await armLayer(context);
});

test.afterEach(() => {
    expect(rewritten.served, "le bundle servi n'a pas été réécrit").toBeGreaterThan(0);
});

test("[layers] une entité ajoutée sous un filtre actif est jugée par le filtre", async ({
    page,
}) => {
    await boot(page);
    await search(page, TARGET);
    await expect.poll(() => renderedNames(page), { timeout: WAIT_MS }).toEqual([TARGET]);

    // Passes the search — its name contains the searched text.
    await addFeature(page, line("r-10", `${TARGET} bis`, 10.5));
    // Fails it — must stay hidden whatever path the filter takes.
    await addFeature(page, line("r-11", "Autre route", 11));

    // Before the fix: the new feature was absent from the filter's id list, hence hidden.
    await expect
        .poll(() => renderedNames(page), {
            timeout: WAIT_MS,
            message: "le filtre actif n'a pas jugé l'entité ajoutée",
        })
        .toEqual([TARGET, `${TARGET} bis`]);
});

test("[layers] le tableau ouvert suit une entité ajoutée", async ({ page }) => {
    await boot(page);
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("table"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<Partial<Api>>).GeoLeaf?.Table === "object"
    );
    await page.evaluate(() => {
        document.querySelector<HTMLElement>('[data-gl-toolbar-action="table"]')?.click();
    });
    await expect(page.locator(".gl-table-panel")).toBeAttached({ timeout: WAIT_MS });
    await page.evaluate((id) => (window as Win<Api>).GeoLeaf.Table.setLayer(id), LAYER.id);
    const rows = page.locator("tr[data-feature-id]");
    await expect(rows).toHaveCount(COUNT, { timeout: WAIT_MS });

    await addFeature(page, line("r-10", "Route ajoutée", 10.5));

    // Before the fix: ten rows until the next filter or visibility change.
    await expect(rows, "le tableau ouvert n'a pas suivi l'ajout").toHaveCount(COUNT + 1, {
        timeout: WAIT_MS,
    });
});

// ── ③ A writer of the whole collection changed the store and announced nothing ───────────────
//
// The event of ① left from the calls of `GeoLeaf.Layers` alone. A real-time tick, an OGC
// auto-refresh and a host's own `GeoLeaf.GeoJSON.updateLayerData` rewrite the same store around
// it: the two subscribers stayed stale until the user's next gesture.

test("[geojson] une collection réécrite sous un filtre actif est jugée par le filtre", async ({
    page,
}) => {
    await boot(page);
    await search(page, TARGET);
    await expect.poll(() => renderedNames(page), { timeout: WAIT_MS }).toEqual([TARGET]);

    await writeWholeCollection(page, [
        ...lines().features,
        // Passes the search — its name contains the searched text.
        line("r-10", `${TARGET} bis`, 10.5),
        // Fails it — must stay hidden.
        line("r-11", "Autre route", 11),
    ]);

    // Before the fix: the filter's id list was never rebuilt, so the passing newcomer stayed
    // hidden.
    await expect
        .poll(() => renderedNames(page), {
            timeout: WAIT_MS,
            message: "le filtre actif n'a pas rejugé la collection réécrite",
        })
        .toEqual([TARGET, `${TARGET} bis`]);
});

test("[geojson] le tableau ouvert suit une collection réécrite", async ({ page }) => {
    await boot(page);
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("table"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<Partial<Api>>).GeoLeaf?.Table === "object"
    );
    await page.evaluate(() => {
        document.querySelector<HTMLElement>('[data-gl-toolbar-action="table"]')?.click();
    });
    await expect(page.locator(".gl-table-panel")).toBeAttached({ timeout: WAIT_MS });
    await page.evaluate((id) => (window as Win<Api>).GeoLeaf.Table.setLayer(id), LAYER.id);
    const rows = page.locator("tr[data-feature-id]");
    await expect(rows).toHaveCount(COUNT, { timeout: WAIT_MS });

    await writeWholeCollection(page, [...lines().features, line("r-10", "Route ajoutée", 10.5)]);

    // Before the fix: ten rows until the next filter or visibility change.
    await expect(rows, "le tableau ouvert n'a pas suivi la collection réécrite").toHaveCount(
        COUNT + 1,
        { timeout: WAIT_MS }
    );
});

test("[editor] éditer une entité sous un filtre actif ne lève pas le filtre", async ({ page }) => {
    await boot(page);
    await search(page, TARGET);
    await expect.poll(() => renderedNames(page), { timeout: WAIT_MS }).toEqual([TARGET]);

    await armEditor(page);
    const mid = await page.evaluate(
        ([id, title, name]) => {
            const G = (window as Win<Api>).GeoLeaf;
            const map = G.Core.getMap().getNativeMap();
            const f = G.Layers.getFeatures(id).find((x) => x.properties?.[title] === name);
            if (!f) throw new Error(`aucune ligne « ${name} » dans la couche`);
            const p = map.project((f.geometry.coordinates as [number, number][])[2] ?? [0, 0]);
            const rect = map.getContainer().getBoundingClientRect();
            return { x: p.x + rect.left, y: p.y + rect.top };
        },
        [LAYER.id, TITLE, TARGET] as const
    );
    await page.mouse.click(mid.x, mid.y);
    await page.waitForFunction(
        () => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const src = map.getSource("td-linestring") as DrawnSource | undefined;
            const data = src?.serialize?.()?.data ?? src?._data;
            return (data?.features?.length ?? 0) > 0;
        },
        null,
        { timeout: 10_000 }
    );

    // During the edit: the original is hidden for its copy, and the filtered-out lines stay
    // hidden. Before the fix, every one of them came back.
    await expect
        .poll(() => renderedNames(page), {
            timeout: WAIT_MS,
            message: "sélectionner une entité a levé le filtre du panneau",
        })
        .toEqual([]);

    // Released unchanged: the original comes back, and only it.
    await page.keyboard.press("Enter");
    await expect
        .poll(() => renderedNames(page), {
            timeout: WAIT_MS,
            message: "relâcher l'entité a effacé le filtre du panneau",
        })
        .toEqual([TARGET]);
});
