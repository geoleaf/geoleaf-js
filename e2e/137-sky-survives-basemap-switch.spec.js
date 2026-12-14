// @ts-check
/**
 * 137 — THE SKY A PROFILE DECLARES SURVIVES EVERY BASEMAP SWITCH
 *
 * A profile declares a sky twice: `map.sky`, the default of every basemap, and
 * `basemaps.<id>.sky`, which replaces it on one basemap — or turns it off, `false`. The engine
 * drops the sky whenever it rebuilds a style, a switch to or from a vector basemap included; the
 * kernel puts the declared one back.
 *
 * The unit tier proves the decision on a fake engine. What only the real one can say: that the
 * profile's two blocks reach the kernel through the boot, and that the `sky` the engine holds
 * after a round trip — raster → vector → raster — is the declared one. The witness is the root
 * `sky` of the live style, `getStyle().sky`, read after each switch has FINISHED
 * (`geoleaf:basemap:change`).
 *
 * The profile is the `tourism` demo, rewritten on the wire: a dusk sky on the map, a noon sky of
 * its own on `voyager`, `sky: false` on `positron`. The vector basemap is a fixture registered
 * at run time, its style answered locally and carrying no sky — the case the engine resets.
 *
 * ⚠️ WHAT THIS SPEC DOES NOT SEE: the sky drawn. A flat map shows no sky; what the colors look
 * like is judged by eye, tilted.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilLoaded } from "./helpers/boot.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const WAIT_MS = 30_000;
const VECTOR_KEY = "e2e-sky-vector";
const VECTOR_STYLE = "/__e2e__/sky-vector-style.json";
const OWN_SKY_KEY = "voyager";
const NO_SKY_KEY = "positron";

const DUSK = {
    skyColor: "#1b2a4a",
    horizonColor: "#f2a65a",
    fogColor: "#c9b8a8",
    fogGroundBlend: 0.3,
    horizonFogBlend: 0.6,
    skyHorizonBlend: 0.4,
    atmosphereBlend: 0.9,
};
const DUSK_ENGINE = {
    "sky-color": "#1b2a4a",
    "horizon-color": "#f2a65a",
    "fog-color": "#c9b8a8",
    "fog-ground-blend": 0.3,
    "horizon-fog-blend": 0.6,
    "sky-horizon-blend": 0.4,
    "atmosphere-blend": 0.9,
};
/** A partial sky: the properties it leaves out are written at the engine's defaults. */
const NOON = { skyColor: "#88ccff" };
const NOON_ENGINE = {
    "sky-color": "#88ccff",
    "horizon-color": "#ffffff",
    "fog-color": "#ffffff",
    "fog-ground-blend": 0.5,
    "horizon-fog-blend": 0.8,
    "sky-horizon-blend": 0.8,
    "atmosphere-blend": 0.8,
};

