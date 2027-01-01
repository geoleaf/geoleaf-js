/**
 * 147 — A CIRCUIT PREPARED AT HOME, WALKED WITHOUT A NETWORK.
 *
 * The journey, whole: the zone is prepared with the button of the offline panel; the network goes;
 * the application is OPENED AGAIN; the circuit is there, its profile is drawn, it is followed, and
 * what does need a network says so.
 *
 * 🛑 A PERSISTENT CONTEXT, and not the suite's: what a preparation leaves must be read back from
 * the disk by another page, and an ordinary context keeps its databases in memory.
 *
 * 🛑 `no-store` IS TAKEN OFF THE RESPONSES HERE, and nowhere else. The development servers send it
 * on everything and the service worker honours it: the profile would never be kept, and no reload
 * offline could boot (`31-offline-second-load.spec.ts` measures it and skips). `SERVEUR.md`, which
 * ships with the application, asks an integrator for `no-cache` on the profiles: it is what the
 * browser is given here.
 *
 * ⚠️ WHAT THIS DOES NOT PROVE: the basemap. The one the reference profile opens on may not be
 * prepared for offline use, its host forbidding it. The map behind the circuit is blank.
 *
 * Target: deploy-full (port 8768).
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import type { BrowserContext, Page } from "@playwright/test";

import { test as base, expect, pinBenchProfile, turnReliefOff } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { openPane } from "./helpers/shell.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { recordRequests } from "./helpers/offline.js";
import { GEOLEAF_DB, readRecord } from "./helpers/idb.js";
import {
    cardButton,
    clickCircuit,
    isElevationTile,
    serveElevationLocally,
    showCircuit,
} from "./helpers/circuit.js";
import type { LayersApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    layerById,
    layerFeatures,
    layerWith,
    lineKm,
    referenceCircuit,
    themes,
    visibleLayerIds,
    type LngLat,
} from "./helpers/reference-profile.js";

/** The circuit of the reference profile: its layer of lines, its theme, the name of its first line. */
const CIRCUIT = referenceCircuit();
/** The lines of the circuit's layer, as the profile's file carries them. */
const LINES = layerFeatures(layerById(CIRCUIT.layer));
const [FIRST] = LINES;
if (!FIRST) throw new Error("the circuit layer carries no feature");
/**
 * The lengths the panel may print for the circuit: its length to the tenth of a kilometre, two
 * tenths under to one tenth over, as the panel writes them.
 */
const LENGTHS = [-2, -1, 0, 1].map((tenths) =>
    ((Math.round(lineKm(FIRST) * 10) + tenths) / 10).toFixed(1).replace(".", ",")
);
/** Another layer of the profile the offline panel can prepare: not the circuit's. */
const OTHER = layerWith(
    { localFile: true, where: (layer) => layer.id !== CIRCUIT.layer },
    "une autre couche à fichier local que celle du circuit"
);
/**
 * The remote files the layers of the circuit's theme read for themselves. One of them lives on the
 * host the elevation tiles come from: asked for when the theme is shown, it is that layer's
 * traffic, never the elevation profile's.
 */
const THEME_FILES = visibleLayerIds(
    themes().find((theme) => theme.id === CIRCUIT.theme) ?? { id: "", label: "", layers: [] }
)
    .map((id) => layerById(id).data?.url)
    .filter((url): url is string => typeof url === "string");
/** An elevation tile asked for, the theme's own files set apart. */
const isProfileElevation = (url: string): boolean =>
    isElevationTile(url) && !THEME_FILES.includes(url);
/** A vertex some way along the circuit, a fix's reach from its start. */
const AHEAD = 20;
const ORIGIN = baseURL("full");
const SIDE = ".gl-poi-sidepanel";

/** A device: its own disk, and a network that can be cut. */
interface Device {
    /** Its browser. */
    context: BrowserContext;
    /** The application. */
    page: Page;
    /** Takes the network away, for good. */
    cutNetwork: () => Promise<void>;
}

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

/** `window` with what the driven geolocation lays on it. */
type WalkWin = Window &
    typeof globalThis & { __ready: boolean; __walk: (lng: number, lat: number) => void };

