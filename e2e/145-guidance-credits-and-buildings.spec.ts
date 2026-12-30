// Two things a driver — and a licence — must be able to read, proven on the delivered bundle.
//
//   ① THE CREDITS. A route owes a notice of its own, next to the map's. Neither may cover the
//     other, nor be covered by the scale or by the session's buttons, whatever the height of the
//     map's credit (one line at a desk, six on a phone), cut or read whole, guiding or not. Seen
//     before this spec: the route's notice sat at a fixed 3rem and hid the end of the map's.
//   ② THE ROUTE BEHIND THE BUILDINGS. With a terrain, a 3D building standing in front of the
//     route hid it. During a session the basemap's buildings are translucent and drawn after the
//     route; when it ends, the basemap is exactly what it was.
//
// Geometry and layer order, not pixels: unit tests prove the logic on doubles, this file proves
// the served stylesheet, the engine's real corner and the engine's real layer list.
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import type { Page } from "@playwright/test";

import { bootMapUntilLoaded } from "./helpers/boot.js";
import type { CoreMapApi, EarlyWin, PluginsApi, Win } from "./helpers/page-api.js";
import { positionInExtent, type LngLat } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** The route handed to the routing plugin and to guidance, as a provider would normalise it. */
interface PublishedRoute {
    geometry: string;
    distance: number;
    duration: number;
    provider: string;
    attribution: string;
    waypoints: { coordinates: LngLat }[];
    legs: { distance: number; duration: number; steps: object[] }[];
}

/** What this spec calls on the page. */
interface Api extends CoreMapApi, PluginsApi {
    Routing: { publishRoute(route: PublishedRoute): unknown };
    Navigation: {
        start(
            route: PublishedRoute,
            line: LngLat[],
            deps: {
                recompute(): Promise<{ ok: false; reason: string }>;
                decodeGeometry(): LngLat[];
            }
        ): void;
        stop(): void;
    };
    Notifications: {
        clearAll(): void;
        notify(message: string, options: { type: string; persistent: boolean }): void;
    };
}

/** The namespace before the routing plugin has declared its layer. */
interface EarlyApi {
    Layers?: { hasLayer?: (id: string) => boolean };
}

/** Metres per degree of arc, on the sphere the guidance measures on. */
const METRES_PER_DEGREE = 111_195;

/** Where the route starts: the middle of the profile's extent. */
const ORIGIN = positionInExtent(0.5, 0.5);

/**
 * A position `east` metres east of {@link ORIGIN}, at the five decimals a polyline keeps.
 *
 * @param east - Distance from the origin, in metres.
 */
function at(east: number): LngLat {
    const perDegreeLng = METRES_PER_DEGREE * Math.cos((ORIGIN.lat * Math.PI) / 180);
    return [Number((ORIGIN.lng + east / perDegreeLng).toFixed(5)), Number(ORIGIN.lat.toFixed(5))];
}

/** A straight 400 m route, heading east, with a vertex in its middle. */
const START = at(0);
const END = at(400);
const LINE: LngLat[] = [START, at(200), END];

/**
 * Encodes a line as a polyline of precision 5 — the geometry a routing provider answers with.
 *
 * @param line - The positions, `[longitude, latitude]`.
 */
function encodePolyline(line: LngLat[]): string {
    const chunk = (delta: number): string => {
        let value = delta < 0 ? ~(delta << 1) : delta << 1;
        let out = "";
        while (value >= 0x20) {
            out += String.fromCharCode((0x20 | (value & 0x1f)) + 63);
            value >>= 5;
        }
        return out + String.fromCharCode(value + 63);
    };
    let previous: [number, number] = [0, 0];
    let encoded = "";
    for (const [lng, lat] of line) {
        const scaled: [number, number] = [Math.round(lat * 1e5), Math.round(lng * 1e5)];
        encoded += chunk(scaled[0] - previous[0]) + chunk(scaled[1] - previous[1]);
        previous = scaled;
    }
    return encoded;
}

const ROUTE: PublishedRoute = {
    geometry: encodePolyline(LINE),
    distance: 400,
    duration: 40,
    provider: "valhalla",
    attribution: "© OpenStreetMap contributors",
    waypoints: [{ coordinates: START }, { coordinates: END }],
    legs: [{ distance: 400, duration: 40, steps: [] }],
};