/** A vector style with no sky: one background, one empty local fill — no tile, no glyph. */
const VECTOR_STYLE_JSON = {
    version: 8,
    name: "e2e-sky-vector",
    sources: {
        "e2e-sky": { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
        { id: "e2e-sky-bg", type: "background", paint: { "background-color": "#e8eef2" } },
        { id: "e2e-sky-fill", type: "fill", source: "e2e-sky" },
    ],
};

/**
 * Rewrites the `tourism` profile on the wire: the map's sky in `profile.json`, the basemaps' in
 * the bundle. On the CONTEXT: either may be fetched by a worker. Returns the witness that both
 * rewrites bit.
 *
 * @param {import("@playwright/test").BrowserContext} context
 */
async function declareSkies(context) {
    const witness = { profile: 0, bundle: 0 };
    await context.route("**/profiles/tourism/profile.json**", async (route) => {
        const profile = await (await route.fetch()).json();
        profile.map = { ...profile.map, sky: DUSK };
        witness.profile++;
        await route.fulfill({ json: profile });
    });
    await context.route("**/profiles/tourism/profile-bundle.json**", async (route) => {
        const bundle = await (await route.fetch()).json();
        const basemaps = bundle.basemaps?.basemaps;
        if (!basemaps?.[OWN_SKY_KEY] || !basemaps?.[NO_SKY_KEY]) {
            throw new Error(`le profil ne déclare plus \`${OWN_SKY_KEY}\` et \`${NO_SKY_KEY}\``);
        }
        basemaps[OWN_SKY_KEY].sky = NOON;
        basemaps[NO_SKY_KEY].sky = false;
        witness.bundle++;
        await route.fulfill({ json: bundle });
    });
    return witness;
}

/**
 * Records every `geoleaf:basemap:change` from now on — emitted last, once a basemap and what it
 * puts on (terrain, sky) are in place.
 *
 * @param {import("@playwright/test").Page} page
 */
function recordBasemapChanges(page) {
    return page.evaluate(() => {
        const live = /** @type {any} */ (window);
        /** @type {string[]} */
        const changes = (live.__basemapChanges = []);
        document.addEventListener("geoleaf:basemap:change", (event) => {
            changes.push(/** @type {CustomEvent} */ (event).detail?.key);
        });
    });
}

/**
 * Asks for a basemap, waits for `geoleaf:basemap:change` to name it, and returns the root `sky`
 * of the live style — `null` when it holds none.
 *
 * @param {import("@playwright/test").Page} page
 * @param {string} key
 */
async function switchAndReadSky(page, key) {
    const from = await page.evaluate((key) => {
        const live = /** @type {any} */ (window);
        const seen = live.__basemapChanges.length;
        live.GeoLeaf.Baselayers.setBaseLayer(key);
        return seen;
    }, key);
    await page.waitForFunction(
        ({ from, key }) => /** @type {any} */ (window).__basemapChanges.slice(from).includes(key),
        { from, key },
        { timeout: WAIT_MS }
    );
    return readSky(page);
}

/** @param {import("@playwright/test").Page} page */
function readSky(page) {
    return page.evaluate(() => {
        const native = /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap();
        return native.getStyle()?.sky ?? null;
    });
}

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context);
    await context.route(`**${VECTOR_STYLE}*`, (route) =>
        route.fulfill({ json: VECTOR_STYLE_JSON })
    );
});

test("le ciel déclaré au profil tient un aller-retour raster → vecteur → raster, et la priorité par fond", async ({
    page,
    context,
}) => {
    const witness = await declareSkies(context);
    await bootMapUntilLoaded(page);
    expect(witness.profile, "profile.json n'a pas été réécrit").toBeGreaterThan(0);
    expect(witness.bundle, "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);

    const start = await page.evaluate(() =>
        /** @type {any} */ (window).GeoLeaf.Baselayers.getActiveKey()
    );
    expect([OWN_SKY_KEY, NO_SKY_KEY], "le fond de départ déclare son propre ciel").not.toContain(
        start
    );
    expect(await readSky(page), "au démarrage, le ciel de la carte").toEqual(DUSK_ENGINE);

    await recordBasemapChanges(page);
    await page.evaluate(
        ({ key, path }) =>
            /** @type {any} */ (window).GeoLeaf.Baselayers.registerBaseLayer(key, {
                id: key,
                label: key,
                type: "maplibre",
                style: `${location.origin}${path}`,
            }),
        { key: VECTOR_KEY, path: VECTOR_STYLE }
    );

    expect(await switchAndReadSky(page, VECTOR_KEY), "fond vectoriel, style sans ciel").toEqual(
        DUSK_ENGINE
    );
    expect(await switchAndReadSky(page, OWN_SKY_KEY), "fond qui déclare son ciel").toEqual(
        NOON_ENGINE
    );
    expect(await switchAndReadSky(page, NO_SKY_KEY), "fond en `sky: false`").toBeNull();
    expect(await switchAndReadSky(page, VECTOR_KEY), "retour au vecteur").toEqual(DUSK_ENGINE);
    expect(await switchAndReadSky(page, start), "retour au fond de départ").toEqual(DUSK_ENGINE);
});
