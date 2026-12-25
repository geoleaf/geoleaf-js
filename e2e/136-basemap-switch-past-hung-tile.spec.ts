// A tile that never answers blocks neither a basemap switch nor a layer waiting for the style —
// measured on the delivered bundle, in the real MapLibre.
//
// 🛑 THE DEFECT. The engine sets no deadline on a tile request: a tile whose server never answers
// stays `loading`, its source is never "loaded", `isStyleLoaded()` stays false — and once the
// other requests have settled, the map emits nothing more. GeoLeaf deferred a basemap switch, and
// the raster and vector-tile capabilities their `addSource`, until `isStyleLoaded()` held: the
// wait was never woken. Seen on a vector basemap with relief, tilted, whose tile server left a
// few concurrent requests unanswered: the user switched back to a raster basemap and was left on
// a map with no basemap at all, the selector showing the one they had asked for.
//
// What the engine requires before `addSource` / `addLayer` is the style ITSELF loaded, not its
// tiles. The fixture's tiles are HELD for the whole test, never answered: the window is certain.

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";

// `full`: the raster-layer capability is not in the `core` build.
test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** What this spec calls on the page. */
interface Api extends CoreMapApi {
    Baselayers: {
        getActiveKey(): string | null;
        registerBaseLayer(
            key: string,
            basemap: { type: string; label: string; style: string }
        ): void;
        setBaseLayer(key: string): void;
    };
    Layers: {
        create(config: {
            id: string;
            label: string;
            data: { raster: { kind: string; url: string } };
        }): Promise<unknown>;
    };
}

/** `window` with the basemap changes the spec records. */
type ProbeWin = Win<Api> & { __e2eChanges: string[] };

const KEY_HUNG = "e2e-hung-tiles";
const STYLE_PATH = "/__e2e__/hung-tiles-style.json";
const TILE_PATH = "/__e2e__/hung-tiles/";
const RASTER_PATH = "/__e2e__/raster-past-hung/";
const STYLE_NAME = "e2e-hung-tiles";
const RASTER_LAYER = "e2e-raster-past-hung";
const WAIT_MS = 30_000;
/** Well under the safety deadline on the wait: the fix must not be that deadline. */
const SETTLE_MS = 5_000;

/** A 1×1 transparent PNG — a valid raster tile for any `{z}/{x}/{y}`. */
const PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64"
);

/**
 * A background and one fill over a vector source whose tiles never answer.
 *
 * @param origin The page's origin.
 */
function hungStyle(origin: string) {
    return {
        version: 8,
        name: STYLE_NAME,
        sources: {
            "e2e-hung": {
                type: "vector",
                tiles: [`${origin}${TILE_PATH}{z}/{x}/{y}.pbf`],
                minzoom: 0,
                maxzoom: 14,
            },
        },
        layers: [
            {
                id: "e2e-hung-background",
                type: "background",
                paint: { "background-color": "#eef" },
            },
            { id: "e2e-hung-fill", type: "fill", source: "e2e-hung", "source-layer": "x" },
        ],
    };
}

/**
 * Boots, lands the fixture basemap, and waits until its tiles hold `isStyleLoaded()` false.
 *
 * @param page The test's page.
 * @param context The test's browser context.
 * @returns The basemap active at boot.
 */
async function landOnHungTiles(page: Page, context: BrowserContext): Promise<string> {
    let held = 0;
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await context.route(`**${STYLE_PATH}*`, (route) =>
        route.fulfill({ json: hungStyle(new URL(route.request().url()).origin) })
    );
    // Held for the whole test: no tile of the fixture ever answers.
    await context.route(`**${TILE_PATH}**`, () => {
        held += 1;
        return new Promise<void>(() => {});
    });
    await context.route(`**${RASTER_PATH}**`, (route) =>
        route.fulfill({ body: PNG, contentType: "image/png" })
    );
    await armAppReadyWitness(page);
    await page.goto("/");
    await waitAppReadyWitness(page);
    await page.waitForFunction(
        () => !!(window as Win<Api>).GeoLeaf.Baselayers.getActiveKey(),
        null,
        { timeout: WAIT_MS }
    );
    const bootKey = await page.evaluate(
        ({ key, path }) => {
            const w = window as ProbeWin;
            const G = w.GeoLeaf;
            const boot = G.Baselayers.getActiveKey();
            w.__e2eChanges = [];
            document.addEventListener("geoleaf:basemap:change", (e) =>
                w.__e2eChanges.push((e as CustomEvent<{ key: string }>).detail.key)
            );
            G.Baselayers.registerBaseLayer(key, {
                type: "maplibre",
                label: "Tuiles sans réponse",
                style: location.origin + path,
            });
            G.Baselayers.setBaseLayer(key);
            return boot;
        },
        { key: KEY_HUNG, path: STYLE_PATH }
    );
    // The wait above saw an active basemap: narrowed for the compiler, never reached.
    if (!bootKey) throw new Error("no basemap active at boot");
    await page.waitForFunction((key) => (window as ProbeWin).__e2eChanges.includes(key), KEY_HUNG, {
        timeout: WAIT_MS,
    });
    await expect.poll(() => held, { timeout: WAIT_MS }).toBeGreaterThan(0);
    // The witness: the fixture holds the condition the defect needs.
    const witness = await page.evaluate(() => {
        const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        return { name: native.getStyle().name, styleLoaded: native.isStyleLoaded() };
    });
    expect(witness, "témoin : le style posé, ses tuiles en attente").toEqual({
        name: STYLE_NAME,
        styleLoaded: false,
    });
    return bootKey;
}

test.describe("136 — a tile that never answers", () => {
    test("le retour vers le fond raster du démarrage aboutit", async ({ page, context }) => {
        test.setTimeout(90_000);
        const bootKey = await landOnHungTiles(page, context);
        expect(bootKey, "le fond du démarrage").not.toBe(KEY_HUNG);

        await page.evaluate((key) => {
            (window as ProbeWin).__e2eChanges = [];
            (window as ProbeWin).GeoLeaf.Baselayers.setBaseLayer(key);
        }, bootKey);

        await expect
            .poll(() => page.evaluate(() => (window as ProbeWin).__e2eChanges), {
                message: "la bascule attend encore des tuiles qui ne répondront jamais",
                timeout: SETTLE_MS,
            })
            .toEqual([bootKey]);
        expect(
            await page.evaluate(() => (window as Win<Api>).GeoLeaf.Baselayers.getActiveKey())
        ).toBe(bootKey);
    });

    test("une couche image ajoutée pendant l'attente est posée", async ({ page, context }) => {
        test.setTimeout(90_000);
        await landOnHungTiles(page, context);

        // Not awaited: before the fix, the creation never settles.
        await page.evaluate(
            ({ id, path }) => {
                void (window as Win<Api>).GeoLeaf.Layers.create({
                    id,
                    label: "E2E — image",
                    data: {
                        raster: {
                            kind: "xyz",
                            url: `${location.origin}${path}{z}/{x}/{y}.png`,
                        },
                    },
                });
            },
            { id: RASTER_LAYER, path: RASTER_PATH }
        );

        await expect
            .poll(
                () =>
                    page.evaluate((id) => {
                        const G = (window as Win<Api>).GeoLeaf;
                        return !!G.Core.getMap().getNativeMap().getLayer(`gl-${id}-raster`);
                    }, RASTER_LAYER),
                {
                    message: "la couche image attend encore des tuiles qui ne répondront jamais",
                    timeout: SETTLE_MS,
                }
            )
            .toBe(true);
    });
});
