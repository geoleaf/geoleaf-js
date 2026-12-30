/**
 * 234 — ONE WAY TO ADD A POINT, AND IT LOSES NOTHING
 *
 * The menu held two ways to capture a point: the drawing tool, and a function of its own that alone
 * asked before doubling a feature. The drawing tool now asks too, and it is the only way left.
 *
 * What is proven on the real engine: a point drawn on top of a feature asks first, giving up leaves
 * nothing on the map, "modify" selects the feature that was there, and elsewhere the form opens at
 * once.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { armShape, loadEditor } from "./helpers/editor.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, EarlyWin, LayersApi, PluginsApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    defaultTheme,
    layerWith,
    rewriteBundle,
    themeShowing,
    titleProperty,
    visibleLayerIds,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

const LAYER = layerWith(
    { geometry: "point", localFile: true, titled: true, clustered: false },
    "une couche de points titrée, à fichier local, sans regroupement"
);
const TITLE = titleProperty(LAYER);
const ENDPOINT = "https://backend.test/captures";
const QUESTION = ".gl-form-modal-confirm";
const FORM = `.gl-form-modal-panel:not(${QUESTION})`;

type Api = CoreMapApi & PluginsApi & LayersApi;
interface Spot {
    x: number;
    y: number;
}

/** Centres the map on a feature of the layer, close enough for a pixel to be about a metre. */
async function goToFeature(page: Page): Promise<Spot> {
    return page.evaluate((id) => {
        const G = (window as Win<Api>).GeoLeaf;
        const map = G.Core.getMap().getNativeMap();
        const [feature] = G.Layers.getFeatures(id);
        if (feature?.geometry?.type !== "Point") throw new Error("the layer holds no point");
        const at = feature.geometry.coordinates as [number, number];
        map.jumpTo({ center: at, zoom: 17 });
        const { left, top } = map.getCanvas().getBoundingClientRect();
        const { x, y } = map.project(at);
        return { x: x + left, y: y + top };
    }, LAYER.id);
}

/** How many points the drawing engine holds. */
function drawnPoints(page: Page): Promise<number> {
    return page.evaluate(() => {
        const source = (window as Win<Api>).GeoLeaf.Core.getMap()
            .getNativeMap()
            .getSource("td-point") as
            { serialize(): { data?: { features?: unknown[] } } } | undefined;
        return source?.serialize().data?.features?.length ?? 0;
    });
}

test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await rewriteBundle(context, (bundle) => {
        if (!visibleLayerIds(defaultTheme()).includes(LAYER.id)) {
            bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        }
        const cfg = bundleLayer(bundle, LAYER);
        cfg.edition = { create: true, update: true, delete: true };
        cfg.editableGeometryTypes = ["Point"];
        cfg.write = {
            enabled: true,
            endpoint: ENDPOINT,
            dialect: "collection",
            geometryProperty: "geom",
            properties: [TITLE],
        };
        const fields = cfg.attributes?.fields ?? [];
        for (const field of fields) delete field.edit;
        const title = fields.find((f) => JSON.stringify(f).includes(TITLE));
        if (title) title.edit = {};
    });
    // The write is held by the device: what the spec reads is the layer's store.
    await context.route(`${ENDPOINT}**`, (route) => route.abort("internetdisconnected"));
    await page.goto("/");
    await page.waitForFunction(
        (id) => {
            try {
                const G = (window as EarlyWin<Partial<Api>>).GeoLeaf;
                return (G?.Layers?.getFeatureCount(id) ?? 0) > 0;
            } catch {
                return false;
            }
        },
        LAYER.id,
        { timeout: 20_000 }
    );
    await loadEditor(page);
});

test("the menu offers one way to add a point", async ({ page }) => {
    await armShape(page, "point");
    await expect(page.locator('[data-gl-function="editor.add-point"]')).toHaveCount(0);
});

test("🛑 a point drawn on a feature asks first; giving up leaves nothing", async ({ page }) => {
    await armShape(page, "point");
    const at = await goToFeature(page);
    await page.mouse.click(at.x + 12, at.y);
    const question = page.locator(QUESTION);
    await expect(question).toBeVisible({ timeout: 8000 });
    await expect(page.locator(FORM)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(question).toHaveCount(0);
    await expect(page.locator(FORM)).toHaveCount(0);
    await expect.poll(() => drawnPoints(page)).toBe(0);
});

test("« modify the existing one » selects it, and creates nothing", async ({ page }) => {
    await armShape(page, "point");
    const at = await goToFeature(page);
    await page.mouse.click(at.x + 12, at.y);
    await page
        .locator(QUESTION)
        .getByRole("button", {
            name: /^(Modifier l'existant|Edit the existing one|Edit existing)$/,
        })
        .click();
    await expect(page.locator(QUESTION)).toHaveCount(0);
    // The one shape the engine holds is the copy of the feature, under edition.
    await expect.poll(() => drawnPoints(page)).toBe(1);
});

test("away from any feature, the form opens without a question", async ({ page }) => {
    await armShape(page, "point");
    const at = await goToFeature(page);
    await page.mouse.click(at.x, at.y - 200);
    await expect(page.locator(FORM)).toBeVisible({ timeout: 8000 });
    await expect(page.locator(QUESTION)).toHaveCount(0);
});
