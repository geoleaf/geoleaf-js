/**
 * 226 — A TIMELINE THAT COUNTS FROM NOW: what was seen, then what is forecast.
 *
 * The shipped application under a fixed clock. Two image services of the spec's own write their
 * dates from the present, one behind it and one ahead: each must be asked for the exact dates it
 * publishes, on the grid of its step, and never for the word `now`. The bar says where the present
 * is, and that what follows is a forecast.
 *
 * Target: deploy-full.
 */
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import {
    REFERENCE_PROFILE,
    defaultBasemap,
    rewriteBundle,
    type LayerConfig,
    type ProfileBundle,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block", timezoneId: "Europe/Paris" });

/** Late in the evening in UTC, already the next day in Paris: a date read in local time would shift. */
const NOW = new Date("2026-12-27T23:30:00Z");
const HOST = "https://e2e-weather.invalid";
const SEEN = { from: "now-P3D", to: "now-P1D", step: "P1D" };
const AHEAD = { from: "now+PT6H", to: "now+PT18H", step: "PT6H" };
const SEEN_DATES = ["2026-12-24", "2026-12-25", "2026-12-26"];
const AHEAD_DATES = ["2026-12-28T00:00:00Z", "2026-12-28T06:00:00Z", "2026-12-28T12:00:00Z"];

/** A 1×1 PNG: a valid answer for any image. */
const PIXEL = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64"
);

/** Every address the page asked of the spec's services. */
interface Asked {
    /** The dates asked of a service, once each, in order. */
    dates(service: string): string[];
    readonly urls: string[];
}

/** Boots on what `rewrite` lays in the bundle, the clock fixed at {@link NOW}. */
async function open(
    context: BrowserContext,
    page: Page,
    rewrite: (bundle: ProfileBundle) => void,
    settings: Record<string, unknown> = {}
): Promise<Asked> {
    const urls: string[] = [];
    await page.clock.setFixedTime(NOW);
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await context.route(`${HOST}/**`, (route) => {
        urls.push(route.request().url());
        return route.fulfill({ status: 200, contentType: "image/png", body: PIXEL });
    });
    const witness = await rewriteBundle(context, (bundle) => {
        rewrite(bundle);
        bundle.modules["timeline"] = { enabled: true, fadeSeconds: 0, ...settings };
    });
    await installSignals(page);
    await bootPage(page);
    expect(witness.served, "the spec's bundle was served").toBeGreaterThan(0);
    await expect(page.locator(".gl-timeline")).toBeVisible({ timeout: 20_000 });
    return {
        urls,
        dates: (service) => {
            const asked = urls
                .map((url) => new URL(url))
                .filter((url) => url.pathname.startsWith(`/${service}`))
                .map((url) => url.searchParams.get("TIME") ?? url.pathname.split("/")[2] ?? "");
            return [...new Set(asked)].sort();
        },
    };
}

/** The two layers: tiles whose path holds the date, and a WMS that takes it in `TIME`. */
function weather(bundle: ProfileBundle): void {
    const seen: LayerConfig = {
        id: "e2e-seen",
        label: "Pluie observée",
        zIndex: 50,
        data: { raster: { kind: "xyz", url: `${HOST}/seen/{time}/{z}/{x}/{y}.png` } },
        time: { dates: SEEN, hold: false },
    };
    const ahead: LayerConfig = {
        id: "e2e-ahead",
        label: "Pluie prévue",
        zIndex: 51,
        data: {
            raster: { kind: "wms", url: `${HOST}/ahead`, layers: "rain" },
        },
        time: { dates: AHEAD, param: "TIME", hold: false },
    };
    const file = bundle["layersFile"] as { layers: { id: string; configFile: string }[] };
    for (const layer of [seen, ahead]) {
        bundle.layerConfigs[layer.id] = layer;
        file.layers.push({
            id: layer.id,
            configFile: `layers/${layer.id}/${layer.id}_config.json`,
        });
    }
    showOnly(bundle, [seen.id, ahead.id]);
}

