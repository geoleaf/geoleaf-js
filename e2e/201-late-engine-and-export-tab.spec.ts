/**
 * 201 — A CAPTURE IN THE QUEUE COMES BACK ON THE MAP, AND LEAVES FROM THE EXPORT TAB
 *
 * Two ways a queued capture looked lost after a reload:
 *
 * - the offline engine is a module of its own. Arrived after the boot, it counted the capture in
 *   the strip and never drew it, until the next reload;
 * - the Export tab of the cache window asked the EDITOR for the queue. The editor is loaded on
 *   demand: until someone opened it, the tab counted the capture and refused to send it.
 */
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { armDrainWitness, waitEngineArmed } from "./helpers/boot.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { EarlyWin, LayersApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    defaultTheme,
    layerWith,
    positionInExtent,
    rewriteBundle,
    themeShowing,
    titleProperty,
    visibleLayerIds,
} from "./helpers/reference-profile.js";

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
});

const LAYER = layerWith(
    { geometry: "point", localFile: true, titled: true, clustered: false },
    "une couche de points titrée, à fichier local, sans regroupement"
);
const TITLE = titleProperty(LAYER);
const HEART = positionInExtent(0.5, 0.5);
const ENDPOINT = "https://e2e-late.invalid/captures";
const CAPTURE = "saisie 201";

/** What this spec calls on the page. */
type Api = LayersApi & {
    Storage: { applyEdit(edit: unknown): Promise<{ entryId?: string; refused?: string }> };
    Editor?: unknown;
};

/** Lays the write target; `online` decides whether the server answers. */
async function layServer(context: BrowserContext): Promise<{ online: boolean; posts: number }> {
    const server = { online: false, posts: 0 };
    await context.route(`${ENDPOINT}**`, async (route) => {
        if (!server.online) return route.abort("internetdisconnected");
        server.posts += 1;
        return route.fulfill({
            status: 201,
            contentType: "application/json",
            body: '[{"id":7}]',
        });
    });
    await rewriteBundle(context, (bundle) => {
        if (!visibleLayerIds(defaultTheme()).includes(LAYER.id)) {
            bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        }
        const cfg = bundleLayer(bundle, LAYER);
        cfg.edition = { create: true, update: true, delete: true };
        cfg.write = {
            enabled: true,
            endpoint: ENDPOINT,
            dialect: "collection",
            geometryProperty: "geom",
            properties: [TITLE],
        };
    });
    return server;
}

/** Waits for the layer's own features: the boot is over, whatever the engine does. */
const waitLayer = (page: Page) =>
    page.waitForFunction(
        (id) => {
            try {
                const G = (window as EarlyWin<Partial<Api>>).GeoLeaf;
                return (G?.Layers?.getFeatureCount(id) ?? 0) > 0;
            } catch {
                return false;
            }
        },
        LAYER.id,
        { timeout: 30_000 }
    );

/** How many entities of the layer on the map carry the capture's title. */
const drawn = (page: Page) =>
    page.evaluate(
        ({ id, title, value }) =>
            (window as Win<Api>).GeoLeaf.Layers.getFeatures(id).filter(
                (f) => f.properties?.[title] === value
            ).length,
        { id: LAYER.id, title: TITLE, value: CAPTURE }
    );

test.describe("201 — la file après un rechargement", () => {
    let server: { online: boolean; posts: number };
    test.beforeEach(async ({ context, page }) => {
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
        server = await layServer(context);
        await armDrainWitness(page);
        await page.goto("/", { waitUntil: "domcontentloaded" });
        await waitEngineArmed(page);
        await page.evaluate(
            async ({ layer, title, value, at }) => {
                const done = await (window as Win<Api>).GeoLeaf.Storage.applyEdit({
                    layerId: layer,
                    kind: "create",
                    feature: {
                        type: "Feature",
                        geometry: { type: "Point", coordinates: [at.lng, at.lat] },
                        properties: { [title]: value },
                    },
                });
                if (!done.entryId) throw new Error(`applyEdit refusé : ${done.refused}`);
            },
            { layer: LAYER.id, title: TITLE, value: CAPTURE, at: HEART }
        );
        await expect(page.locator(".gl-sync-banner__pending")).toContainText("1");
    });

    test("🛑 le moteur arrive après la carte : la saisie revient, une seule fois", async ({
        page,
    }) => {
        let release = () => {};
        const arrived = new Promise<void>((resolve) => (release = resolve));
        let held = 0;
        await page.route("**/geoleaf-offline-engine-entry-*.js*", async (route) => {
            held += 1;
            await arrived;
            await route.continue();
        });
        await page.reload({ waitUntil: "domcontentloaded" });
        await waitLayer(page);
        // The witness of the lateness: the map is there, the capture is not.
        await page.waitForTimeout(1500);
        expect(held, "the engine's file was asked for, and held").toBeGreaterThan(0);
        expect(await drawn(page)).toBe(0);

        release();
        await expect.poll(() => drawn(page), { timeout: 20_000 }).toBe(1);
        // Later passes redraw the same record: still one.
        await waitEngineArmed(page);
        expect(await drawn(page)).toBe(1);
    });

    test("🛑 l'onglet Export envoie la saisie sans que l'éditeur ait été ouvert", async ({
        page,
    }) => {
        await page.reload({ waitUntil: "domcontentloaded" });
        await waitLayer(page);
        await waitEngineArmed(page);
        await page
            .locator('[data-gl-toolbar-action="offline-ui"]')
            .filter({ visible: true })
            .first()
            .click();
        const dialog = page.getByRole("dialog").filter({ has: page.getByRole("tablist") });
        await dialog.getByRole("tab", { name: /export/i }).click();
        const count = dialog.locator(".gl-cache-export__stats-count");
        await expect(count).toHaveText("1");
        expect(
            await page.evaluate(() => typeof (window as Win<Api>).GeoLeaf.Editor),
            "the editor is not loaded: that is the case"
        ).toBe("undefined");

        server.online = true;
        const send = dialog.locator("#gl-cache-sync-btn");
        await expect(send).toBeEnabled();
        await send.click();
        await page.getByRole("button", { name: /^Confirm/ }).click();
        await expect(count).toHaveText("0", { timeout: 15_000 });
        expect(server.posts).toBe(1);
    });
});