/** A map credit of several lines on a phone. */
const LONG_CREDIT =
    "Tiles © Esri — Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, " +
    "IGP, UPR-EGP, and the GIS User Community";

/** The surfaces that may not hide a credit. */
const MAP_CREDIT = ".maplibregl-ctrl-attrib";
const ROUTE_CREDIT = ".gl-routing-attribution";
const OTHERS = [
    ".gl-shell__scale .gl-scale-main-wrapper",
    ".gl-branding",
    ".gl-shell__map-buttons",
    ".gl-nav-controls",
    ".gl-nav-notice",
];

/** Boots, draws a basemap with `LONG_CREDIT`, and publishes the route. */
async function bootWithRoute(page: Page): Promise<void> {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: { watchPosition: () => 1, clearWatch: () => {}, getCurrentPosition: () => {} },
        });
    });
    await bootMapUntilLoaded(page);
    await page.waitForFunction(
        () => (window as EarlyWin<EarlyApi>).GeoLeaf?.Layers?.hasLayer?.("routing-route") === true
    );
    await page.evaluate(
        ([route, credit]) => {
            const gl = (window as Win<Api>).GeoLeaf;
            const map = gl.Core.getMap().getNativeMap();
            map.addSource("long-credit", {
                type: "geojson",
                data: { type: "FeatureCollection", features: [] },
                attribution: credit,
            });
            map.addLayer({ id: "long-credit", type: "line", source: "long-credit" });
            gl.Routing.publishRoute(route);
        },
        [ROUTE, LONG_CREDIT] as const
    );
    await expect(page.locator(MAP_CREDIT)).toContainText("GIS User Community");
    await expect(page.locator(ROUTE_CREDIT)).toBeVisible();
}

async function startGuidance(page: Page): Promise<void> {
    await page.evaluate(
        async ([route, line]) => {
            const gl = (window as Win<Api>).GeoLeaf;
            await gl.plugins.load("navigation");
            gl.Navigation.start(route, line, {
                recompute: async () => ({ ok: false as const, reason: "network" }),
                decodeGeometry: () => line,
            });
        },
        [ROUTE, LINE] as const
    );
}

/**
 * The pairs of surfaces that overlap, among the credits and what lives near them — two of those
 * included: the session's buttons cut the zoom off the scale once the notice was dismissed.
 */
function overlaps(page: Page): Promise<string[]> {
    return page.evaluate(
        ([credits, others]) => {
            const box = (s: string) => {
                const r = document.querySelector(s)?.getBoundingClientRect();
                return r && r.height > 0 && r.width > 0 ? { s, r } : null;
            };
            const all = [...credits, ...others].map(box);
            const found: string[] = [];
            all.forEach((a, i) => {
                if (!a) return void (credits[i] && found.push(`${credits[i]} absent`));
                for (const b of all.slice(i + 1)) {
                    if (!b) continue;
                    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
                    const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
                    if (w > 0.5 && h > 0.5) found.push(`${a.s} × ${b.s} (${w} × ${h})`);
                }
                if (a.r.bottom > window.innerHeight + 0.5) found.push(`${a.s} hors écran`);
            });
            return found;
        },
        [[MAP_CREDIT, ROUTE_CREDIT], OTHERS] as const
    );
}

test.describe("① les deux crédits restent lisibles", () => {
    for (const viewport of [
        { width: 390, height: 844 },
        { width: 1440, height: 900 },
    ]) {
        test(`${viewport.width} × ${viewport.height}, hors guidage puis pendant`, async ({
            page,
        }) => {
            await page.setViewportSize(viewport);
            await bootWithRoute(page);
            // The text of a system whose font is wider than this one's: the page names no font
            // file, so the credits must hold apart whatever the width of their letters.
            await page
                .locator(ROUTE_CREDIT)
                .evaluate((el) => el.style.setProperty("letter-spacing", "0.08em"));
            const poll = expect.poll(() => overlaps(page), { timeout: 10_000 });
            await poll.toEqual([]);

            await startGuidance(page);
            await expect(page.locator(".gl-nav-controls")).toBeVisible();
            await expect.poll(() => overlaps(page), { timeout: 10_000 }).toEqual([]);

            // Cut on a phone, the map's credit is read whole once touched: the route's stays clear.
            if (viewport.width > 640) return;
            await page.locator(".gl-nav-notice__dismiss").click();
            await expect.poll(() => overlaps(page), { timeout: 10_000 }).toEqual([]);
            const isCut = () =>
                page
                    .locator(`${MAP_CREDIT}-inner`)
                    .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
            expect(await isCut(), "the map's credit was not cut").toBe(true);
            await page.locator(MAP_CREDIT).click();
            await expect.poll(isCut).toBe(false);
            await expect.poll(() => overlaps(page), { timeout: 10_000 }).toEqual([]);
        });
    }
});