/** Leaves these layers alone in the theme the profile opens on. */
function showOnly(bundle: ProfileBundle, ids: readonly string[]): void {
    const theme = bundle.themes.themes.find((t) => t.id === bundle.themes.defaultTheme);
    if (!theme) throw new Error("the profile's default theme is not in its bundle");
    theme.layers = ids.map((id) => ({ id, visible: true }));
}

const next = (page: Page) => page.getByRole("button", { name: "Date suivante" });
const shown = (page: Page) => page.locator(".gl-timeline__date");
const cursor = (page: Page) => page.locator(".gl-timeline").getByRole("slider");

test("what was seen, then the forecast: each service gets its own dates", async ({
    context,
    page,
}) => {
    const asked = await open(context, page, weather);
    await expect(page.locator(".gl-timeline__now")).toHaveText("Maintenant");
    await expect(shown(page)).toContainText("24 décembre 2026");
    await expect(shown(page)).not.toContainText("Prévision");

    for (const day of ["25", "26"]) {
        await next(page).click();
        await expect(shown(page)).toContainText(`${day} décembre 2026`);
        await expect(shown(page)).not.toContainText("Prévision");
    }
    for (const hour of ["00:00", "06:00", "12:00"]) {
        await next(page).click();
        await expect(shown(page)).toContainText(`28 décembre 2026 à ${hour}`);
        await expect(shown(page)).toContainText("Prévision");
        await expect(cursor(page)).toHaveAttribute("aria-valuetext", /Prévision$/);
    }

    await expect.poll(() => asked.dates("seen")).toEqual(SEEN_DATES);
    await expect
        .poll(() => asked.dates("ahead").filter((date) => date.startsWith("2026")))
        .toEqual(AHEAD_DATES);
    expect(asked.urls.filter((url) => /now/i.test(url))).toEqual([]);
});

test("opens on the present, without a mark when the profile hides it", async ({
    context,
    page,
}) => {
    await open(context, page, weather, { initialDate: "now", showNow: false });
    // The last date reached: the day before is over, the forecast has not begun.
    await expect(shown(page)).toHaveText("26 décembre 2026");
    await expect(page.locator(".gl-timeline__now")).toBeHidden();
    await next(page).click();
    await expect(shown(page)).toHaveText("28 décembre 2026 à 00:00");
});

test("a basemap dated from now opens on its first date", async ({ context, page }) => {
    const asked = await open(context, page, (bundle) => {
        const key = Object.keys(bundle.basemaps.basemaps).find(
            (k) => bundle.basemaps.basemaps[k]?.id === defaultBasemap().id
        );
        const basemap = key === undefined ? undefined : bundle.basemaps.basemaps[key];
        if (!basemap) throw new Error("the profile's default basemap is not in its bundle");
        basemap["url"] = `${HOST}/base/{time}/{z}/{x}/{y}.png`;
        basemap["time"] = { dates: SEEN };
        showOnly(bundle, []);
    });
    await expect(shown(page)).toHaveText("24 décembre 2026");
    await next(page).click();
    await expect(shown(page)).toHaveText("25 décembre 2026");
    await expect.poll(() => asked.dates("base")).toContain("2026-12-25");
    expect(asked.dates("base")[0]).toBe("2026-12-24");
    expect(asked.urls.filter((url) => /now/i.test(url))).toEqual([]);
});

test("a daily series written at an hour keeps it: the service gets the hour it publishes", async ({
    context,
    page,
}) => {
    const asked = await open(context, page, (bundle) => {
        weather(bundle);
        const ahead = bundle.layerConfigs["e2e-ahead"];
        if (!ahead) throw new Error("the spec's own layer is not in the bundle");
        const dates = { from: "2026-12-28T18:00:00Z", to: "2026-12-30T18:00:00Z", step: "P1D" };
        ahead["time"] = { dates, param: "TIME" };
        showOnly(bundle, [ahead.id]);
    });
    await expect(shown(page)).toContainText("28 décembre 2026 à 18:00");
    await next(page).click();
    await expect(shown(page)).toContainText("29 décembre 2026 à 18:00");
    await expect.poll(() => asked.dates("ahead")).toContain("2026-12-29T18:00:00Z");
    expect(asked.dates("ahead").filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))).toEqual([]);
});
