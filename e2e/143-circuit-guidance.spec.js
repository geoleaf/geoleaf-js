// @ts-check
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
 * ⚠️ No theme of the profile shows the layer: the spec adds it to the default one by rewriting the
 * served bundle, and counts the rewrites. The basemap tiles are the engine's traffic, not the
 * guidance's — the reasoning is in `37`.
 *
 * Target: deploy-coverage (port 8769).
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import { goOffline, recordRequests, settleNetwork } from "./helpers/offline.js";

test.use({
    baseURL: baseURL("coverage"),
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
});

const LAYER = "parcours";
const TITLE = "Parcours démo";

/** What the basemap asks for while the camera follows the walker. */
const isBasemapTile = (/** @type {string} */ url) =>
    /tile\.opentopomap\.org|elevation-tiles-prod/.test(url);

/**
 * A geolocation the spec drives: `__walk(lng, lat)` is one fix, a minute after the previous one.
 *
 * @param {import('@playwright/test').Page} page The page.
 */
async function fakeGeolocation(page) {
    await page.addInitScript(() => {
        /** @type {Function[]} */
        const watchers = [];
        let clock = 1_700_000_000_000;
        const fix = (/** @type {number} */ longitude, /** @type {number} */ latitude) => ({
            coords: { longitude, latitude, accuracy: 6, heading: null, speed: 1 },
            timestamp: (clock += 60_000),
        });
        Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: {
                watchPosition: (/** @type {Function} */ ok) => watchers.push(ok),
                clearWatch: () => void (watchers.length = 0),
                getCurrentPosition: () => {},
            },
        });
        Object.assign(window, {
            __walk: (/** @type {number} */ lng, /** @type {number} */ lat) =>
                watchers.forEach((ok) => ok(fix(lng, lat))),
        });
    });
}

/**
 * Boots with the circuit on the map, and clicks it where it is drawn.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @returns {Promise<[number, number][]>} The line, as the layer holds it.
 */
async function openCircuitCard(page) {
    let rewritten = 0;
    await page.context().route("**/profiles/tourism/profile-bundle.json**", async (route) => {
        const bundle = await (await route.fetch()).json();
        const theme = bundle.themes?.themes?.find(
            (/** @type {any} */ t) => t.id === bundle.themes.defaultTheme
        );
        if (!theme) throw new Error("le bundle n'a plus de thème par défaut");
        theme.layers.push({ id: LAYER, visible: true, style: "defaut" });
        rewritten++;
        await route.fulfill({ json: bundle });
    });
    await installSignals(page);
    await bootPage(page);
    expect(rewritten, "la retouche du profil n'a pas mordu").toBeGreaterThan(0);

    await page.waitForFunction(
        (layer) => /** @type {any} */ (window).GeoLeaf.Layers.getFeatures?.(layer)?.length > 0,
        LAYER,
        { timeout: 20_000 }
    );
    const line = await page.evaluate((layer) => {
        const gl = /** @type {any} */ (window).GeoLeaf;
        const [feature] = gl.Layers.getFeatures(layer);
        const coordinates = feature.geometry.coordinates;
        // 🛑 Far from the first vertex: a click at the start would hide a destination that is the
        // clicked point and not the start of the circuit.
        gl.Core.getMap()
            .getNativeMap()
            .jumpTo({ center: coordinates[1], zoom: 15, pitch: 0, bearing: 0 });
        return { coordinates, id: feature.id ?? feature.properties.id ?? null };
    }, LAYER);
    expect(line.id, "la couche éprouvée ne doit pas avoir d'identifiant").toBeNull();

    // Clicked until the card opens: the line is drawn some frames after the jump.
    const card = page.locator(".gl-fi-popup-ml");
    await expect(async () => {
        const box = await page.locator(".maplibregl-canvas").first().boundingBox();
        if (!box) throw new Error("pas de carte");
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await expect(card).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    await expect(card).toContainText(TITLE);
    return line.coordinates;
}

/**
 * Opens the side panel from the card, and presses « Commencer ».
 *
 * @param {import('@playwright/test').Page} page The page.
 */
async function startFromSidePanel(page) {
    // The card proposes to go there; walking the circuit is a decision of the detailed view.
    await expect(page.locator('.gl-fi-popup-ml [data-gl-action-id="routing.circuit"]')).toHaveCount(
        0
    );
    await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
    const start = page.locator('[data-gl-action-id="routing.circuit"]');
    await expect(start).toBeVisible({ timeout: 10_000 });
    await expect(start).toHaveText("Commencer");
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

/**
 * One fix.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @param {number} lng Longitude.
 * @param {number} lat Latitude.
 */
const walk = (page, lng, lat) =>
    page.evaluate(([x, y]) => /** @type {any} */ (window).__walk(x, y), [lng, lat]);

test.beforeEach(async ({ page }) => fakeGeolocation(page));

test("« Y aller » vise le PREMIER SOMMET du circuit, pas le point cliqué", async ({ page }) => {
    /** @type {any[]} */
    const asked = [];
    await page.context().route(/\/route(\?|$)/, async (route) => {
        asked.push(route.request().postDataJSON());
        await route.fulfill({ status: 400, json: { error_code: 442, error: "No path" } });
    });
    const line = await openCircuitCard(page);
    await page.locator('.gl-fi-popup-ml [data-gl-action-id="routing.destination"]').click();

    const panel = page.locator(".gl-routing-panel");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await expect(panel.locator(".gl-routing-steps__name")).toContainText([TITLE]);

    // What the engine is asked is the only place the destination's coordinates can be read.
    await panel.locator(".gl-routing-panel__my-position").click();
    await walk(page, -60.7, -32.9);
    await expect(panel.locator(".gl-routing-steps__name")).toHaveCount(2);
    await panel.getByRole("button", { name: "Calculer" }).click();
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    const destination = asked[0].locations.at(-1);
    expect(destination.lon).toBeCloseTo(line[0][0], 6);
    expect(destination.lat).toBeCloseTo(line[0][1], 6);
});

test("sans chemin jusqu'au départ, l'itinéraire est tracé droit et le dit", async ({ page }) => {
    await page
        .context()
        .route(/\/route(\?|$)/, (route) =>
            route.fulfill({ status: 400, json: { error_code: 442, error: "No path" } })
        );
    await openCircuitCard(page);
    await page.locator('.gl-fi-popup-ml [data-gl-action-id="routing.destination"]').click();
    const panel = page.locator(".gl-routing-panel");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await panel.locator(".gl-routing-panel__my-position").click();
    await walk(page, -60.7, -32.9);
    await expect(panel.locator(".gl-routing-steps__name")).toHaveCount(2);
    await panel.getByRole("button", { name: "Calculer" }).click();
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
    ).toHaveText("Starten");
});

test("🛑 « Commencer » guide sans AUCUNE requête, et ramène au circuit", async ({
    page,
    context,
}) => {
    const line = await openCircuitCard(page);
    // Online, as `37` explains: the plugin must be there before coverage is lost.
    await page.evaluate(() => /** @type {any} */ (window).GeoLeaf.plugins.load("navigation"));
    // And the core's compass, which loads the first time the map tilts: the guidance camera would be
    // what tilts it, offline, and the request would be read as the guidance's.
    await page.evaluate(() =>
        /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ pitch: 30 })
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
    const [a, b] = line;
    const at = (/** @type {number} */ t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

    // On the circuit: what is left shrinks, read on the banner.
    const [x0, y0] = at(0);
    await walk(page, x0, y0);
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("Parcouru");
    const before = await banner.locator(".gl-nav-banner__distance").textContent();
    const [x1, y1] = at(0.5);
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
