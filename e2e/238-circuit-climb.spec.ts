/**
 * 238 — THE CLIMB LEFT WHILE A CIRCUIT IS FOLLOWED: the guidance starts without it, then the banner
 * says how much is left to climb and how high one stands, and the credit leaves with the session.
 *
 * The elevation is the spec's own — one hill, repeated — held back until the test releases it: the
 * start of the guidance must not wait for it. The geolocation is fake and driven by hand.
 *
 * Target: deploy-coverage (port 8769).
 */
import type { Locator, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { cardButton, clickCircuit, isElevationTile, showCircuit } from "./helpers/circuit.js";
import { hillDemTile } from "./helpers/dem-tile.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE, referenceCircuit } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("coverage"), serviceWorkers: "block" });

const CIRCUIT = referenceCircuit();
const SIDE = ".gl-poi-sidepanel";

/** The climb of the profile, and where its first climb worth announcing starts. */
interface Profile {
    ascent: number;
    descent: number;
    elevations: number[];
    distances: number[];
    positions: [number, number][];
    climbs: { from: number; to: number; ascent: number }[];
}

interface Api {
    ElevationProfile: {
        compute(line: [number, number][]): Promise<{ ok: boolean; profile: Profile }>;
    };
}

/** The page's `window`, with what the fake geolocation puts on it. */
type WalkWin = Window & { __walk(longitude: number, latitude: number): void };

/** Installs a geolocation the test drives: each fix is one minute later. */
async function fakeGeolocation(page: Page): Promise<void> {
    await page.addInitScript(() => {
        type Fix = { coords: Record<string, number | null>; timestamp: number };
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
            __walk: (longitude: number, latitude: number) =>
                watchers.forEach((ok) =>
                    ok({
                        coords: { longitude, latitude, accuracy: 6, heading: null, speed: 1 },
                        timestamp: (clock += 60_000),
                    })
                ),
        });
    });
}

const walk = (page: Page, [lng, lat]: [number, number]): Promise<void> =>
    page.evaluate(([x, y]: [number, number]) => (window as unknown as WalkWin).__walk(x, y), [
        lng,
        lat,
    ] as [number, number]);

/** The metres a cell of the banner shows. */
const metres = async (cell: Locator): Promise<number> =>
    Number(((await cell.textContent()) ?? "").replace(/[^\d-]/g, ""));

test.beforeEach(async ({ page }) => {
    await fakeGeolocation(page);
    await installSignals(page);
});

test("le guidage part sans l'altitude, puis dit ce qu'il reste à monter", async ({
    context,
    page,
}) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    let release = (): void => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const body = hillDemTile();
    await context.route(
        (url) => isElevationTile(url.href),
        async (route) => {
            await held;
            await route
                .fulfill({
                    contentType: "image/png",
                    headers: { "access-control-allow-origin": "*" },
                    body,
                })
                .catch(() => {});
        }
    );
    await bootPage(page);
    const line = await showCircuit(page, CIRCUIT);
    await clickCircuit(page, CIRCUIT);
    await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
    await cardButton(page, "routing.circuit", SIDE).click();
    await expect(page.locator(".gl-nav-controls")).toBeVisible({ timeout: 15_000 });

    // The elevation has not answered: the banner is the one of a circuit without altitude.
    const banner = page.locator(".gl-nav-banner--circuit");
    const [left, high] = [0, 1].map((i) => banner.locator(".gl-nav-banner__climb").nth(i));
    const credit = page.locator(".gl-nav-elevation-credit");
    if (!left || !high) throw new Error("deux cellules attendues");
    const [start] = line;
    if (!start) throw new Error("le circuit n'a pas de sommet");
    await walk(page, start);
    await expect(banner).toContainText("Parcouru");
    await expect(left).toBeHidden();
    await expect(credit).toHaveCount(0);

    release();
    await expect(left).toBeVisible({ timeout: 20_000 });
    await expect(credit).toBeVisible();
    const profile = await page.evaluate(
        async (path) => (await (window as Win<Api>).GeoLeaf.ElevationProfile.compute(path)).profile,
        line
    );
    // The figure of the panel, and the terrain under the start.
    expect(profile.ascent).toBeGreaterThan(0);
    expect(await metres(left)).toBe(Math.round(profile.ascent));
    expect(Math.abs((await metres(high)) - (profile.elevations[0] ?? NaN))).toBeLessThanOrEqual(1);

    // Along the circuit: less and less to climb, and nothing at its end.
    const seen: number[] = [];
    const stride = Math.max(1, Math.floor(profile.positions.length / 25));
    for (let i = stride; i < profile.positions.length; i += stride) {
        await walk(page, profile.positions[i] as [number, number]);
        seen.push(await metres(left));
    }
    await walk(page, line.at(-1) as [number, number]);
    expect(seen).toEqual([...seen].sort((a, b) => b - a));
    expect(seen.at(-1)).toBeLessThan(Math.round(profile.ascent));

    await page.locator(".gl-nav-controls__stop").click();
    await expect(banner).toHaveCount(0);
    await expect(credit).toHaveCount(0);
});

