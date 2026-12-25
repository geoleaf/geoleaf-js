/**
 * e2e/50 — the printed map asks the live map's transform for its tiles: authenticated tiles
 * carry the token in print too.
 *
 * 🛑 THE PRINT NEVER CARRIED THE TRANSFORM. It copied `_requestManager._transformRequest` — a
 * field MapLibre does not write: every version measured names it `_transformRequestFn` — behind
 * a cast that kept the compiler from seeing it. The off-screen map the print renders was created
 * with no transform, and the vector tiles only the connector's bridge authenticates left
 * without a token: a protected layer printed empty.
 *
 * ⚠️ THE WITNESS: the printed extent lies on another continent than the live map's view, and a
 * request is judged only when its tile lies in that extent. Once both maps carry the token,
 * nothing else tells their requests apart — and the live map keeps asking for tiles after
 * `loaded()`: parent tiles among them, seen arriving once the capture had started.
 *
 * The reference profile opens on its whole extent, which holds every continent: the live map is
 * therefore PLACED, near the western edge of that extent and close enough that none of its
 * tiles reaches the printed one, before the protected source is added.
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootWithoutServiceWorker } from "./helpers/connector.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, PluginsApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE, positionInExtent } from "./helpers/reference-profile.js";

/** A geographic box, as the print takes it. */
interface Extent {
    minLng: number;
    minLat: number;
    maxLng: number;
    maxLat: number;
}

/** What this spec calls on the page. */
interface Api extends CoreMapApi, PluginsApi {
    Connector: { configure(config: { baseUrl: string; getToken: () => string }): Promise<unknown> };
    Print: {
        captureExtent(bbox: Extent, options: { format: string; dpi: number }): Promise<unknown>;
    };
}

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

const BASE = "https://api.geoleaf-e2e.test";
// Dotted, so the connector's "static token" heuristic stays quiet.
const HOST_TOKEN = "eyJob3N0.payload.sig";
// Where the live map is placed: near the western edge of the profile's extent.
const LIVE_VIEW = { center: positionInExtent(0.2, 0.5), zoom: 6 };
// On another continent than the live map's view: near the eastern edge of the extent.
const PRINTED_SW = positionInExtent(0.77, 0.5);
const PRINTED_NE = positionInExtent(0.8, 0.58);
const PRINTED_EXTENT: Extent = {
    minLng: PRINTED_SW.lng,
    minLat: PRINTED_SW.lat,
    maxLng: PRINTED_NE.lng,
    maxLat: PRINTED_NE.lat,
};

/**
 * Whether a tile, read from its `z/x/y` path, overlaps the printed extent's longitudes.
 */
function inPrintedExtent(url: string): boolean {
    const [z = 0, x = 0] = (url.split("/tiles/")[1] ?? "").split("/").map(Number);
    const span = 360 / 2 ** z;
    const west = x * span - 180;
    return west < PRINTED_EXTENT.maxLng && west + span > PRINTED_EXTENT.minLng;
}

test("[print] une carte imprimée demande ses tuiles protégées avec le jeton de la carte vivante", async ({
    page,
}) => {
    const tiles: { url: string; authorization: string | null }[] = [];
    await page.route(`${BASE}/**`, async (route) => {
        const request = route.request();
        if (request.url().includes("/tiles/")) {
            tiles.push({
                url: request.url(),
                authorization: request.headers()["authorization"] ?? null,
            });
        }
        await route.fulfill({
            status: 200,
            contentType: "application/x-protobuf",
            body: Buffer.alloc(0),
        });
    });

    await bootWithoutServiceWorker(page);
    await page.evaluate(
        async ({ baseUrl, token, view }) => {
            const w = window as Win<Api>;
            await w.GeoLeaf.plugins.load("connector");
            await w.GeoLeaf.Connector.configure({ baseUrl, getToken: () => token });
            await w.GeoLeaf.plugins.load("print");
            const map = w.GeoLeaf.Core.getMap().getNativeMap();
            map.jumpTo(view);
            map.addSource("protected", {
                type: "vector",
                tiles: [`${baseUrl}/tiles/{z}/{x}/{y}.pbf`],
                minzoom: 0,
                maxzoom: 14,
            });
            map.addLayer({
                id: "protected-line",
                type: "line",
                source: "protected",
                "source-layer": "probe",
            });
        },
        { baseUrl: BASE, token: HOST_TOKEN, view: LIVE_VIEW }
    );

    // The live map carries the token — that part never failed.
    await expect.poll(() => tiles.length, { timeout: 15000 }).toBeGreaterThan(0);
    expect(tiles.every((t) => t.authorization === `Bearer ${HOST_TOKEN}`)).toBe(true);

    // Let the live map go quiet, then render off-screen.
    await page.waitForFunction(
        () => (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().loaded(),
        null,
        { timeout: 20000 }
    );
    const mark = tiles.length;
    const rendered = await page.evaluate(async (bbox) => {
        const w = window as Win<Api>;
        const result = await w.GeoLeaf.Print.captureExtent(bbox, { format: "A4", dpi: 72 });
        return result !== null;
    }, PRINTED_EXTENT);

    // THE WITNESS: the live map never looked at the printed extent, and the off-screen map asked
    // for tiles of it. The live map's own late requests are not judged.
    expect(rendered, "captureExtent n'a rien rendu").toBe(true);
    expect(tiles.slice(0, mark).filter((t) => inPrintedExtent(t.url))).toEqual([]);
    const printed = tiles.slice(mark).filter((t) => inPrintedExtent(t.url));
    expect(
        printed.length,
        "la carte hors écran n'a demandé aucune tuile de l'emprise imprimée"
    ).toBeGreaterThan(0);
    // THE SUBJECT: each of them carried the token of the live map.
    expect(printed.map((t) => t.authorization)).toEqual(printed.map(() => `Bearer ${HOST_TOKEN}`));
});