test.describe("① bis — un message du cœur ne couvre pas le bouton de l'avis de départ", () => {
    // Shown on purpose, not waited for: the boot's own toast comes and goes with the network, and
    // a check that met it one run in two would judge nothing the other time.
    for (const viewport of [
        { width: 390, height: 844 },
        { width: 1024, height: 900 },
        { width: 1440, height: 900 },
    ]) {
        test(`${viewport.width} × ${viewport.height}`, async ({ page }) => {
            await page.setViewportSize(viewport);
            await bootWithRoute(page);
            await startGuidance(page);
            const dismiss = page.locator(".gl-nav-notice__dismiss");
            await expect(dismiss).toBeVisible();
            // As wide as the boot's: on a desk a short one stays clear of the button by its width.
            await page.evaluate(() => {
                const n = (window as Win<Api>).GeoLeaf.Notifications;
                n.clearAll();
                n.notify("Message du cœur, long comme celui du thème appliqué", {
                    type: "info",
                    persistent: true,
                });
            });
            await expect(page.locator(".gl-toast", { hasText: "Message du cœur" })).toBeVisible();
            // Every height a credit takes, not one: the button met the toast between 20 and 60 px
            // of credit, and a taller one lifted it clear — a single height could miss the case.
            // Polled: the boot veil may still be fading, and the boot's own toast passing by.
            const covered = () =>
                dismiss.evaluate((button) => {
                    const toast = [...document.querySelectorAll(".gl-toast")].some((t) =>
                        t.textContent?.includes("Message du cœur")
                    );
                    if (!toast) return ["aucun message affiché"];
                    const host = button.closest<HTMLElement>(".maplibregl-map");
                    if (!host) return ["aucune carte autour du bouton"];
                    return [0, 20, 40, 60, 80, 120].filter((height) => {
                        host.style.setProperty("--gl-nav-credit-clearance", `${height}px`);
                        const r = button.getBoundingClientRect();
                        const x = r.left + r.width / 2;
                        return [0.2, 0.5, 0.8].some(
                            (f) =>
                                !button.contains(document.elementFromPoint(x, r.top + r.height * f))
                        );
                    });
                });
            await expect.poll(covered, { timeout: 10_000 }).toEqual([]);
        });
    }
});

test.describe("② le tracé se voit à travers les bâtiments 3D du fond", () => {
    test("transparents et dessinés après le tracé pendant le guidage, rendus ensuite", async ({
        page,
    }) => {
        await bootWithRoute(page);
        /** Where the buildings stand, and how opaque they are. */
        const read = () =>
            page.evaluate(() => {
                const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                const order = map.getLayersOrder();
                return {
                    order,
                    opacity: map.getPaintProperty("building-3d", "fill-extrusion-opacity"),
                    above: order.indexOf("building-3d") > order.indexOf("gl-routing-route-line"),
                };
            });
        await page.evaluate(() => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const empty = { type: "FeatureCollection" as const, features: [] };
            map.addSource("buildings", { type: "geojson", data: empty });
            map.addLayer(
                {
                    id: "building-3d",
                    type: "fill-extrusion",
                    source: "buildings",
                    paint: { "fill-extrusion-opacity": 0.8 },
                },
                map.getLayersOrder().find((id) => id.startsWith("gl-"))
            );
            map.addSource("flat-dem", {
                type: "raster-dem",
                tiles: ["data:image/png;base64,"],
                tileSize: 256,
            });
            map.setTerrain({ source: "flat-dem" });
        });
        const before = await read();
        // The witness: without a session, the building stands before the route, opaque.
        expect(before.above).toBe(false);
        expect(before.opacity).toBe(0.8);

        await startGuidance(page);
        await expect.poll(async () => (await read()).above).toBe(true);
        expect((await read()).opacity).toBeLessThan(0.5);

        await page.evaluate(() => (window as Win<Api>).GeoLeaf.Navigation.stop());
        await expect.poll(read).toEqual(before);
    });
});
