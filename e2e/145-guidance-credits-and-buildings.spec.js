// @ts-check
// Two things a driver — and a licence — must be able to read, proven on the delivered bundle.
//
//   ① THE CREDITS. A route owes a notice of its own, next to the map's. Neither may cover the
//     other, nor be covered by the scale or by the session's buttons, whatever the height of the
//     map's credit (one line at a desk, six on a phone), folded or open, guiding or not. Seen
//     before this spec: the route's notice sat at a fixed 3rem and hid the end of the map's.
//   ② THE ROUTE BEHIND THE BUILDINGS. With a terrain, a 3D building standing in front of the
//     route hid it. During a session the basemap's buildings are translucent and drawn after the
//     route; when it ends, the basemap is exactly what it was.
//
// Geometry and layer order, not pixels: unit tests prove the logic on doubles, this file proves
// the served stylesheet, the engine's real corner and the engine's real layer list.
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilLoaded } from "./helpers/boot.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const LINE = [
    [55.4781, -21.0964],
    [55.480028, -21.0964],
    [55.481956, -21.0964],
];

const ROUTE = {
    // LINE, as an encoded polyline (precision 5).
    geometry: "nkw_CcqrqI?cK?cK",
    distance: 400,
    duration: 40,
    provider: "valhalla",
    attribution: "© OpenStreetMap contributors",
    waypoints: [{ coordinates: LINE[0] }, { coordinates: LINE[2] }],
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
    ".maplibregl-ctrl-bottom-left .gl-scale-main-wrapper",
    ".gl-nav-controls",
    ".gl-nav-notice",
];

/**
 * Boots, draws a basemap with `LONG_CREDIT`, and publishes the route.
 * @param {import('@playwright/test').Page} page
 */
async function bootWithRoute(page) {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: { watchPosition: () => 1, clearWatch: () => {}, getCurrentPosition: () => {} },
        });
    });
    await bootMapUntilLoaded(page);
    await page.waitForFunction(
        () => /** @type {any} */ (window).GeoLeaf?.Layers?.hasLayer?.("routing-route") === true
    );
    await page.evaluate(([route, credit]) => {
        const gl = /** @type {any} */ (window).GeoLeaf;
        const map = gl.Core.getMap().getNativeMap();
        map.addSource("long-credit", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
            attribution: credit,
        });
        map.addLayer({ id: "long-credit", type: "line", source: "long-credit" });
        gl.Routing.publishRoute(route);
    }, /** @type {[any, string]} */ ([ROUTE, LONG_CREDIT]));
    await expect(page.locator(MAP_CREDIT)).toContainText("GIS User Community");
    await expect(page.locator(ROUTE_CREDIT)).toBeVisible();
}

/** @param {import('@playwright/test').Page} page */
async function startGuidance(page) {
    await page.evaluate(async ([route, line]) => {
        const gl = /** @type {any} */ (window).GeoLeaf;
        await gl.plugins.load("navigation");
        gl.Navigation.start(route, line, {
            recompute: async () => ({ ok: false, reason: "network" }),
            decodeGeometry: () => line,
        });
    }, /** @type {[any, any]} */ ([ROUTE, LINE]));
}

/**
 * The pairs of surfaces that overlap, among the credits and what lives near them — two of those
 * included: the session's buttons cut the zoom off the scale once the notice was dismissed.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<string[]>}
 */
function overlaps(page) {
    return page.evaluate(
        ([credits, others]) => {
            const box = (/** @type {string} */ s) => {
                const r = document.querySelector(s)?.getBoundingClientRect();
                return r && r.height > 0 && r.width > 0 ? { s, r } : null;
            };
            const all = [...credits, ...others].map(box);
            /** @type {string[]} */
            const found = [];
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
        /** @type {[string[], string[]]} */ ([[MAP_CREDIT, ROUTE_CREDIT], OTHERS])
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
            const poll = expect.poll(() => overlaps(page), { timeout: 10_000 });
            await poll.toEqual([]);

            await startGuidance(page);
            await expect(page.locator(".gl-nav-controls")).toBeVisible();
            await expect.poll(() => overlaps(page), { timeout: 10_000 }).toEqual([]);

            // Folded, the map's credit is a button: the route's keeps its own line.
            if (viewport.width > 640) return;
            await page.locator(".gl-nav-notice__dismiss").click();
            await expect.poll(() => overlaps(page), { timeout: 10_000 }).toEqual([]);
            const wasOpen = await page.locator(`${MAP_CREDIT}.maplibregl-compact-show`).count();
            await page.locator(".maplibregl-ctrl-attrib-button").click();
            await expect(page.locator(`${MAP_CREDIT}.maplibregl-compact-show`)).toHaveCount(
                wasOpen ? 0 : 1
            );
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
                const n = /** @type {any} */ (window).GeoLeaf.Notifications;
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
                    const host = /** @type {HTMLElement} */ (button.closest(".maplibregl-map"));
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
                const map = /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap();
                const order = map.getLayersOrder();
                return {
                    order,
                    opacity: map.getPaintProperty("building-3d", "fill-extrusion-opacity"),
                    above: order.indexOf("building-3d") > order.indexOf("gl-routing-route-line"),
                };
            });
        await page.evaluate(() => {
            const map = /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap();
            const empty = { type: "FeatureCollection", features: [] };
            map.addSource("buildings", { type: "geojson", data: empty });
            map.addLayer(
                {
                    id: "building-3d",
                    type: "fill-extrusion",
                    source: "buildings",
                    paint: { "fill-extrusion-opacity": 0.8 },
                },
                map.getLayersOrder().find((/** @type {string} */ id) => id.startsWith("gl-"))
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

        await page.evaluate(() => /** @type {any} */ (window).GeoLeaf.Navigation.stop());
        await expect.poll(read).toEqual(before);
    });
});
