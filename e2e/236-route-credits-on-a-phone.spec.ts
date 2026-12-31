/**
 * 236 — ON A PHONE, THE CREDIT OF A ROUTING ENGINE'S ANSWER IS READ
 *
 * The licence of the data asks for its credit on screen. On the map it is a line above the bottom
 * edge, and two sheets hid it, for two different reasons, measured at 412 px:
 *
 * - the sheet « Itinéraire » COVERS the foot of the map: the credit lay under it, so the panel
 *   carries it too, in this layout only;
 * - the sheet of the isochrone tool TAKES ITS ROOM from the map, and the corner of the credit was
 *   lifted by that height a second time: 24 px above the top of the window.
 *
 * ⚠️ WHAT IS LOOKED AT: the element met at the middle of the credit. An element in the document
 * proves nothing here: both credits were in it.
 */
import fs from "node:fs";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";

import packages from "../scripts/lib/packages.cjs";
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";
import { openPane, startTool } from "./helpers/shell.js";

/** An answer of the engine, captured from the public server and versioned with its plugin. */
function captured(plugin: string, file: string): unknown {
    const { absDir } = packages.requireByDirName(plugin) as { absDir: string };
    return JSON.parse(fs.readFileSync(path.join(absDir, "fixtures", file), "utf8"));
}

const ROUTE = captured("routing", "valhalla-reunion-3-waypoints.json");
/** Kept with its question: the durations it answers for. */
const ZONES = captured("isochrone", "valhalla-isochrone-nominal.json") as {
    request: { locations: { lat: number; lon: number }[]; contours: { time: number }[] };
    body: unknown;
};

/** What this spec calls on the page. */
type Live = Window & {
    GeoLeaf: {
        Isochrone: {
            compute(options: {
                origin: [number, number];
                minutes: number[];
            }): Promise<{ ok: boolean }>;
        };
    };
};

/** Whether the element is what stands at its own middle, and inside the window. */
function isRead(credit: Locator): Promise<boolean> {
    return credit.evaluate((el: HTMLElement) => {
        const { left, top, width, height } = el.getBoundingClientRect();
        const before = el.style.pointerEvents;
        // The credit of the map lets the pointer through: hit-tested as a thing the pointer meets.
        el.style.pointerEvents = "auto";
        const met = document.elementFromPoint(left + width / 2, top + height / 2);
        el.style.pointerEvents = before;
        return width > 0 && met !== null && el.contains(met);
    });
}

/** The application, its engine answered by the captured answers. */
async function boot(page: Page): Promise<void> {
    await serveBasemapTilesLocally(page.context(), REFERENCE_PROFILE);
    await page.route(
        (url) => /\/(route|isochrone)$/.test(url.pathname),
        (route) =>
            route.fulfill({
                json: new URL(route.request().url()).pathname === "/isochrone" ? ZONES.body : ROUTE,
                headers: {
                    "access-control-allow-origin": "*",
                    "access-control-allow-headers": "*",
                },
            })
    );
    await armAppReadyWitness(page);
    await page.goto("/?lang=fr");
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 10_000 });
}

/** Two stops typed in the panel, and the route asked. */
async function computeRoute(page: Page): Promise<void> {
    await openPane(page, "routing.panel", "routing");
    for (const stop of ["-20.8823, 55.4504", "-21.3393, 55.4781"]) {
        await page.locator(".gl-routing-add__field").fill(stop);
        await page.locator(".gl-routing-add__submit").click();
    }
    await expect(page.locator(".gl-routing-steps__item")).toHaveCount(2);
    await page.locator(".gl-routing-panel__compute").click();
    await expect(page.locator(".gl-routing-attribution")).toHaveCount(1, { timeout: 20_000 });
}

test.describe("on a phone", () => {
    test.use({
        baseURL: baseURL("coverage"),
        serviceWorkers: "block",
        viewport: { width: 412, height: 915 },
        hasTouch: true,
    });

    test("le crédit de l'itinéraire se lit dans le panneau qui couvre la carte", async ({
        page,
    }) => {
        await boot(page);
        await computeRoute(page);
        const credit = page.locator(".gl-routing-panel__credit");
        await expect(credit).toContainText("OpenStreetMap");
        await credit.scrollIntoViewIfNeeded();
        await expect.poll(() => isRead(credit)).toBe(true);
    });

    test("le crédit des isochrones se lit sur la carte, au-dessus de la feuille", async ({
        page,
    }) => {
        await boot(page);
        await startTool(page, "isochrone.tool");
        const asked = ZONES.request.contours.map((contour) => contour.time);
        const [place] = ZONES.request.locations;
        if (!place) throw new Error("the captured request names no place");
        const origin: [number, number] = [place.lon, place.lat];
        const { ok } = await page.evaluate(
            ({ origin, minutes }) =>
                (window as unknown as Live).GeoLeaf.Isochrone.compute({
                    origin,
                    minutes,
                }),
            { origin, minutes: asked }
        );
        expect(ok).toBe(true);
        const credit = page.locator(".gl-isochrone-attribution");
        await expect(credit).toContainText("OpenStreetMap");
        await expect.poll(() => isRead(credit)).toBe(true);
    });
});

test.describe("on a wide window", () => {
    test.use({
        baseURL: baseURL("coverage"),
        serviceWorkers: "block",
        viewport: { width: 1280, height: 800 },
    });

    test("le crédit de l'itinéraire est sur la carte, et pas une seconde fois dans le panneau", async ({
        page,
    }) => {
        await boot(page);
        await computeRoute(page);
        await expect.poll(() => isRead(page.locator(".gl-routing-attribution"))).toBe(true);
        await expect(page.locator(".gl-routing-panel__credit")).toBeHidden();
    });
});
