// @ts-check
/**
 * 147 — A CIRCUIT PREPARED AT HOME, WALKED WITHOUT A NETWORK.
 *
 * The journey, whole: the zone is prepared with the button of the offline window; the network goes;
 * the application is OPENED AGAIN; the circuit is there, its profile is drawn, it is followed, and
 * what does need a network says so.
 *
 * 🛑 A PERSISTENT CONTEXT, and not the suite's: what a preparation leaves must be read back from
 * the disk by another page, and an ordinary context keeps its databases in memory.
 *
 * 🛑 `no-store` IS TAKEN OFF THE RESPONSES HERE, and nowhere else. The development servers send it
 * on everything and the service worker honours it: the profile would never be kept, and no reload
 * offline could boot (`31-offline-second-load.spec.js` measures it and skips). `SERVEUR.md`, which
 * ships with the application, asks an integrator for `no-cache` on the profiles: it is what the
 * browser is given here.
 *
 * ⚠️ WHAT THIS DOES NOT PROVE: the basemap. None of the demonstration profile's may be prepared for
 * offline use, their hosts forbidding it. The map behind the circuit is blank.
 *
 * Target: deploy-full (port 8768).
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { test as base, expect, pinBenchProfile, turnReliefOff } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { recordRequests } from "./helpers/offline.js";
import { GEOLEAF_DB, readRecord } from "./helpers/idb.js";
import {
    cardButton,
    CIRCUIT,
    clickCircuit,
    isElevationTile,
    serveElevationLocally,
    showCircuit,
} from "./helpers/circuit.js";

const ORIGIN = baseURL("full");
const SIDE = ".gl-poi-sidepanel";

/**
 * A device: its own disk, and a network that can be cut.
 *
 * @typedef {object} Device
 * @property {import("@playwright/test").BrowserContext} context Its browser.
 * @property {import("@playwright/test").Page} page The application.
 * @property {() => Promise<void>} cutNetwork Takes the network away, for good.
 */

const test = base.extend(
    /** @type {any} */ ({
        device: async (
            /** @type {any} */ { playwright },
            /** @type {(device: Device) => Promise<void>} */ use,
            /** @type {import("@playwright/test").TestInfo} */ info
        ) => {
            const disk = await mkdtemp(path.join(tmpdir(), "gl-e2e-147-"));
            const context = await playwright.chromium.launchPersistentContext(disk, {
                ...info.project.use.launchOptions,
                viewport: { width: 1440, height: 900 },
                locale: "fr-FR",
                ignoreHTTPSErrors: true,
            });
            let cut = false;
            // Out of the suite's fixture: the relief off and the bench profile pinned here.
            await turnReliefOff(context);
            await pinBenchProfile(context);
            await serveBasemapTilesLocally(context);
            await serveElevationLocally(context);
            await context.route(
                (/** @type {URL} */ url) => url.href.startsWith(ORIGIN),
                async (/** @type {import("@playwright/test").Route} */ route) => {
                    const response = await route.fetch();
                    const headers = { ...response.headers(), "cache-control": "no-cache" };
                    await route.fulfill({ response, headers });
                }
            );
            // Last laid, first asked. A route answers even a browser set offline: cutting the
            // network is refusing here too.
            await context.route(
                () => cut,
                (/** @type {import("@playwright/test").Route} */ route) =>
                    route.abort("internetdisconnected")
            );
            const page = context.pages()[0] ?? (await context.newPage());
            await fakeGeolocation(page);
            await use({
                context,
                page,
                cutNetwork: async () => {
                    cut = true;
                    await context.setOffline(true);
                    // Emulated, the cut is forgotten by `navigator.onLine` at the next load; a
                    // device that lost its network keeps saying so.
                    await context.addInitScript(() =>
                        Object.defineProperty(Navigator.prototype, "onLine", {
                            configurable: true,
                            get: () => false,
                        })
                    );
                },
            });
            await context.close();
            await rm(disk, { recursive: true, force: true });
        },
    })
);

/**
 * A geolocation the spec drives: `__walk(lng, lat)` is one fix, a minute after the previous one.
 *
 * @param {import("@playwright/test").Page} page The page.
 */
async function fakeGeolocation(page) {
    await page.addInitScript(() => {
        /** @type {Function[]} */
        const watchers = [];
        let clock = 1_700_000_000_000;
        Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: {
                watchPosition: (/** @type {Function} */ ok) => watchers.push(ok),
                clearWatch: () => void (watchers.length = 0),
                getCurrentPosition: () => {},
            },
        });
        Object.assign(window, {
            __ready: false,
            __walk: (/** @type {number} */ longitude, /** @type {number} */ latitude) =>
                watchers.forEach((ok) =>
                    ok({
                        coords: { longitude, latitude, accuracy: 6, heading: null, speed: 1 },
                        timestamp: (clock += 60_000),
                    })
                ),
        });
        document.addEventListener("geoleaf:app:ready", () =>
            Object.assign(window, { __ready: true })
        );
    });
}

/**
 * Waits for the application to be up.
 *
 * @param {import("@playwright/test").Page} page The page.
 */
const ready = (page) =>
    page.waitForFunction(() => /** @type {any} */ (window).__ready === true, null, {
        timeout: 45_000,
    });

/**
 * Opens the application twice: the first visit installs the service worker, the second goes
 * through it.
 *
 * @param {import("@playwright/test").Page} page The page.
 */
async function visitTwice(page) {
    await page.goto(`${ORIGIN}/`);
    await ready(page);
    await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, {
        timeout: 45_000,
    });
    await page.reload();
    await ready(page);
}

