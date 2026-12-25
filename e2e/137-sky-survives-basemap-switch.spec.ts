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
 * The profile is the reference one, rewritten on the wire: a dusk sky on the map, a noon sky of
 * its own on one plain raster basemap, `sky: false` on another. The vector basemap is a fixture
 * registered at run time, its style answered locally and carrying no sky — the case the engine
 * resets.
 *
 * ⚠️ WHAT THIS SPEC DOES NOT SEE: the sky drawn. A flat map shows no sky; what the colors look
 * like is judged by eye, tilted.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilLoaded } from "./helpers/boot.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    basemaps,
    profilePath,
    rewriteBundle,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const WAIT_MS = 30_000;
const VECTOR_KEY = "e2e-sky-vector";
const VECTOR_STYLE = "/__e2e__/sky-vector-style.json";

/**
 * Two raster basemaps of the profile the map does not start on, which declare neither a sky nor
 * a relief of their own: the first receives its own sky, the second `sky: false`.
 */
function twoPlainBasemaps(): [string, string] {
    const [first, second] = basemaps().filter(
        (b) =>
            typeof b.url === "string" &&
            b.type === undefined &&
            b.defaultBasemap !== true &&
            b.terrain === undefined &&
            b["sky"] === undefined
    );
    if (!first || !second) {
        throw new Error("137: le profil de référence n'a pas deux fonds raster sans ciel propre");
    }
    return [first.id, second.id];
}

const [OWN_SKY_KEY, NO_SKY_KEY] = twoPlainBasemaps();

/** The members of `GeoLeaf` this spec calls. */
interface SkyApi extends CoreMapApi {
    Baselayers: {
        getActiveKey(): string;
        setBaseLayer(key: string): unknown;
        registerBaseLayer(key: string, definition: Record<string, string>): unknown;
    };
}

/** `window` with the record of the basemap changes. */
type SkyWin = Win<SkyApi> & { __basemapChanges: string[] };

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
 * Rewrites the reference profile on the wire: the map's sky in `profile.json`, the basemaps' in
 * the bundle. On the CONTEXT: either may be fetched by a worker. Returns the witness that both
 * rewrites bit.
 */
async function declareSkies(context: BrowserContext): Promise<{ profile: number; bundle: number }> {
    const witness = { profile: 0, bundle: 0 };
    await context.route(`**${profilePath()}/profile.json**`, async (route) => {
        const profile = (await (await route.fetch()).json()) as { map?: Record<string, unknown> };
        profile.map = { ...profile.map, sky: DUSK };
        witness.profile++;
        await route.fulfill({ json: profile });
    });
    await rewriteBundle(context, (bundle) => {
        const served = bundle.basemaps?.basemaps;
        const own = served?.[OWN_SKY_KEY];
        const none = served?.[NO_SKY_KEY];
        if (!own || !none) {
            throw new Error(`le profil ne déclare plus \`${OWN_SKY_KEY}\` et \`${NO_SKY_KEY}\``);
        }
        own["sky"] = NOON;
        none["sky"] = false;
        witness.bundle++;
    });
    return witness;
}

/**
 * Records every `geoleaf:basemap:change` from now on — emitted last, once a basemap and what it
 * puts on (terrain, sky) are in place.
 */
function recordBasemapChanges(page: Page): Promise<void> {
    return page.evaluate(() => {
        const live = window as SkyWin;
        const changes: string[] = (live.__basemapChanges = []);
        document.addEventListener("geoleaf:basemap:change", (event) => {
            changes.push((event as CustomEvent<{ key: string }>).detail?.key);
        });
    });
}

/**
 * Asks for a basemap, waits for `geoleaf:basemap:change` to name it, and returns the root `sky`
 * of the live style — `null` when it holds none.
 */
async function switchAndReadSky(page: Page, key: string): Promise<unknown> {
    const from = await page.evaluate((key) => {
        const live = window as SkyWin;
        const seen = live.__basemapChanges.length;
        live.GeoLeaf.Baselayers.setBaseLayer(key);
        return seen;
    }, key);
    await page.waitForFunction(
        ({ from, key }) => (window as SkyWin).__basemapChanges.slice(from).includes(key),
        { from, key },
        { timeout: WAIT_MS }
    );
    return readSky(page);
}

function readSky(page: Page): Promise<unknown> {
    return page.evaluate(() => {
        const native = (window as SkyWin).GeoLeaf.Core.getMap().getNativeMap();
        return native.getStyle()?.sky ?? null;
    });
}

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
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
    // The profile's basemap goes on after the map: what is set before it would be undone.
    await awaitSettledCamera(page);
    expect(witness.profile, "profile.json n'a pas été réécrit").toBeGreaterThan(0);
    expect(witness.bundle, "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);

    const start = await page.evaluate(() => (window as SkyWin).GeoLeaf.Baselayers.getActiveKey());
    expect([OWN_SKY_KEY, NO_SKY_KEY], "le fond de départ déclare son propre ciel").not.toContain(
        start
    );
    expect(await readSky(page), "au démarrage, le ciel de la carte").toEqual(DUSK_ENGINE);

    await recordBasemapChanges(page);
    await page.evaluate(
        ({ key, path }) =>
            (window as SkyWin).GeoLeaf.Baselayers.registerBaseLayer(key, {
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