const test = base.extend<{ device: Device }>({
    device: async ({ playwright }, use, info) => {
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
        await pinBenchProfile(context, REFERENCE_PROFILE);
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
        await serveElevationLocally(context);
        await context.route(
            (url) => url.href.startsWith(ORIGIN),
            async (route) => {
                const response = await route.fetch();
                const headers = { ...response.headers(), "cache-control": "no-cache" };
                await route.fulfill({ response, headers });
            }
        );
        // Last laid, first asked. A route answers even a browser set offline: cutting the
        // network is refusing here too.
        await context.route(
            () => cut,
            (route) => route.abort("internetdisconnected")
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
});

/** A geolocation the spec drives: `__walk(lng, lat)` is one fix, a minute after the previous one. */
async function fakeGeolocation(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const watchers: ((fix: Fix) => void)[] = [];
        let clock = 1_700_000_000_000;
        Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: {
                watchPosition: (ok: (fix: Fix) => void) => watchers.push(ok),
                clearWatch: () => void (watchers.length = 0),
                getCurrentPosition: () => {},
            },
        });
        Object.assign(window, {
            __ready: false,
            __walk: (longitude: number, latitude: number) =>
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

/** Waits for the application to be up. */
const ready = (page: Page): Promise<unknown> =>
    page.waitForFunction(() => (window as WalkWin).__ready === true, null, {
        timeout: 45_000,
    });

/**
 * Opens the application twice: the first visit installs the service worker, the second goes
 * through it.
 */
async function visitTwice(page: Page): Promise<void> {
    await page.goto(`${ORIGIN}/`);
    await ready(page);
    await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, {
        timeout: 45_000,
    });
    await page.reload();
    await ready(page);
}

/**
 * The layers the offline panel has saved, or `null` before it has.
 *
 * @returns Their identifiers.
 */
async function savedLayers(page: Page): Promise<string[] | null> {
    const key = `cache_layer_selection_${REFERENCE_PROFILE}`;
    const saved = await readRecord<{ value?: { layers?: string[] } }>(page, {
        db: GEOLEAF_DB,
        store: "preferences",
        key,
    });
    return saved?.value?.layers ?? null;
}

/**
 * Prepares one layer alone, with the offline panel and its button.
 *
 * @param page The page.
 * @param id The layer's identifier.
 */
async function prepareLayer(page: Page, id: string): Promise<void> {
    await openPane(page, "offline-ui.cache");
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

    test("prepared, then opened again offline: its profile, its guidance, and what needs a network", async ({
        device,
    }) => {
        const { context, page, cutNetwork } = device;
        await visitTwice(page);
        // Never shown online: the preparation reads the circuit in its file.
        expect(
            await page.evaluate(
                (layer) => (window as Win<LayersApi>).GeoLeaf.Layers.getFeatureCount(layer),
                CIRCUIT.layer
            )
        ).toBe(0);
        await prepareLayer(page, CIRCUIT.layer);
        // One profile for each line of the layer's file.
        await expect(
            page.getByText(`Profils altimétriques gardés : ${LINES.length}.`).first()
        ).toBeVisible({
            timeout: 60_000,
        });

        await cutNetwork();
        const attempts = recordRequests(context);
        await page.reload({ waitUntil: "domcontentloaded" });
        await ready(page);
        const line = await showCircuit(page, CIRCUIT);
        await clickCircuit(page, CIRCUIT);

        // The profile, with its credit, and not one elevation tile asked for.
        await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
        await cardButton(page, "elevation-profile.open", SIDE).click();
        const profile = page.locator(".gl-shell__pane--bottom .gl-elevation-profile:visible");
        await expect(profile.getByRole("slider")).toBeVisible({ timeout: 20_000 });
        await expect(profile).toContainText(new RegExp(`(?:${LENGTHS.join("|")})\\skm`));
        await expect(profile).toContainText("Altitudes :");
        expect(attempts.urls.filter(isProfileElevation)).toEqual([]);
        await page.locator('.gl-shell__pane--bottom [data-gl-function="shell.close"]').click();

        // « Y aller » needs an engine: it says the connection is what is missing.
        await cardButton(page, "routing.destination", SIDE).click();
        const route = page.locator(".gl-routing-panel");
        await expect(route).toBeVisible({ timeout: 15_000 });
        await route.locator(".gl-routing-panel__my-position").click();
        const at = (i: number, north = 0): Promise<void> => {
            const vertex = line[i];
            if (!vertex) throw new Error(`le circuit n'a pas de sommet ${i}`);
            return page.evaluate(([lng, lat]: LngLat) => (window as WalkWin).__walk(lng, lat), [
                vertex[0],
                vertex[1] + north,
            ] as LngLat);
        };
        await at(0, -0.01);
        await expect(route.locator(".gl-routing-steps__name").first()).toHaveText("Votre position");
        await expect(route).toContainText("Calcul impossible : pas de connexion au serveur", {
            timeout: 20_000,
        });

        // « Suivre le tracé » needs nothing: guided, lost, then back on the path. The map had followed the walker.
        await showCircuit(page, CIRCUIT);
        await clickCircuit(page, CIRCUIT);
        await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
        await cardButton(page, "routing.circuit", SIDE).click();
        const banner = page.locator(".gl-nav-banner--circuit");
        await expect(page.locator(".gl-nav-controls")).toBeVisible({ timeout: 20_000 });
        await at(0);
        // The climb left comes from the elevation prepared with the layer, without asking for a tile.
        await expect(banner.locator(".gl-nav-banner__climb").first()).toHaveText(/^↗\s[\d\s]+m$/, {
            timeout: 20_000,
        });
        expect(attempts.urls.filter(isProfileElevation)).toEqual([]);
        await at(AHEAD);
        for (let i = 0; i < 4; i++) await at(AHEAD, 0.008);
        await expect(banner).toContainText("Hors du circuit");
        for (let i = 0; i < 3; i++) await at(AHEAD);
        await expect(banner).not.toContainText("Hors du circuit");
    });

    test("another layer prepared, not the circuit: its profile says it is not available offline", async ({
        device,
    }) => {
        const { page, cutNetwork } = device;
        await visitTwice(page);
        // Shown, never profiled: the tiles of a profile once opened stay in the worker's cache.
        await showCircuit(page, CIRCUIT);
        const stored = page.evaluate(
            () =>
                new Promise((resolve) =>
                    document.addEventListener("geoleaf:cache:completed", () => resolve(true))
                )
        );
        // What a preparation brings along, whatever the layer: the files of the panel.
        await prepareLayer(page, OTHER.id);
        await stored;

        await cutNetwork();
        await page.reload({ waitUntil: "domcontentloaded" });
        await ready(page);
        await showCircuit(page, CIRCUIT);
        await clickCircuit(page, CIRCUIT);
        await cardButton(page, "elevation-profile.open").click();
        const profile = page.locator(".gl-shell__pane--bottom .gl-elevation-profile:visible");
        await expect(profile).toContainText("Profil indisponible hors réseau", { timeout: 20_000 });
        await expect(profile.getByRole("slider")).toHaveCount(0);
    });
});
