/**
 * 195 — FAR GROUND KEEPS ITS IMAGE WHEN THE ELEVATION LEVELS DISAGREE
 *
 * The engine keeps an image tile when its box is in view, and reads the height of that box on the
 * finest elevation tile loaded for it; the ground is drawn from the coarser one of its terrain
 * tile. Around an island, a public source says 0 m in its fine tiles where the coarse ones hold
 * the sea floor: the image was judged at sea level, above the screen, and left out, while the
 * floor was drawn on screen with nothing on it — the page showed through.
 *
 * The ground is synthetic and local: a summit under the center, the sea at 0 m in the fine
 * levels, its floor in the coarse ones. The canvas alone is read: not one of its pixels may be
 * left transparent at a tilt where no horizon is on the screen.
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
    viewport: { width: 1440, height: 900 },
});

interface Api extends CoreMapApi {
    Baselayers: {
        getActiveKey(): string | null;
        setBaseLayer(key: string): unknown;
        registerBaseLayer(key: string, definition: Record<string, unknown>): unknown;
    };
}

const DEM_SEGMENT = "__e2e_levels_dem__";
const TILE_SEGMENT = "__e2e_levels_ground__";
/** The first level that says the sea is at 0 m. */
const FINE_LEVEL = 10;
/** The summit's elevation tile, away from any land. */
const SUMMIT = { z: 11, x: 324, y: 1343 };
const VIEW = (() => {
    const side = 2 ** SUMMIT.z;
    const north = Math.PI * (1 - (2 * (SUMMIT.y + 0.5)) / side);
    return {
        center: {
            lng: ((SUMMIT.x + 0.5) / side) * 360 - 180,
            lat: (Math.atan(Math.sinh(north)) * 180) / Math.PI,
        },
        zoom: 12,
        pitch: 52,
        bearing: 0,
    };
})();

/** Answers elevation and image. Returns how many tiles of each kind were asked. */
async function serveGround(page: Page): Promise<{ fine: number; floor: number }> {
    const served = { fine: 0, floor: 0 };
    const tiles = { summit: flatDemTile(3000), sea: flatDemTile(0), floor: flatDemTile(-8000) };
    await page.context().route(`**/${DEM_SEGMENT}/**`, (route) => {
        const [z = 0, x = 0, y = 0] = (
            new URL(route.request().url()).pathname.match(/\d+(?=[/.])/g) ?? []
        )
            .slice(-3)
            .map(Number);
        const deeper = z - SUMMIT.z;
        const isSummit = deeper >= 0 && x >> deeper === SUMMIT.x && y >> deeper === SUMMIT.y;
        served[z >= FINE_LEVEL ? "fine" : "floor"] += 1;
        const sea = z >= FINE_LEVEL ? tiles.sea : tiles.floor;
        return route.fulfill({ contentType: "image/png", body: isSummit ? tiles.summit : sea });
    });
    await page
        .context()
        .route(`**/${TILE_SEGMENT}/**`, (route) =>
            route.fulfill({ contentType: "image/png", body: tiles.sea })
        );
    return served;
}

/** Puts the synthetic basemap on, frames the view twice, and waits for the engine to rest. */
async function show(page: Page): Promise<void> {
    await page.evaluate(
        ({ tiles, dem, pitch }) => {
            const { Baselayers } = (window as Win<Api>).GeoLeaf;
            const at = (segment: string): string => `${location.origin}/${segment}/{z}/{x}/{y}.png`;
            Baselayers.registerBaseLayer("e2e-levels", {
                id: "e2e-levels",
                label: "e2e-levels",
                url: at(tiles),
                attribution: "© E2E",
                terrain: {
                    enabled: true,
                    demUrl: at(dem),
                    default3D: true,
                    exaggeration: 1,
                    pitch,
                },
            });
            Baselayers.setBaseLayer("e2e-levels");
        },
        { tiles: TILE_SEGMENT, dem: DEM_SEGMENT, pitch: VIEW.pitch }
    );
    await expect
        .poll(() => page.evaluate(() => (window as Win<Api>).GeoLeaf.Baselayers.getActiveKey()))
        .toBe("e2e-levels");
    // Twice: the terrain comes with the first rest above its zoom floor, its tiles with the next.
    for (const zoom of [VIEW.zoom + 0.3, VIEW.zoom]) {
        await page.evaluate(
            (view) =>
                new Promise<void>((resolve) => {
                    const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                    map.jumpTo(view);
                    map.once("idle", () => resolve());
                    map.triggerRepaint();
                }),
            { ...VIEW, zoom }
        );
    }
}

/** How many pixels of the map's canvas are left transparent, and whether a relief is on. */
function unpainted(page: Page): Promise<{ pixels: number; terrain: boolean }> {
    return page.evaluate(() => {
        const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const source = map.getCanvas();
        // Drawn and copied in one task: the buffer is not kept past it.
        map.redraw();
        const copy = new OffscreenCanvas(source.width, source.height).getContext("2d");
        if (!copy) throw new Error("pas de contexte 2D");
        copy.drawImage(source, 0, 0);
        const { data } = copy.getImageData(0, 0, source.width, source.height);
        let pixels = 0;
        for (let at = 3; at < data.length; at += 4) if ((data[at] ?? 0) < 20) pixels += 1;
        return { pixels, terrain: map.getTerrain() !== null };
    });
}

test("les niveaux d'altitude se contredisent : tout le sol dessiné porte son image", async ({
    page,
    context,
}) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    const served = await serveGround(page);
    await bootMapUntilLoaded(page);
    // The profile's basemap goes on after the map: what is set before it would be undone.
    await awaitSettledCamera(page);
    await show(page);
    expect(served.fine, "aucune altitude fine").toBeGreaterThan(0);
    expect(served.floor, "aucune altitude grossière").toBeGreaterThan(0);
    expect(await unpainted(page)).toEqual({ pixels: 0, terrain: true });
});
