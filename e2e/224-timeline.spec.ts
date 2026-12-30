/**
 * 224 — THE TIMELINE: layers that carry dates, shown one date at a time.
 *
 * The shipped application, with two dated layers of the spec's own laid on the reference profile:
 * points that carry their date, and images whose address holds it. Both must always show the same
 * date, whatever drives the timeline: a button, the cursor, the keyboard, or playback.
 *
 * Target: deploy-full.
 */
import type { BrowserContext, Page, Route } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    basemaps,
    defaultBasemap,
    positionInExtent,
    profilePath,
    rewriteBundle,
    type LayerConfig,
} from "./helpers/reference-profile.js";
import { recordToasts } from "./helpers/toasts.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

type Api = CoreMapApi & {
    Baselayers: { setBaseLayer(key: string): void };
};
type Dated = { Timeline?: { getState(): { count: number } } };
type Filtered = { setLayerFilter(id: string, filter: unknown, owner: string): void };
type Seen = Window & typeof globalThis & { __dates: string[] };

const POINTS = "e2e-dated-points";
const IMAGES = "e2e-dated-images";
const IMAGES_LABEL = "Images datées";
const TILE_HOST = "https://e2e-tiles.invalid";
const DATES = ["2001", "2002", "2003"];
/** The property the points are told apart by, on a map that holds the layers of others. */
const MARK = "e2eMark";

const FEATURES = DATES.flatMap((date, i) =>
    ["small", "large"].map((size, j) => {
        const { lng, lat } = positionInExtent(0.35 + 0.15 * i, 0.4 + 0.2 * j);
        return {
            type: "Feature",
            id: `${date}-${size}`,
            geometry: { type: "Point", coordinates: [lng, lat] },
            properties: { date, size, [MARK]: `${date} ${size}` },
        };
    })
);

/** A 1×1 PNG: a valid answer for any tile. */
const PIXEL = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64"
);

type Tile = (route: Route, date: string) => Promise<void>;
const answer: Tile = (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: PIXEL });

/** Boots on the two dated layers; `tile` answers the images. */
async function open(
    context: BrowserContext,
    page: Page,
    settings: Record<string, unknown> = {},
    tile: Tile = answer
): Promise<void> {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await context.route(`${TILE_HOST}/**`, (route) =>
        tile(route, new URL(route.request().url()).pathname.split("/")[1] ?? "")
    );
    await context.route(`**${profilePath()}/layers/${POINTS}/data/points.geojson**`, (route) =>
        route.fulfill({ json: { type: "FeatureCollection", features: FEATURES } })
    );
    const witness = await rewriteBundle(context, (bundle) => {
        const points: LayerConfig = {
            id: POINTS,
            label: "Points datés",
            geometry: "point",
            zIndex: 60,
            data: { file: "points.geojson" },
            styles: {
                directory: "styles",
                default: "default.json",
                available: [{ id: "default", label: "Points datés", file: "default.json" }],
            },
            time: { field: "date" },
        };
        const images: LayerConfig = {
            id: IMAGES,
            label: IMAGES_LABEL,
            zIndex: 50,
            data: { raster: { kind: "xyz", url: `${TILE_HOST}/{time}/{z}/{x}/{y}.png` } },
            time: { dates: DATES },
        };
        const file = bundle["layersFile"] as { layers: { id: string; configFile: string }[] };
        for (const layer of [points, images]) {
            bundle.layerConfigs[layer.id] = layer;
            file.layers.push({
                id: layer.id,
                configFile: `layers/${layer.id}/${layer.id}_config.json`,
            });
        }
        (bundle.layerStyleDocuments ??= {})[POINTS] = {
            default: {
                id: "default",
                label: "Points datés",
                style: { shape: "circle", radius: 12, fillColor: "#b91c1c", fillOpacity: 1 },
            },
        };
        const theme = bundle.themes.themes.find((t) => t.id === bundle.themes.defaultTheme);
        if (!theme) throw new Error("the profile's default theme is not in its bundle");
        theme.layers = [
            { id: POINTS, visible: true, style: "default" },
            { id: IMAGES, visible: true },
        ];
        bundle.modules["timeline"] = {
            enabled: true,
            stepSeconds: 0.6,
            fadeSeconds: 0.2,
            ...settings,
        };
    });
    await installSignals(page);
    await page.addInitScript(() => {
        const seen: string[] = [];
        (window as Seen).__dates = seen;
        document.addEventListener("geoleaf:timeline:change", (event) => {
            const { date } = (event as CustomEvent<{ date: string }>).detail;
            if (seen.at(-1) !== date) seen.push(date);
        });
    });
    await bootPage(page);
    expect(witness.served, "the spec's bundle was served").toBeGreaterThan(0);
    await expect(page.locator(".gl-timeline")).toBeVisible({ timeout: 20_000 });
}

