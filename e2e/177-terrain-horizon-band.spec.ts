/**
 * 177 — A TILTED TERRAIN COVERS THE TOP OF THE SCREEN
 *
 * With the center of the map on a summit, the engine cuts the lower ground far away: it places its
 * far clipping plane from the lowest point of the one tile under the center
 * (maplibre/maplibre-gl-js#9335). Nothing is drawn there, the canvas stays transparent, and the
 * horizon color of the declared sky — painted behind it, for the gap UNDER the horizon — showed
 * as a band across the top of the map, while the horizon itself was still above the screen.
 *
 * Two things are demanded of the screen, at a tilt where no horizon is on it: not one pixel of
 * horizon color, and GROUND in the rows where the band was. The second is what says the ground
 * reaches the edge: a band of another color, or a map that drew nothing, fails it.
 *
 * The ground is synthetic and local — a summit tile standing over a low plain, elevation and
 * image both answered here —, so no third party decides the verdict. Its image is one plain
 * color, and the declared sky lays no fog on it.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilLoaded } from "./helpers/boot.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { flatDemTile } from "./helpers/dem-tile.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";

test.use({
    baseURL: baseURL("core"),
    serviceWorkers: "block",
    viewport: { width: 1200, height: 630 },
});

/** What this spec calls on the page. */
interface Api extends CoreMapApi {
    Baselayers: {
        getActiveKey(): string | null;
        setBaseLayer(key: string): unknown;
        registerBaseLayer(key: string, definition: Record<string, unknown>): unknown;
    };
}

const KEY = "e2e-summit";
const DEM_SEGMENT = "__e2e_summit_dem__";
const TILE_SEGMENT = "__e2e_summit_ground__";

/**
 * The view: the middle of one tile, tilted, the horizon some 400 px above the screen. In the
 * South Pacific, away from any land: no country of the profile is drawn over the ground.
 */
const ZOOM = 12;
const SUMMIT = { z: 11, x: 324, y: 1343 };
const PITCH = 52;
const CENTER = (() => {
    const side = 2 ** SUMMIT.z;
    const north = Math.PI * (1 - (2 * (SUMMIT.y + 0.5)) / side);
    return {
        lng: ((SUMMIT.x + 0.5) / side) * 360 - 180,
        lat: (Math.atan(Math.sinh(north)) * 180) / Math.PI,
    };
})();

/** The horizon color: one no control of the page wears. */
const HORIZON = { hex: "#ff00ff", rgb: [255, 0, 255] as const };
/**
 * The image of the ground: a level elevation tile is also a plain picture, sea level reading as
 * `rgb(128, 0, 0)`.
 */
const GROUND = { tile: flatDemTile(0), rgb: [128, 0, 0] as const };
const SUMMIT_TILE = flatDemTile(3000);
const PLAIN_TILE = flatDemTile(-4000);

/** Rows read at the top of the map, inside the band as it was. */
const TOP_ROWS = 12;

/** Answers the elevation and the image of the ground. Returns the witness that both were asked. */
async function serveGround(page: Page): Promise<{ summit: number; plain: number; image: number }> {
    const served = { summit: 0, plain: 0, image: 0 };
    await page.context().route(`**/${DEM_SEGMENT}/**`, (route) => {
        const [z = 0, x = 0, y = 0] = (
            new URL(route.request().url()).pathname.match(/\d+(?=[/.])/g) ?? []
        )
            .slice(-3)
            .map(Number);
        // The engine reads the elevation one level above the image: the tile, and those under it.
        const deeper = z - SUMMIT.z;
        const summit = deeper >= 0 && x >> deeper === SUMMIT.x && y >> deeper === SUMMIT.y;
        served[summit ? "summit" : "plain"] += 1;
        return route.fulfill({
            contentType: "image/png",
            body: summit ? SUMMIT_TILE : PLAIN_TILE,
        });
    });
    await page.context().route(`**/${TILE_SEGMENT}/**`, (route) => {
        served.image += 1;
        return route.fulfill({ contentType: "image/png", body: GROUND.tile });
    });
    return served;
}

