/**
 * 194 — A SHARED LINK GIVES BACK THE VIEW IT WAS TAKEN FROM
 *
 * The link rounded the zoom to an integer and left out the bearing, the tilt and the basemap:
 * the reader opened another view. A link written before still opens as it did.
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    basemaps,
    defaultBasemap,
    positionInExtent,
} from "./helpers/reference-profile.js";
import type { Page } from "@playwright/test";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

interface Api extends CoreMapApi {
    Baselayers: { getActiveKey(): string | null };
}

const AT = positionInExtent(0.4, 0.45);
const PLACE = `gl_lat=${AT.lat.toFixed(4)}&gl_lng=${AT.lng.toFixed(4)}`;
const OTHER = basemaps().find((b) => b.id !== defaultBasemap().id && !b.terrain)?.id ?? "";

async function openAt(
    page: Page,
    hash: string
): Promise<{ zoom: number; bearing: number; pitch: number; basemap: string | null }> {
    await armAppReadyWitness(page);
    await page.goto(`/#${hash}`);
    await waitAppReadyWitness(page);
    await awaitSettledCamera(page);
    return page.evaluate(() => {
        const { Core, Baselayers } = (window as Win<Api>).GeoLeaf;
        const map = Core.getMap().getNativeMap();
        const round = (n: number): number => Math.round(n * 100) / 100;
        return {
            zoom: round(map.getZoom()),
            bearing: round(map.getBearing()),
            pitch: round(map.getPitch()),
            basemap: Baselayers.getActiveKey(),
        };
    });
}

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

test("zoom exact, cap, inclinaison et fond : lus à l'ouverture, puis réécrits", async ({
    page,
}) => {
    expect(OTHER, "le profil n'a pas de second fond à plat").not.toBe("");
    const view = { zoom: 6.37, bearing: 35, pitch: 40, basemap: OTHER };
    expect(
        await openAt(page, `${PLACE}&gl_zoom=6.37&gl_bearing=35&gl_pitch=40&gl_basemap=${OTHER}`)
    ).toEqual(view);

    await page.evaluate(() =>
        (window as Win<Api>).GeoLeaf.Core.getMap()
            .getNativeMap()
            .jumpTo({ zoom: 5.62, bearing: -20, pitch: 25 })
    );
    await expect
        .poll(() => new URL(page.url()).hash)
        .toMatch(/gl_zoom=5\.62(?=.*gl_bearing=-20)(?=.*gl_pitch=25)/);
    expect(new URL(page.url()).hash).toContain(`gl_basemap=${OTHER}`);
});

test("un lien d'avant s'ouvre comme avant : zoom entier, nord en haut, fond du profil", async ({
    page,
}) => {
    expect(await openAt(page, `${PLACE}&gl_zoom=6`)).toMatchObject({
        zoom: 6,
        bearing: 0,
        basemap: defaultBasemap().id,
    });
});