/** What the map draws: the marks of the points, and the date in the address of the images. */
async function drawn(page: Page): Promise<{ marks: string[]; images: string[]; copies: number }> {
    return page.evaluate(
        ({ mark, host }) => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const marks = map
                .queryRenderedFeatures()
                .map((f) => f.properties[mark] as string | undefined)
                .filter((m): m is string => m !== undefined);
            const images = Object.values(map.getStyle().sources)
                .flatMap((s) => (s.type === "raster" ? (s.tiles ?? []) : []))
                .filter((url) => url.startsWith(host))
                .map((url) => new URL(url).pathname.split("/")[1] ?? "");
            const copies = map.getLayersOrder().filter((id) => id.startsWith("gl-timeline-"));
            return { marks: [...new Set(marks)].sort(), images, copies: copies.length };
        },
        { mark: MARK, host: TILE_HOST }
    );
}

/** Expects one date everywhere: the bar, the points, the images, and nothing left of a fade. */
async function expectDate(page: Page, date: string, sizes = ["large", "small"]): Promise<void> {
    await expect(page.locator(".gl-timeline__date")).toHaveText(date);
    await expect
        .poll(() => drawn(page), { message: `the map shows ${date}, and nothing else` })
        .toEqual({ marks: sizes.map((size) => `${date} ${size}`), images: [date], copies: 0 });
}

const next = (page: Page) => page.getByRole("button", { name: "Date suivante" });

test("by hand: the buttons, a click on the track, the keyboard", async ({ context, page }) => {
    await open(context, page);
    await expect(page.getByRole("button", { name: "Échelle et période" })).toBeHidden();
    await expectDate(page, "2001");
    await next(page).click();
    await expectDate(page, "2002");

    const cursor = page.getByRole("slider", { name: "Date affichée" });
    const box = await cursor.boundingBox();
    if (!box) throw new Error("the cursor has no box");
    await page.mouse.click(box.x + box.width - 4, box.y + box.height / 2);
    await expectDate(page, "2003");
    await expect(next(page)).toHaveAttribute("aria-disabled", "true");

    await cursor.press("Home");
    await expectDate(page, "2001");
    await cursor.press("ArrowRight");
    await expectDate(page, "2002");
    await page.getByRole("button", { name: "Date précédente" }).click();
    await expectDate(page, "2001");
});

test("one button for the speed: ×1 to ×4, then ×1 again", async ({ context, page }) => {
    await open(context, page);
    const speed = page.getByRole("button", { name: /^Vitesse/ });
    await expect(speed).toHaveCount(1);
    for (const shown of ["×1", "×2", "×3", "×4", "×1"]) {
        await expect(speed).toHaveText(shown);
        await speed.click();
    }
});

test("the loop button: playback stops at the end, or starts again", async ({ context, page }) => {
    await open(context, page, { stepSeconds: 0.5, fadeSeconds: 0 });
    const loop = page.getByRole("button", { name: "Lire en boucle" });
    const date = page.locator(".gl-timeline__date");
    await expect(loop).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: "Lire", exact: true }).click();
    await expect(page.getByRole("button", { name: "Lire", exact: true })).toBeVisible();
    await expect(date).toHaveText("2003");
    await loop.click();
    await expect(loop).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Lire", exact: true }).click();
    // Three dates in a loop: the first comes back after the last.
    for (const shown of ["2001", "2003", "2001"]) await expect(date).toHaveText(shown);
});