/** Puts the synthetic basemap on, tilts the view over the summit, and waits for it to be drawn. */
async function showSummit(page: Page): Promise<void> {
    await page.evaluate(
        ({ key, tiles, dem, horizon, pitch }) => {
            const { Baselayers } = (window as Win<Api>).GeoLeaf;
            const at = (segment: string): string => `${location.origin}/${segment}/{z}/{x}/{y}.png`;
            Baselayers.registerBaseLayer(key, {
                id: key,
                label: key,
                url: at(tiles),
                attribution: "© E2E",
                terrain: {
                    enabled: true,
                    demUrl: at(dem),
                    default3D: true,
                    exaggeration: 1,
                    pitch,
                },
                sky: { horizonColor: horizon, fogGroundBlend: 1 },
            });
            Baselayers.setBaseLayer(key);
        },
        { key: KEY, tiles: TILE_SEGMENT, dem: DEM_SEGMENT, horizon: HORIZON.hex, pitch: PITCH }
    );
    await expect
        .poll(() => page.evaluate(() => (window as Win<Api>).GeoLeaf.Baselayers.getActiveKey()))
        .toBe(KEY);
    // Twice: the terrain comes with the first rest above its zoom floor, its tiles with the next.
    for (const zoom of [ZOOM, ZOOM + 0.3]) {
        await page.evaluate(
            ({ center, zoom, pitch }) =>
                new Promise<void>((resolve) => {
                    const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                    map.jumpTo({ center, zoom, pitch, bearing: 0 });
                    map.once("idle", () => resolve());
                    map.triggerRepaint();
                }),
            { center: CENTER, zoom, pitch: PITCH }
        );
    }
}

/** What the map shows, the bars of the interface left out: pixels of horizon color, anywhere, and the share of ground at the top. */
async function readScreen(page: Page): Promise<{ horizon: number; groundAtTop: number }> {
    const png = (await page.locator("#geoleaf-map").screenshot()).toString("base64");
    return page.evaluate(
        async ({ png, horizon, ground, rows }) => {
            const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
            const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
            const canvas = new OffscreenCanvas(image.width, image.height);
            const context = canvas.getContext("2d");
            if (!context) throw new Error("pas de contexte 2D");
            context.drawImage(image, 0, 0);
            const { data } = context.getImageData(0, 0, image.width, image.height);
            const near = (at: number, color: readonly number[]): boolean =>
                color.every((value, i) => Math.abs((data[at + i] ?? 0) - value) <= 12);
            let magenta = 0;
            let red = 0;
            for (let at = 0; at < data.length; at += 4) {
                if (near(at, horizon)) magenta += 1;
                else if (at < rows * image.width * 4 && near(at, ground)) red += 1;
            }
            return { horizon: magenta, groundAtTop: red / (rows * image.width) };
        },
        { png, horizon: HORIZON.rgb, ground: GROUND.rgb, rows: TOP_ROWS }
    );
}

test("vue inclinée depuis un sommet : le sol va jusqu'en haut, sans bande d'horizon", async ({
    page,
    context,
}) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    const served = await serveGround(page);
    await bootMapUntilLoaded(page);
    // The profile's basemap goes on after the map: what is set before it would be undone.
    await awaitSettledCamera(page);
    await showSummit(page);

    const camera = await page.evaluate(() => {
        const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        return {
            terrain: !!map.getTerrain(),
            pitch: map.getPitch(),
            fov: map.getVerticalFieldOfView(),
        };
    });
    expect(camera.terrain, "le relief n'est pas posé").toBe(true);
    expect(camera.pitch).toBeCloseTo(PITCH, 1);
    // The true horizon is 90° from straight down: out of the screen, whatever color it has.
    expect(camera.pitch + camera.fov / 2, "l'horizon est à l'écran").toBeLessThan(80);
    expect(served.summit, "la tuile du sommet n'a pas été lue").toBeGreaterThan(0);
    expect(served.plain, "la plaine n'a pas été lue").toBeGreaterThan(0);
    expect(served.image, "le sol n'a pas d'image").toBeGreaterThan(0);

    const screen = await readScreen(page);
    expect(screen.horizon, "des pixels de la couleur d'horizon").toBe(0);
    // The controls of the page cover a part of these rows; the ground holds the rest.
    expect(screen.groundAtTop, "le sol n'atteint pas le haut de l'écran").toBeGreaterThan(0.6);
});
