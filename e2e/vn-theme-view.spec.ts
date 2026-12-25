/**
 * A THEME FRAMES THE MAP ON THE VIEW IT DECLARES
 *
 * A theme may declare `view` — an extent to fit (`bounds`), or a point to stand on (`center`
 * with `zoom`). Three things follow, and each one crosses several modules that the unit suites
 * prove one seam at a time:
 *
 *  1. THE MAP STARTS ON THE VIEW OF THE THEME THE PROFILE STARTS ON — and nothing of the boot
 *     moves it afterwards. The map is created on that view, and the reveal re-fits it before it
 *     announces the application ready.
 *  2. ACTIVATING A THEME MOVES THE CAMERA TO ITS VIEW; a theme that declares none leaves the
 *     camera where it is.
 *  3. THE VIEW OF A SHARED ADDRESS WINS — over the view of the theme the profile starts on, and
 *     over the view of the theme the address restores.
 *
 * The views are declared HERE, in the profile bundle the page receives, whatever the reference
 * profile declares itself: an extent on the theme it starts on, a point on a second theme, and
 * NO view on a third — written out, since a profile may give every theme one.
 *
 * Seen red on the bundle built before theme views existed: (1) read the profile's framing back,
 * (2) read a camera that had not moved. (3) cannot be red there — nothing framed anything — and
 * was seen red on the new bundle with the restored theme activated without `keepView`.
 *
 * The unit halves: `packages/core/__tests__/app/core-map-start-view.test.ts` (the start),
 * `__tests__/themes/theme-applier-view.test.ts` (the switch), `__tests__/ui/permalink-sync.test.ts`
 * (the address).
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, EarlyWin, ThemeSelectorApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    defaultTheme,
    initialMaxZoom,
    positionInExtent,
    rewriteBundle,
    twoOtherThemes,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core") });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

/** What this spec calls on the page. */
type Api = CoreMapApi & ThemeSelectorApi;

/** The camera, as the engine reports it. */
interface Camera {
    lat: number;
    lng: number;
    zoom: number;
    south: number;
    west: number;
    north: number;
    east: number;
}

/** The theme the profile starts on: it receives an extent. */
const START = defaultTheme();
/** A theme that receives a point to stand on, and one that is left with no view. */
const [POINTED, UNFRAMED] = twoOtherThemes();

/**
 * A three-degree sector and two positions, all inside the profile's extent and away from each
 * other — placed by fractions of the extent, so that no coordinate of the profile is written.
 */
const HEART = positionInExtent(0.55, 0.6);
const SECTOR = {
    south: HEART.lat - 1.5,
    west: HEART.lng - 1.5,
    north: HEART.lat + 1.5,
    east: HEART.lng + 1.5,
    lat: HEART.lat,
    lng: HEART.lng,
};
const SPOT = { ...positionInExtent(0.3, 0.45), zoom: 9 };
const SHARED = { ...positionInExtent(0.7, 0.3), zoom: 8 };

/**
 * Declares the three views in the profile bundle the page receives.
 *
 * @returns How many views were written — the witness that the rewrite bit: a route that matched
 *   nothing would leave every assertion below judging the profile's own framing.
 */
async function declareThemeViews(page: Page): Promise<{ declared: number }> {
    const witness = { declared: 0 };
    await rewriteBundle(page, (bundle) => {
        for (const theme of bundle.themes.themes) {
            if (theme.id === START.id) {
                theme.view = {
                    bounds: [
                        [SECTOR.south, SECTOR.west],
                        [SECTOR.north, SECTOR.east],
                    ],
                };
            } else if (theme.id === POINTED.id) {
                theme.view = { center: [SPOT.lat, SPOT.lng], zoom: SPOT.zoom };
            } else if (theme.id === UNFRAMED.id) {
                delete theme.view;
            } else {
                continue;
            }
            witness.declared += 1;
        }
    });
    return witness;
}

/** Reads the camera off the engine. */
function readCamera(page: Page): Promise<Camera> {
    return page.evaluate(() => {
        const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const center = native.getCenter();
        const bounds = native.getBounds();
        return {
            lat: center.lat,
            lng: center.lng,
            zoom: native.getZoom(),
            south: bounds.getSouth(),
            west: bounds.getWest(),
            north: bounds.getNorth(),
            east: bounds.getEast(),
        };
    });
}

/**
 * A three-degree extent fits this viewport near zoom 7 — several levels closer than any framing
 * of a whole profile.
 */
const CLOSE_ZOOM = 6;

/**
 * Asserts that the camera frames {@link SECTOR}: the whole extent is on screen, the camera sits
 * on its centre, and it is close.
 *
 * @param camera - The camera read off the engine.
 * @param atBoot - The framing is the boot's: a profile may cap its first framing
 *   (`initialMaxZoom`), and the camera then stands AT the cap rather than closer.
 */