test("the scale and the period: chosen in their panel, over every control", async ({
    context,
    page,
}) => {
    await open(context, page, { showSettings: true });
    await page.getByRole("button", { name: "Échelle et période" }).click();
    const scale = page.getByRole("combobox", { name: "Échelle", exact: true });
    const count = () =>
        page.evaluate(() => (window as Win<Dated>).GeoLeaf.Timeline?.getState().count);
    await scale.selectOption({ label: "Trimestre" });
    await expect(page.locator(".gl-timeline__date")).toHaveText("T1 2001");
    expect(await count()).toBe(12);
    await page.getByLabel("Début").fill("2002-01-01");
    await expect.poll(count).toBe(8);
    await scale.selectOption({ label: "Année" });
    await expectDate(page, "2002");
    await page.getByLabel("Fin").fill("1999-12-31");
    await expect(page.locator(".gl-timeline__panel").getByRole("alert")).toHaveText(
        "La fin vient avant le début."
    );
    await expectDate(page, "2002");
    await page.getByRole("button", { name: "Rétablir" }).click();
    await expect.poll(count).toBe(3);
    // Nothing of the map stands over the panel: every corner of it answers.
    const covered = await page.locator(".gl-timeline__panel").evaluate((panel) => {
        const { left, right, top, bottom } = panel.getBoundingClientRect();
        return [left + 6, (left + right) / 2, right - 6].flatMap((x) =>
            [top + 6, bottom - 6].filter((y) => !panel.contains(document.elementFromPoint(x, y)))
        );
    });
    expect(covered).toEqual([]);
});

test("playback goes through every date, then stops on the last", async ({ context, page }) => {
    await open(context, page);
    await page.getByRole("button", { name: "Lire", exact: true }).click();
    await expect(page.getByRole("button", { name: "Mettre en pause" })).toBeVisible();
    await expectDate(page, "2003");
    await expect(page.getByRole("button", { name: "Lire", exact: true })).toBeVisible();
    expect(await page.evaluate(() => (window as Seen).__dates)).toEqual(DATES);
});

test("a slow source holds every layer back, and the bar says it", async ({ context, page }) => {
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    await open(context, page, {}, async (route, date) => {
        if (date === "2002") await held;
        await answer(route, date);
    });
    await expectDate(page, "2001");
    await next(page).click();
    await expect(page.locator(".gl-timeline__date")).toHaveAttribute("aria-busy", "true");
    await expect(page.locator(".gl-timeline__date")).toHaveText("2001");
    release();
    await expectDate(page, "2002");
    await expect(page.locator(".gl-timeline__date")).toHaveAttribute("aria-busy", "false");
});

test("a date that does not come is said once, and playback goes on", async ({ context, page }) => {
    const toasts = await recordToasts(page);
    await open(context, page, { loop: false }, (route, date) =>
        date === "2001" ? answer(route, date) : route.abort()
    );
    await page.getByRole("button", { name: "Lire", exact: true }).click();
    await expect(page.locator(".gl-timeline__date")).toHaveText("2003");
    const said = (await toasts()).filter((text) => text.includes(IMAGES_LABEL));
    expect(said).toEqual([`« ${IMAGES_LABEL} » : rien n'est arrivé pour 2002.`]);
});

test("the user's filter holds from one date to the next", async ({ context, page }) => {
    await open(context, page);
    await page.evaluate((id) => {
        const map = (window as Win<Api>).GeoLeaf.Core.getMap() as unknown as Filtered;
        map.setLayerFilter(id, ["==", ["get", "size"], "large"], "user");
    }, POINTS);
    await expectDate(page, "2001", ["large"]);
    await next(page).click();
    await expectDate(page, "2002", ["large"]);
});

test("a change of basemap during playback leaves nothing behind", async ({ context, page }) => {
    const other = basemaps().find((b) => b.id !== defaultBasemap().id && b.url !== undefined);
    if (!other) throw new Error("the profile has one basemap of tiles only");
    await open(context, page, { loop: true });
    await page.getByRole("button", { name: "Lire", exact: true }).click();
    await expect(page.locator(".gl-timeline__date")).toHaveText("2002");
    await page.evaluate((key) => {
        (window as Win<Api>).GeoLeaf.Baselayers.setBaseLayer(key);
    }, other.id);
    // Playback survives it: the dates still go by.
    await expect(page.locator(".gl-timeline__date")).toHaveText("2003");
    await expect(page.locator(".gl-timeline__date")).toHaveText("2001");
    await page.getByRole("button", { name: "Mettre en pause" }).click();
    const date = await page.locator(".gl-timeline__date").textContent();
    await expectDate(page, date ?? "");
});