/**
 * The layers the offline window has saved, or `null` before it has.
 *
 * @param {import("@playwright/test").Page} page The page.
 * @returns {Promise<string[] | null>} Their identifiers.
 */
async function savedLayers(page) {
    const key = "cache_layer_selection_tourism";
    const saved = await readRecord(page, { db: GEOLEAF_DB, store: "preferences", key });
    return saved?.value?.layers ?? null;
}

/**
 * Prepares one layer alone, with the offline window and its button.
 *
 * @param {import("@playwright/test").Page} page The page.
 * @param {string} id Its identifier.
 */
async function prepareLayer(page, id) {
    // Declared twice, for the wide screen and for the phone's sheet: the one shown is meant.
    await page.locator('[data-gl-toolbar-action="offline-ui"]:visible').click();
    const layer = page.locator(`#geoleaf-cache-layer-${id}`);
    await expect(layer).toBeVisible({ timeout: 20_000 });
    // The rows come one by one, ticked, and the first choice is saved once they are all there: a row
    // that came after « none » would be downloaded too.
    await expect.poll(() => savedLayers(page), { timeout: 20_000 }).not.toBeNull();
    const all = page.locator(".gl-cache-layers__select-all");
    await all.check();
    await all.uncheck();
    await layer.check();
    // The download reads what was saved: clicked on the next tick, it would leave without the layer.
    await expect.poll(() => savedLayers(page)).toEqual([id]);
    await page.locator("#gl-cache-download").click();
}

test.describe("147 — a circuit without a network", () => {
    test.describe.configure({ timeout: 240_000 });

    test("prepared, then opened again offline: its profile, its guidance, and what needs a network", async (/** @type {any} */ {
        device,
    }) => {
        const { context, page, cutNetwork } = /** @type {Device} */ (device);
        await visitTwice(page);
        // Never shown online: the preparation reads the circuit in its file.
        expect(
            await page.evaluate(
                (layer) => /** @type {any} */ (window).GeoLeaf.Layers.getFeatureCount(layer),
                CIRCUIT.layer
            )
        ).toBe(0);
        await prepareLayer(page, CIRCUIT.layer);
        await expect(page.getByText("Profils altimétriques gardés : 1.").first()).toBeVisible({
            timeout: 60_000,
        });

        await cutNetwork();
        const attempts = recordRequests(context);
        await page.reload({ waitUntil: "domcontentloaded" });
        await ready(page);
        const line = await showCircuit(page);
        await clickCircuit(page);

        // The profile, with its credit, and not one elevation tile asked for.
        await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
        await cardButton(page, "elevation-profile.open", SIDE).click();
        const profile = page.locator(".gl-elevation-profile.gl-is-visible");
        await expect(profile.getByRole("slider")).toBeVisible({ timeout: 20_000 });
        await expect(profile).toContainText(/10,[4-7]\skm/);
        await expect(profile).toContainText("Altitudes :");
        expect(attempts.urls.filter(isElevationTile)).toEqual([]);
        await profile.getByRole("button", { name: "Fermer le profil" }).click();

        // « Y aller » needs an engine: it says the connection is what is missing.
        await cardButton(page, "routing.destination", SIDE).click();
        const route = page.locator(".gl-routing-panel");
        await expect(route).toBeVisible({ timeout: 15_000 });
        await route.locator(".gl-routing-panel__my-position").click();
        const at = (/** @type {number} */ i, north = 0) =>
            page.evaluate(
                ([lng, lat]) => /** @type {any} */ (window).__walk(lng, lat),
                /** @type {[number, number]} */ ([line[i][0], line[i][1] + north])
            );
        await at(0, -0.01);
        await expect(route.locator(".gl-routing-steps__name")).toHaveCount(2);
        await route.getByRole("button", { name: "Calculer" }).click();
        await expect(route).toContainText("Vérifiez votre connexion", { timeout: 20_000 });

        // « Commencer » needs nothing: guided, lost, then back on the path. The map had followed the walker.
        await showCircuit(page);
        await clickCircuit(page);
        await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
        await cardButton(page, "routing.circuit", SIDE).click();
        const banner = page.locator(".gl-nav-banner--circuit");
        await expect(page.locator(".gl-nav-controls")).toBeVisible({ timeout: 20_000 });
        await at(0);
        await expect(banner).toContainText("Parcouru");
        await at(20);
        for (let i = 0; i < 4; i++) await at(20, 0.008);
        await expect(banner).toContainText("Hors du circuit");
        for (let i = 0; i < 3; i++) await at(20);
        await expect(banner).not.toContainText("Hors du circuit");
    });

    test("another layer prepared, not the circuit: its profile says it is not available offline", async (/** @type {any} */ {
        device,
    }) => {
        const { page, cutNetwork } = /** @type {Device} */ (device);
        await visitTwice(page);
        // Shown, never profiled: the tiles of a profile once opened stay in the worker's cache.
        await showCircuit(page);
        const stored = page.evaluate(
            () =>
                new Promise((resolve) =>
                    document.addEventListener("geoleaf:cache:completed", () => resolve(true))
                )
        );
        // What a preparation brings along, whatever the layer: the files of the panel.
        await prepareLayer(page, "parcours");
        await stored;

        await cutNetwork();
        await page.reload({ waitUntil: "domcontentloaded" });
        await ready(page);
        await showCircuit(page);
        await clickCircuit(page);
        await cardButton(page, "elevation-profile.open").click();
        const profile = page.locator(".gl-elevation-profile.gl-is-visible");
        await expect(profile).toContainText("Profil indisponible hors réseau", { timeout: 20_000 });
        await expect(profile.getByRole("slider")).toHaveCount(0);
    });
});
