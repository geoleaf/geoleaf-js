/**
 * 143 — A CIRCUIT: go to its start, then walk it, from the card of a line.
 *
 * The card, its two buttons and the line behind them are the shipped application's own: the
 * profile declares the buttons, the core draws the card, `routing` finds the line again and
 * `navigation` follows it. The features of the layer carry no identifier, which is what makes the
 * lookup the interesting case.
 *
 * 🛑 As in `37`, « zero requests » is worth nothing alone: a guidance that did nothing makes none
 * either. Its witness here is what the walker reads on the banner, fix after fix.
 *
 * ⚠️ The circuit is the reference profile's, put on the map by its theme and clicked where it is
 * drawn (`helpers/circuit`). The basemap tiles are the engine's traffic, not the guidance's — the
 * reasoning is in `37`.
 *
 * Target: deploy-coverage (port 8769).
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import { goOffline, recordRequests, settleNetwork } from "./helpers/offline.js";
import { clickCircuit, isElevationTile, showCircuit } from "./helpers/circuit.js";
import type { CoreMapApi, LayersApi, PluginsApi, Win } from "./helpers/page-api.js";
import { defaultBasemap, referenceCircuit, type LngLat } from "./helpers/reference-profile.js";

/** The altitude of a line. */
interface ProfileApi {
    ElevationProfile: { compute(line: LngLat[]): Promise<unknown> };
}

test.use({
    baseURL: baseURL("coverage"),
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
});

/** The circuit of the reference profile: its layer of lines, its theme, the name of its first line. */
const CIRCUIT = referenceCircuit();
const TITLE = CIRCUIT.title;
/**
 * A vertex some way along the circuit: far enough from the start for what is left to read
 * differently on the banner, near enough for the fix a minute later to be believed.
 */
const AHEAD = 20;

/** The host of the basemap the profile opens on, read off its tile template. */
const BASEMAP_HOST = new URL((defaultBasemap().url ?? "").replace("{s}.", "")).hostname;

/** What the basemap asks for while the camera follows the walker. */
const isBasemapTile = (url: string): boolean => {
    const host = new URL(url).hostname;
    return host === BASEMAP_HOST || host.endsWith(`.${BASEMAP_HOST}`) || isElevationTile(url);
};

/** What this spec calls on the page. */
type Api = CoreMapApi & LayersApi & PluginsApi;

/** A fix of the driven geolocation. */
interface Fix {
    coords: {
        longitude: number;
        latitude: number;
        accuracy: number;
        heading: null;
        speed: number;
    };
    timestamp: number;
}

/** `window` with the trigger the driven geolocation lays on it. */
type WalkWin = Window & typeof globalThis & { __walk: (lng: number, lat: number) => void };

/** What the routing engine is asked. */
interface RouteRequest {
    locations: { lon: number; lat: number }[];
}

/** A geolocation the spec drives: `__walk(lng, lat)` is one fix, a minute after the previous one. */
async function fakeGeolocation(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const watchers: ((fix: Fix) => void)[] = [];
        let clock = 1_700_000_000_000;
        const fix = (longitude: number, latitude: number): Fix => ({
            coords: { longitude, latitude, accuracy: 6, heading: null, speed: 1 },
            timestamp: (clock += 60_000),
        });
        Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: {
                watchPosition: (ok: (fix: Fix) => void) => watchers.push(ok),
                clearWatch: () => void (watchers.length = 0),
                getCurrentPosition: () => {},
            },
        });
        Object.assign(window, {
            __walk: (lng: number, lat: number) => watchers.forEach((ok) => ok(fix(lng, lat))),
        });
    });
}

/**
 * Boots with the circuit on the map, and clicks it where it is drawn.
 *
 * 🛑 Clicked far from the first vertex — the helper centres the map on the middle of the line: a
 * click at the start would hide a destination that is the clicked point and not the start of the
 * circuit.
 *
 * @returns The line, as the layer holds it.
 */
async function openCircuitCard(page: Page): Promise<LngLat[]> {
    await installSignals(page);
    await bootPage(page);
    const line = await showCircuit(page, CIRCUIT);
    const id = await page.evaluate((layer) => {
        const [feature] = (window as Win<Api>).GeoLeaf.Layers.getFeatures(layer);
        return feature?.id ?? feature?.properties?.["id"] ?? null;
    }, CIRCUIT.layer);
    expect(id, "la couche éprouvée ne doit pas avoir d'identifiant").toBeNull();

    await clickCircuit(page, CIRCUIT);
    return line;
}

/**
 * A vertex of the line.
 *
 * @throws When the line is shorter than asked.
 */
function vertex(line: LngLat[], index: number): LngLat {
    const found = line[index];
    if (!found) throw new Error(`le circuit n'a pas de sommet ${index}`);
    return found;
}

/** Opens the side panel from the card, and presses « Suivre le tracé ». */
async function startFromSidePanel(page: Page): Promise<void> {
    // The card proposes to go there; walking the circuit is a decision of the detailed view.
    await expect(page.locator('.gl-fi-popup-ml [data-gl-action-id="routing.circuit"]')).toHaveCount(
        0
    );
    await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
    const start = page.locator('[data-gl-action-id="routing.circuit"]');
    await expect(start).toBeVisible({ timeout: 10_000 });
    await expect(start).toHaveText("Suivre le tracé");
    // Side by side, and apart: the panel used to lay them end to end.
    const go = await page
        .locator('.gl-poi-sidepanel [data-gl-action-id="routing.destination"]')
        .boundingBox();
    const box = await start.boundingBox();
    if (!go || !box) throw new Error("boutons absents");
    const beside = box.x - (go.x + go.width);
    const below = box.y - (go.y + go.height);
    expect(Math.max(beside, below)).toBeGreaterThanOrEqual(4);
    await start.click();
    await expect(page.locator(".gl-nav-controls")).toBeVisible({ timeout: 15_000 });
}