test("un circuit commencé à son autre bout se suit, et se monte, dans ce sens", async ({
    context,
    page,
}) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    const body = hillDemTile();
    await context.route(
        (url) => isElevationTile(url.href),
        (route) =>
            route.fulfill({
                contentType: "image/png",
                headers: { "access-control-allow-origin": "*" },
                body,
            })
    );
    await bootPage(page);
    const line = await showCircuit(page, CIRCUIT);
    await clickCircuit(page, CIRCUIT);
    await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
    await cardButton(page, "routing.circuit", SIDE).click();
    await expect(page.locator(".gl-nav-controls")).toBeVisible({ timeout: 15_000 });
    const { ascent, descent } = await page.evaluate(
        async (path) => (await (window as Win<Api>).GeoLeaf.ElevationProfile.compute(path)).profile,
        line
    );
    // Otherwise the figure below would say nothing of the direction.
    expect(Math.round(ascent)).not.toBe(Math.round(descent));

    const banner = page.locator(".gl-nav-banner--circuit");
    const left = banner.locator(".gl-nav-banner__climb").first();
    await walk(page, line.at(-1) as [number, number]);
    await expect(left).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => metres(left)).toBe(Math.round(descent));
    // Step by step: a leap of several kilometres in a minute is refused as a false fix.
    for (let part = 19; part >= 10; part--) {
        await walk(page, line[Math.floor((line.length * part) / 20)] as [number, number]);
    }
    await expect.poll(() => metres(left)).toBeLessThan(Math.round(descent));
});

test("sans altitude à lire, le bandeau garde le restant et le parcouru", async ({
    context,
    page,
}) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    let refused = 0;
    await context.route(
        (url) => isElevationTile(url.href),
        (route) => {
            refused++;
            return route.fulfill({ status: 503, body: "" });
        }
    );
    await bootPage(page);
    const line = await showCircuit(page, CIRCUIT);
    await clickCircuit(page, CIRCUIT);
    await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
    await cardButton(page, "routing.circuit", SIDE).click();
    await expect(page.locator(".gl-nav-controls")).toBeVisible({ timeout: 15_000 });
    const banner = page.locator(".gl-nav-banner--circuit");
    await walk(page, line[0] as [number, number]);
    await expect.poll(() => refused, { timeout: 15_000 }).toBeGreaterThan(0);
    await walk(page, line[1] as [number, number]);
    await expect(banner).toContainText("Parcouru");
    await expect(banner.locator(".gl-nav-banner__climb").first()).toBeHidden();
    await expect(page.locator(".gl-nav-elevation-credit")).toHaveCount(0);
    // No message either: the walker asked for a guidance, not for an altitude.
    await expect(page.locator(".gl-toast")).toHaveCount(0);
});