function expectSectorFramed(camera: Camera, atBoot = false): void {
    expect(camera.south).toBeLessThanOrEqual(SECTOR.south);
    expect(camera.north).toBeGreaterThanOrEqual(SECTOR.north);
    expect(camera.west).toBeLessThanOrEqual(SECTOR.west);
    expect(camera.east).toBeGreaterThanOrEqual(SECTOR.east);
    expect(Math.abs(camera.lat - SECTOR.lat)).toBeLessThan(0.5);
    expect(Math.abs(camera.lng - SECTOR.lng)).toBeLessThan(0.5);
    const cap = atBoot ? initialMaxZoom() : null;
    if (cap !== null && cap <= CLOSE_ZOOM) expect(camera.zoom).toBeCloseTo(cap, 3);
    else expect(camera.zoom).toBeGreaterThan(CLOSE_ZOOM);
}

/** Waits until the theme bar's engine seam is up: `setTheme` rejects before that. */
async function waitThemeSelectorReady(page: Page): Promise<void> {
    await page.waitForFunction(
        () =>
            (
                window as EarlyWin<Partial<ThemeSelectorApi>>
            ).GeoLeaf?.ThemeSelector?.isInitialized() === true,
        null,
        { timeout: 30_000 }
    );
}

/** Activates a theme and waits until it is applied. */
function setTheme(page: Page, themeId: string): Promise<void> {
    return page.evaluate((id) => (window as Win<Api>).GeoLeaf.ThemeSelector.setTheme(id), themeId);
}

test("[boot] la carte démarre sur la vue du thème de départ, et rien du boot ne la déplace ensuite", async ({
    page,
}) => {
    const witness = await declareThemeViews(page);
    // Before any script of the page: the camera is read AT the announcement.
    await page.addInitScript(() => {
        document.addEventListener(
            "geoleaf:app:ready",
            () => {
                const w = window as Win<Api> & { __cameraAtReady?: Camera & { at: number } };
                const native = w.GeoLeaf.Core.getMap().getNativeMap();
                const center = native.getCenter();
                const bounds = native.getBounds();
                w.__cameraAtReady = {
                    lat: center.lat,
                    lng: center.lng,
                    zoom: native.getZoom(),
                    south: bounds.getSouth(),
                    west: bounds.getWest(),
                    north: bounds.getNorth(),
                    east: bounds.getEast(),
                    at: performance.now(),
                };
            },
            { once: true }
        );
    });

    await page.goto("/");

    // Well past the announcement: what is read then is what stays.
    const atReady = await (
        await page.waitForFunction(
            () => {
                const seen = (window as Window & { __cameraAtReady?: Camera & { at: number } })
                    .__cameraAtReady;
                return seen && performance.now() - seen.at > 600 ? seen : null;
            },
            null,
            { timeout: 30_000 }
        )
    ).jsonValue();
    if (!atReady) throw new Error("la caméra n'a pas été lue à l'annonce");
    const later = await readCamera(page);

    expect(witness.declared, "the views were declared in the bundle").toBe(3);
    expectSectorFramed(atReady, true);
    expect(later.lat).toBeCloseTo(atReady.lat, 6);
    expect(later.lng).toBeCloseTo(atReady.lng, 6);
    expect(later.zoom).toBeCloseTo(atReady.zoom, 6);
});

test("[bascule] un thème cadré déplace la caméra, un thème sans vue la laisse où elle est", async ({
    page,
}) => {
    await declareThemeViews(page);
    await page.goto("/");
    await waitThemeSelectorReady(page);

    // A theme that stands on a point: the camera is there once the theme is applied.
    await setTheme(page, POINTED.id);
    const onSpot = await readCamera(page);
    expect(onSpot.lat).toBeCloseTo(SPOT.lat, 3);
    expect(onSpot.lng).toBeCloseTo(SPOT.lng, 3);
    expect(onSpot.zoom).toBeCloseTo(SPOT.zoom, 3);

    // A theme that declares no view: the camera has not moved.
    await setTheme(page, UNFRAMED.id);
    const stillOnSpot = await readCamera(page);
    expect(stillOnSpot.lat).toBeCloseTo(onSpot.lat, 6);
    expect(stillOnSpot.lng).toBeCloseTo(onSpot.lng, 6);
    expect(stillOnSpot.zoom).toBeCloseTo(onSpot.zoom, 6);

    // A theme that declares an extent — the one the profile started on: activated again, it
    // frames again.
    await setTheme(page, START.id);
    expectSectorFramed(await readCamera(page));
});

test("[permalien] la vue de l'adresse l'emporte sur celle du thème de départ et sur celle du thème restauré", async ({
    page,
}) => {
    await declareThemeViews(page);
    // A view inside the profile, away from the framings this spec declares — and a theme that
    // is not the one the profile starts on, so the address has a theme to restore.
    await page.goto(
        `/#gl_lat=${SHARED.lat}&gl_lng=${SHARED.lng}&gl_zoom=${SHARED.zoom}&gl_theme=${POINTED.id}`
    );

    // `getCurrentTheme()` changes once the theme is APPLIED — a framing, the first thing an
    // activation does, would already have happened.
    await page.waitForFunction(
        (id) =>
            (
                window as EarlyWin<Partial<ThemeSelectorApi>>
            ).GeoLeaf?.ThemeSelector?.getCurrentTheme() === id,
        POINTED.id,
        { timeout: 30_000 }
    );

    const camera = await readCamera(page);
    expect(camera.lat).toBeCloseTo(SHARED.lat, 1);
    expect(camera.lng).toBeCloseTo(SHARED.lng, 1);
    expect(camera.zoom).toBeCloseTo(SHARED.zoom, 1);
});