/** One fix. */
const walk = (page: Page, lng: number, lat: number): Promise<void> =>
    page.evaluate(([x, y]: LngLat) => (window as WalkWin).__walk(x, y), [lng, lat] as LngLat);

/** One fix a kilometre south of the circuit's start: « my position », away from the circuit. */
const walkNearStart = (page: Page, line: LngLat[]): Promise<void> => {
    const [lng, lat] = vertex(line, 0);
    return walk(page, lng, lat - 0.01);
};

test.beforeEach(async ({ page }) => fakeGeolocation(page));

test("« Y aller » vise le PREMIER SOMMET du circuit, pas le point cliqué", async ({ page }) => {
    const asked: RouteRequest[] = [];
    await page.context().route(/\/route(\?|$)/, async (route) => {
        asked.push(route.request().postDataJSON() as RouteRequest);
        await route.fulfill({ status: 400, json: { error_code: 442, error: "No path" } });
    });
    const line = await openCircuitCard(page);
    await page.locator('.gl-fi-popup-ml [data-gl-action-id="routing.destination"]').click();

    const panel = page.locator(".gl-routing-panel");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await expect(panel.locator(".gl-routing-steps__name").last()).toContainText(TITLE);

    // What the engine is asked is the only place the destination's coordinates can be read.
    await panel.locator(".gl-routing-panel__my-position").click();
    await walkNearStart(page, line);
    // The start is given: the route is computed by itself.
    await expect(panel.locator(".gl-routing-steps__name").first()).toHaveText("Votre position");
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    const destination = asked[0]?.locations.at(-1);
    const [startLng, startLat] = vertex(line, 0);
    expect(destination?.lon).toBeCloseTo(startLng, 6);
    expect(destination?.lat).toBeCloseTo(startLat, 6);
});

test("sans chemin jusqu'au départ, l'itinéraire est tracé droit et le dit", async ({ page }) => {
    await page
        .context()
        .route(/\/route(\?|$)/, (route) =>
            route.fulfill({ status: 400, json: { error_code: 442, error: "No path" } })
        );
    const line = await openCircuitCard(page);
    await page.locator('.gl-fi-popup-ml [data-gl-action-id="routing.destination"]').click();
    const panel = page.locator(".gl-routing-panel");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await panel.locator(".gl-routing-panel__my-position").click();
    await walkNearStart(page, line);
    // The start is given: the route is computed by itself.
    await expect(panel.locator(".gl-routing-steps__name").first()).toHaveText("Votre position");
    await expect(panel).toContainText("les deux points ont été reliés directement", {
        timeout: 10_000,
    });
});

test("les boutons parlent la langue de l'interface", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("gl-lang", "de"));
    await openCircuitCard(page);
    await expect(
        page.locator('.gl-fi-popup-ml [data-gl-action-id="routing.destination"]')
    ).toHaveText("Hingehen");
    await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
    await expect(
        page.locator('.gl-poi-sidepanel [data-gl-action-id="routing.circuit"]')
    ).toHaveText("Der Strecke folgen");
});

test("🛑 « Suivre le tracé » guide sans AUCUNE requête, et ramène au circuit", async ({
    page,
    context,
}) => {
    const line = await openCircuitCard(page);
    // Online, as `37` explains: the plugin must be there before coverage is lost.
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("navigation"));
    // So must the computation of the altitude: twice the same point fetches it, and no tile.
    await page.evaluate(() =>
        (window as Win<ProfileApi>).GeoLeaf.ElevationProfile.compute([
            [0, 0],
            [0, 0],
        ])
    );
    // And the core's compass, which loads the first time the map tilts: the guidance camera would be
    // what tilts it, offline, and the request would be read as the guidance's.
    await page.evaluate(() =>
        (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ pitch: 30 })
    );
    await expect(page.locator(".gl-map-compass")).toBeAttached({ timeout: 10_000 });
    await page.waitForFunction(
        () => document.querySelector('svg[data-geoleaf-sprite="profile"]') !== null,
        null,
        { timeout: 20_000 }
    );
    await settleNetwork(context, { timeout: 8000 }).catch(() => {});
    await goOffline(context, page);
    const rec = recordRequests(context);

    await startFromSidePanel(page);
    const banner = page.locator(".gl-nav-banner--circuit");
    // On the circuit: what is left shrinks, read on the banner.
    const [x0, y0] = vertex(line, 0);
    await walk(page, x0, y0);
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("Parcouru");
    const before = await banner.locator(".gl-nav-banner__distance").textContent();
    const [x1, y1] = vertex(line, AHEAD);
    await walk(page, x1, y1);
    await expect(banner.locator(".gl-nav-banner__distance")).not.toHaveText(before ?? "");

    // 900 m to the north, for as many fixes as it takes to be believed.
    for (let i = 0; i < 4; i++) await walk(page, x1, y1 + 0.008);
    await expect(banner).toContainText("Hors du circuit");
    await expect(banner).toContainText(/sud/i);
    await expect(banner.locator(".gl-nav-banner__icon")).toBeVisible();
    // An exit that lasts: the moment a computed route would ask its engine again and again.
    for (let i = 0; i < 12; i++) await walk(page, x1, y1 + 0.008);

    // And back.
    for (let i = 0; i < 3; i++) await walk(page, x1, y1);
    await expect(banner).not.toContainText("Hors du circuit");
    await expect(banner).toContainText("Parcouru");
    rec.stop();

    expect(
        rec.entries.filter((e) => !isBasemapTile(e.url)).map((e) => `${e.phase} ${e.url}`),
        "le guidage d'un circuit a tendu la main vers le réseau"
    ).toEqual([]);
});
