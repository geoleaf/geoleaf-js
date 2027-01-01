/**
 * 244 — A PRINTED SHEET SAYS THAT A LIVE LAYER STOPPED
 *
 * The screen says it in a notification, which is not on the paper: old values passed for current
 * ones, for whoever reads the sheet later. What is read here are the texts the browser draws on
 * the sheet, from the shipped application, with the feed of the profile's own live layer refused.
 *
 * ⚠️ The counterpart is played too: a sheet printed while the feed answers says nothing.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootWithoutServiceWorker } from "./helpers/connector.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, PluginsApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE, layerWith, positionInExtent } from "./helpers/reference-profile.js";

/** What this spec calls on the page. */
interface Api extends CoreMapApi, PluginsApi {
    Print: { exportImage(options: object): Promise<Blob | null> };
    RealtimeLayer: { getStatus(id: string): { active: boolean; lastUpdateAt: number | null } };
}

/** The record laid on `window` before the page's own scripts. */
interface TextRecord {
    __glDrawnTexts?: string[];
}

const LIVE = layerWith(
    { live: true, localFile: true, atBoot: true },
    "une couche lue en direct, à instantané local, montrée au démarrage"
);
const LIVE_HOST = new URL(String(LIVE.data?.realtime?.url)).hostname;
const CENTRE = positionInExtent(0.5, 0.5);
const NOTICE = /flux en direct interrompu/;

test.use({ baseURL: baseURL("core"), serviceWorkers: "block", locale: "fr-FR" });

/** Boots with the live feed answered by `status`, and gives the texts of a printed sheet. */
async function sheetTexts(page: Page, status: number): Promise<string[]> {
    await serveBasemapTilesLocally(page.context(), REFERENCE_PROFILE);
    await page.context().route(
        (url) => url.hostname === LIVE_HOST,
        (route) =>
            route.fulfill({
                status,
                json: { type: "FeatureCollection", features: [] },
                headers: { "access-control-allow-origin": "*" },
            })
    );
    await page.addInitScript(() => {
        const texts: string[] = [];
        (window as Window & TextRecord).__glDrawnTexts = texts;
        const { fillText } = CanvasRenderingContext2D.prototype;
        CanvasRenderingContext2D.prototype.fillText = function (...args): void {
            texts.push(args[0]);
            fillText.apply(this, args);
        };
    });
    await bootWithoutServiceWorker(page);
    await page.waitForFunction(
        ({ id, isAnswered }) => {
            const live = (window as Win<Api>).GeoLeaf.RealtimeLayer.getStatus(id);
            return live.active && (live.lastUpdateAt !== null || !isAnswered);
        },
        { id: LIVE.id, isAnswered: status === 200 },
        { timeout: 20_000 }
    );
    if (status !== 200) {
        const notice = page.locator(".gl-toast", { hasText: "ne répond pas" });
        await expect(notice).toBeVisible({ timeout: 20_000 });
    }
    return page.evaluate(
        async ({ lng, lat }) => {
            const w = window as Win<Api> & TextRecord;
            await w.GeoLeaf.plugins.load("print");
            w.__glDrawnTexts?.splice(0);
            const blob = await w.GeoLeaf.Print.exportImage({
                bbox: { minLng: lng - 1, maxLng: lng + 1, minLat: lat - 0.5, maxLat: lat + 0.5 },
                format: "A4",
                orientation: "landscape",
                dpi: 96,
                includeLegend: false,
            });
            if (!blob) throw new Error("aucune feuille");
            return w.__glDrawnTexts ?? [];
        },
        { lng: CENTRE.lng, lat: CENTRE.lat }
    );
}

test("le flux ne répond plus : la feuille le dit, et garde ses crédits", async ({ page }) => {
    const texts = await sheetTexts(page, 503);
    const at = texts.findIndex((text) => NOTICE.test(text));
    expect(at, texts.join(" | ")).toBeGreaterThanOrEqual(0);
    expect(texts[at + 1], "les crédits suivent").toMatch(/\S/);
});

test("le flux répond : la feuille n'en dit rien", async ({ page }) => {
    expect((await sheetTexts(page, 200)).filter((text) => NOTICE.test(text))).toEqual([]);
});
