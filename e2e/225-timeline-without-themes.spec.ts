/**
 * 225 — THE TIMELINE OF A PROFILE WITHOUT THEMES, as an assistant writes one: every layer is on from
 * the start, and nothing announces when a layer holds what it dates.
 *
 * Two layers the timeline used to miss there: areas whose dated columns come from a joined table that
 * answers late, and a map made of images only, one layer per period.
 *
 * Target: deploy-full.
 */
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    positionInExtent,
    profilePath,
    rewriteBundle,
    type LayerConfig,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

type Api = CoreMapApi;

const AREAS = "e2e-dated-areas";
const TILE_HOST = "https://e2e-tiles.invalid";
const YEARS = ["2001", "2002", "2003"];
const COLORS = ["#112233", "#445566", "#778899"];
/** How long the joined table is held back: long after the layer is announced. */
const TABLE_DELAY = 1_500;

/** One value per year: the first area goes up a class each year, the second comes down. */
const VALUES = { west: [10, 20, 30], east: [30, 20, 10] };

/** A 1×1 PNG: a valid answer for any tile. */
const PIXEL = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64"
);

/** A square of the reference extent, from its left edge. */
function area(code: string, left: number): Record<string, unknown> {
    const at = (x: number, y: number): [number, number] => {
        const { lng, lat } = positionInExtent(x, y);
        return [lng, lat];
    };
    const ring = [
        at(left, 0.4),
        at(left + 0.1, 0.4),
        at(left + 0.1, 0.6),
        at(left, 0.6),
        at(left, 0.4),
    ];
    return {
        type: "Feature",
        id: code,
        geometry: { type: "Polygon", coordinates: [ring] },
        properties: { code },
    };
}

/** The areas, and the table their dated columns come from. */
const joined: LayerConfig = {
    id: AREAS,
    label: "Aires datées",
    geometry: "polygon",
    zIndex: 60,
    data: { file: "areas.geojson" },
    join: {
        table: {
            url: `${profilePath().replace(/^\//, "")}/layers/${AREAS}/data/table.csv`,
            format: "csv",
        },
        on: { feature: "code", table: "code" },
        fields: Object.fromEntries(
            YEARS.map((year) => [`y${year}`, { column: `y${year}`, type: "number" }])
        ),
    },
    time: { as: "value", columns: Object.fromEntries(YEARS.map((year) => [year, `y${year}`])) },
    styles: {
        directory: "styles",
        default: "default.json",
        available: [{ id: "default", label: "Aires datées", file: "default.json" }],
    },
};

const images: LayerConfig[] = YEARS.map((year, i) => ({
    id: `e2e-images-${year}`,
    label: `Images ${year}`,
    zIndex: 10 + i,
    data: { raster: { kind: "xyz", url: `${TILE_HOST}/${year}/{z}/{x}/{y}.png` } },
    time: { from: year },
}));

/** Boots the reference profile with these layers alone, and no theme. */
async function open(context: BrowserContext, page: Page, layers: LayerConfig[]): Promise<void> {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await context.route(`${TILE_HOST}/**`, (route) =>
        route.fulfill({ status: 200, contentType: "image/png", body: PIXEL })
    );
    await context.route(`**${profilePath()}/layers/${AREAS}/data/areas.geojson**`, (route) =>
        route.fulfill({
            json: {
                type: "FeatureCollection",
                features: [area("west", 0.35), area("east", 0.55)],
            },
        })
    );
    await context.route(`**${profilePath()}/layers/${AREAS}/data/table.csv**`, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, TABLE_DELAY));
        const rows = Object.entries(VALUES).map(([code, values]) => [code, ...values].join(","));
        await route.fulfill({
            contentType: "text/csv",
            body: [`code,${YEARS.map((y) => `y${y}`).join(",")}`, ...rows].join("\n"),
        });
    });
    const witness = await rewriteBundle(context, (bundle) => {
        const file = bundle["layersFile"] as { layers: { id: string; configFile: string }[] };
        file.layers = layers.map(({ id }) => ({
            id,
            configFile: `layers/${id}/${id}_config.json`,
        }));
        bundle.layerConfigs = Object.fromEntries(layers.map((layer) => [layer.id, layer]));
        bundle.layerStyleDocuments = {
            [AREAS]: {
                default: {
                    id: "default",
                    label: "Aires datées",
                    style: { fillOpacity: 1, weight: 0 },
                    classes: { field: "value", method: "equal", count: 3, colors: COLORS },
                },
            },
        };
        (bundle as { themes: unknown }).themes = {};
        bundle.modules["timeline"] = { fadeSeconds: 0.2 };
    });
    await installSignals(page);
    await bootPage(page);
    expect(witness.served, "the spec's bundle was served").toBeGreaterThan(0);
    await expect(page.locator(".gl-timeline")).toBeVisible({ timeout: 20_000 });
}

/** The fill colour each area is drawn in. */
async function colours(page: Page): Promise<Record<string, string>> {
    return page.evaluate((source) => {
        const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const out: Record<string, string> = {};
        for (const f of map.queryRenderedFeatures()) {
            if (f.layer.type !== "fill" || !String(f.source).includes(source)) continue;
            const paint = f.layer.paint as { "fill-color"?: { r: number; g: number; b: number } };
            const c = paint["fill-color"];
            const code = f.properties["code"] as string | undefined;
            if (!c || !code) continue;
            const hex = [c.r, c.g, c.b].map((v) =>
                Math.round(v * 255)
                    .toString(16)
                    .padStart(2, "0")
            );
            out[code] = `#${hex.join("")}`;
        }
        return out;
    }, AREAS);
}

/** The periods whose images the map draws. */
async function drawnPeriods(page: Page): Promise<string[]> {
    return page.evaluate((host) => {
        const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const { layers, sources } = map.getStyle();
        return layers.flatMap((layer) => {
            if (layer.type !== "raster" || layer.layout?.visibility === "none") return [];
            const source = sources[layer.source];
            const url = source?.type === "raster" ? (source.tiles?.[0] ?? "") : "";
            return url.startsWith(host) ? [new URL(url).pathname.split("/")[1] ?? ""] : [];
        });
    }, TILE_HOST);
}

const next = (page: Page) => page.getByRole("button", { name: "Date suivante" });
const shown = (page: Page) => page.locator(".gl-timeline__date");

test("a table that answers late: every area takes the colour of the date", async ({
    context,
    page,
}) => {
    await open(context, page, [joined]);
    for (const [i, year] of YEARS.entries()) {
        await expect(shown(page)).toHaveText(year);
        await expect
            .poll(() => colours(page), { message: `the colours of ${year}` })
            .toEqual({ west: COLORS[i], east: COLORS[2 - i] });
        if (i < YEARS.length - 1) await next(page).click();
    }
});

test("a map of images only: one period at a time", async ({ context, page }) => {
    await open(context, page, images);
    for (const [i, year] of YEARS.entries()) {
        await expect(shown(page)).toHaveText(year);
        await expect
            .poll(() => drawnPeriods(page), { message: `the images of ${year}, alone` })
            .toEqual([year]);
        if (i < YEARS.length - 1) await next(page).click();
    }
});
