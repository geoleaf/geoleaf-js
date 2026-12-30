// The isochrone plugin in the delivered application, in the real engine: its zones are stacked
// on the map in the order its list shows, and they keep that order through everything the
// list lets a user do — move, restyle, delete — and through a basemap switch.
//
// 🛑 WHAT ONLY THIS SPEC SEES. The plugin's own tests run against a fake adapter, and the core's
// rank primitive against a local ordered stack that moves the way the engine does. Neither is
// the engine. Here the order is read from MapLibre's own layer list, after the bundle the
// application ships has drawn it.
//
// ⚠️ THE ENGINE IS SIMULATED, ITS ANSWER IS NOT. The routed body is the nominal response captured
// from the public server by `scripts/capture-isochrone-fixtures.cjs`, read from the package
// through `scripts/lib/packages.cjs` — a path written here would stop matching the day the
// package moves, and the spec would fail on a missing file instead of on the plugin.
//
// ⚠️ NO CLICK ON THE MAP. The origin is « my position », a GPS fix the browser context emulates —
// the core's GPS is switched on by the tool's own option: the simulated click reaches the
// adapter's subscription under Chromium only, and everything below must hold under WebKit too.
// A real pointer stays a manual test.
//
// ⚠️ "WITHOUT RECREATING" IS MEASURED, NOT ASSUMED. A move that the rank primitive refuses falls
// back to removing and re-adding the zone — same final order, new source. The order alone cannot
// tell the two apart; the identity of the engine's source objects can.

import fs from "node:fs";
import path from "node:path";
import packages from "../scripts/lib/packages.cjs";
import type { Locator, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { pressFunction, startTool } from "./helpers/shell.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE, rewriteBundle } from "./helpers/reference-profile.js";

// deploy-core: the plugin ships in every variant, and its function is drawn by the application.
test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** What this spec calls on the page. */
interface Api extends CoreMapApi {
    Baselayers: {
        getActiveKey(): string | null;
        registerBaseLayer(key: string, definition: Record<string, string>): unknown;
        setBaseLayer(key: string): unknown;
    };
    Geolocation: { getState(): { active: boolean } };
}

/** The page, with the engine sources this spec keeps to compare their identity. */
type Live = Win<Api> & { __e2eIsochroneSources?: Record<string, unknown> };

/** The envelope the capture script writes, reduced to what this spec reads. */
interface Capture {
    request: { locations: { lat: number; lon: number }[]; contours: { time: number }[] };
    status: number;
    body: { features: unknown[] };
}

/** The zones as the engine stacks them. */
interface Stack {
    zones: string[];
    interleaved: boolean;
    below: string[];
}

/** The package's directory: the registry of packages types its entries as bare objects. */
const ISOCHRONE_PACKAGE = packages.requireByDirName("isochrone") as { absDir: string };

/** `{ request, status, body }` — the envelope the capture script writes. */
const NOMINAL: Capture = JSON.parse(
    fs.readFileSync(
        path.join(ISOCHRONE_PACKAGE.absDir, "fixtures", "valhalla-isochrone-nominal.json"),
        "utf8"
    )
);
const ZONES = NOMINAL.body.features.length;
/** The GPS fix the browser gives: the origin of the captured request, so the zones lie around it. */
const [FIX] = NOMINAL.request.locations;
if (!FIX) throw new Error("la capture ne porte aucune position de départ");
const { lat: GPS_LAT, lon: GPS_LON } = FIX;
const SOURCE_PREFIX = "gl-src-__gl_isochrone_";
const FUNCTION = "isochrone.tool";
const ROW = "li.gl-isochrone__row";
const ORIGIN = ".gl-isochrone-origin";
const VECTOR_KEY = "e2e-isochrone-vector";
const STYLE_PATH = "/__e2e__/isochrone-vector-style.json";
const STYLE_NAME = "e2e-isochrone-fixture";
const WAIT_MS = 30_000;

/** The fixture basemap: a background and one empty fill, all same-origin. */
const FIXTURE_STYLE = {
    version: 8,
    name: STYLE_NAME,
    sources: {
        "e2e-base": { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
        { id: "e2e-background", type: "background", paint: { "background-color": "#e8eef2" } },
        { id: "e2e-base-fill", type: "fill", source: "e2e-base" },
    ],
};

/**
 * The zones as the engine stacks them, TOP FIRST, with what lies under the lowest one.
 *
 * Each zone is drawn as several sub-layers reading one source; a zone's place is that of its
 * sub-layers, and two zones whose sub-layers interleave are reported, not averaged.
 */
function mapStack(page: Page): Promise<Stack> {
    return page.evaluate((prefix): Stack => {
        const native = (window as Live).GeoLeaf.Core.getMap().getNativeMap();
        const order = native.getLayersOrder();
        const spans = new Map<string, { min: number; max: number }>();
        const sourceOf = (layerId: string): string | undefined => native.getLayer(layerId)?.source;
        order.forEach((layerId, i) => {
            const source = sourceOf(layerId);
            if (typeof source !== "string" || !source.startsWith(prefix)) return;
            const zone = source.slice("gl-src-".length);
            const span = spans.get(zone);
            if (span) span.max = i;
            else spans.set(zone, { min: i, max: i });
        });
        const zones = [...spans.entries()].sort((a, b) => b[1].min - a[1].min);
        const interleaved = zones.some(([, s], k) => {
            const above = zones[k - 1];
            return above !== undefined && s.max > above[1].min;
        });
        const lowest = zones.length ? Math.min(...zones.map(([, s]) => s.min)) : -1;
        return {
            zones: zones.map(([id]) => id),
            interleaved,
            // The SOURCES under the lowest zone: the basemap's must be among them.
            below: [...new Set(order.slice(0, Math.max(lowest, 0)).map(sourceOf))].filter(
                (source): source is string => !!source
            ),
        };
    }, SOURCE_PREFIX);
}

/** The ids of the list's rows, top first. */
function rowIds(page: Page): Promise<(string | undefined)[]> {
    return page
        .locator(ROW)
        .evaluateAll((rows) => rows.map((r) => (r as HTMLElement).dataset["id"]));
}

/** Fill colour and opacity of one zone, as the engine paints it. */
function fillOf(page: Page, zone: string): Promise<{ color: unknown; opacity: unknown } | null> {
    return page.evaluate((id) => {
        const native = (window as Live).GeoLeaf.Core.getMap().getNativeMap();
        const layer = `gl-${id}-fill`;
        if (!native.getLayer(layer)) return null;
        return {
            color: native.getPaintProperty(layer, "fill-color"),
            opacity: native.getPaintProperty(layer, "fill-opacity"),
        };
    }, zone);
}

/** Sets an `<input>` the way a user's gesture does: value, then the `input` event. */
async function setInput(input: Locator, value: string): Promise<void> {
    await input.evaluate((el, v) => {
        const field = el as HTMLInputElement;
        field.value = v;
        field.dispatchEvent(new Event("input", { bubbles: true }));
    }, value);
}

test("les zones isochrones s'empilent sur la carte dans l'ordre de la liste, et le gardent", async ({
    page,
    context,
}) => {
    test.setTimeout(120_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(String(err)));
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: GPS_LAT, longitude: GPS_LON });

    let engineCalls = 0;
    let askedFrom: { lat: number; lon: number } | null = null;
    await page.route(
        (url) => url.pathname === "/isochrone",
        (route) => {
            engineCalls += 1;
            const question = JSON.parse(
                new URL(route.request().url()).searchParams.get("json") ?? "{}"
            ) as { locations?: { lat: number; lon: number }[] };
            askedFrom = question.locations?.[0] ?? null;
            return route.fulfill({
                status: NOMINAL.status,
                contentType: "application/json",
                body: JSON.stringify(NOMINAL.body),
            });
        }
    );
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    // The captured answer holds the zones of ITS question: the profile asks for those durations,
    // or the plugin would refuse an answer that is not the one to what it asked.
    const rewritten = await rewriteBundle(page, (bundle) => {
        const settings = bundle.modules["isochrone"];
        if (settings) settings["durations"] = NOMINAL.request.contours.map((c) => c.time);
    });
    await context.route(`**${STYLE_PATH}*`, (route) => route.fulfill({ json: FIXTURE_STYLE }));
    await armAppReadyWitness(page);
    await page.goto("/");
    await waitAppReadyWitness(page);
    expect(rewritten.served, "le bundle servi n'a pas été réécrit").toBeGreaterThan(0);
    await page
        .locator("#gl-loader")
        .waitFor({ state: "hidden", timeout: 10_000 })
        .catch(() => {});
    const rasterKey = await page.evaluate(() => (window as Live).GeoLeaf.Baselayers.getActiveKey());
    if (!rasterKey) throw new Error("aucun fond actif au départ");

    // 1. The function the application declares loads the plugin and starts its tool.
    const options = await startTool(page, FUNCTION);
    const myPosition = options.getByRole("button", { name: /^(Ma position|My position)$/ });
    await expect(myPosition).toBeVisible({ timeout: WAIT_MS });

    // 2. One computation from « my position »: the core's GPS switched on, one request from the
    // fix, one row per captured contour, among the options of the tool.
    await myPosition.click();
    await expect(options.locator(ROW)).toHaveCount(ZONES, { timeout: WAIT_MS });
    expect(engineCalls, "une seule question au moteur").toBe(1);
    expect(askedFrom, "la question n'est pas partie de la position GPS").toMatchObject({
        lat: GPS_LAT,
        lon: GPS_LON,
    });
    expect(
        await page.evaluate(() => (window as Live).GeoLeaf.Geolocation.getState().active),
        "le GPS du cœur n'a pas été allumé"
    ).toBe(true);

    // 2b. The ORIGIN IS SHOWN — one marker, with a size, where the computation started (the GPS
    // fix). ⚠️ Presence is not visibility: a marker element of 0 × 0 sits in the DOM and shows
    // nothing, which is exactly how the origin went unseen.
    await expect(page.locator(ORIGIN)).toHaveCount(1);
    const marker = await page.locator(ORIGIN).boundingBox();
    expect(marker, "le marqueur d'origine n'a pas de boîte").not.toBeNull();
    if (!marker) return;
    expect(
        Math.min(marker.width, marker.height),
        "le marqueur d'origine est trop petit pour être vu"
    ).toBeGreaterThanOrEqual(10);
    // Measured against the engine's projection of the fix, polled: the core's GPS may still be
    // moving the camera, and the panel taking its room from the map.
    await expect
        .poll(
            async () => {
                const box = await page.locator(ORIGIN).boundingBox();
                const canvas = await page
                    .locator("#geoleaf-map canvas.maplibregl-canvas")
                    .first()
                    .boundingBox();
                const at = await page.evaluate(
                    ([lng, lat]) => {
                        const at = (window as Live).GeoLeaf.Core.getMap()
                            .getNativeMap()
                            .project([lng, lat]);
                        return { x: at.x, y: at.y };
                    },
                    [GPS_LON, GPS_LAT] as [number, number]
                );
                if (!box || !canvas) return Infinity;
                return Math.hypot(
                    box.x + box.width / 2 - (canvas.x + at.x),
                    box.y + box.height / 2 - (canvas.y + at.y)
                );
            },
            { timeout: 10_000, message: "le marqueur n'est pas sur le point de calcul" }
        )
        .toBeLessThan(3);
    await expect(page.locator(ORIGIN)).toHaveAttribute("role", "img");
    await expect(page.locator(ORIGIN)).not.toHaveAttribute("aria-label", /^isochrone\./);

    // 2c. THE CREDIT IS READ — the data's licence requires it on screen, not in the document: it
    // was once written under the canvas, then under the map's buttons.
    const credit = page.locator(".gl-isochrone-attribution");
    await expect(credit).toContainText("OpenStreetMap");
    const isCovered = await credit.evaluate((el) => {
        const { left, right, top, bottom } = el.getBoundingClientRect();
        // It lets the pointer through to the map: hit-tested as a thing the pointer meets.
        (el as HTMLElement).style.pointerEvents = "auto";
        const y = (top + bottom) / 2;
        const seen = [left + 3, (left + right) / 2, right - 3].map((x) =>
            document.elementFromPoint(x, y)
        );
        (el as HTMLElement).style.pointerEvents = "";
        return seen.some((hit) => hit !== el);
    });
    expect(isCovered, "le crédit de la donnée est couvert").toBe(false);

    // 3. ORDER — the engine's stack, top first, is the list, top first; above the basemap.
    const rows = await rowIds(page);
    const drawn = await mapStack(page);
    expect(drawn.zones, "ordre des zones sur la carte ≠ ordre des lignes").toEqual(rows);
    expect(drawn.interleaved, "les sous-couches de deux zones s'entrelacent").toBe(false);
    expect(drawn.below, "le fond n'est pas sous les zones").toContain("__geoleaf_basemap__");

    // 4. MOVE — the bottom row goes up one place; the map follows, the focus follows the row,
    // and no source is recreated.
    await page.evaluate((prefix) => {
        const live = window as Live;
        const native = live.GeoLeaf.Core.getMap().getNativeMap();
        const kept: Record<string, unknown> = {};
        for (const id of Object.keys(native.getStyle().sources)) {
            if (id.startsWith(prefix)) kept[id] = native.getSource(id);
        }
        live.__e2eIsochroneSources = kept;
    }, SOURCE_PREFIX);
    const moved = rows[rows.length - 1];
    const neighbour = rows[rows.length - 2];
    if (!moved || !neighbour) throw new Error("la liste n'a pas deux lignes à échanger");
    await page.locator(`${ROW}[data-id="${moved}"] .gl-isochrone__up`).click();
    const expected = [...rows];
    expected.splice(rows.length - 2, 2, moved, neighbour);
    await expect.poll(() => rowIds(page), { timeout: 10_000 }).toEqual(expected);
    await expect
        .poll(async () => (await mapStack(page)).zones, {
            timeout: 10_000,
            message: "la carte n'a pas suivi le déplacement de la ligne",
        })
        .toEqual(expected);
    const focusedRow = await page.evaluate(
        () => document.activeElement?.closest("li")?.dataset["id"]
    );
    expect(focusedRow, "le focus n'a pas suivi la ligne déplacée").toBe(moved);
    const recreated = await page.evaluate(() => {
        const live = window as Live;
        const native = live.GeoLeaf.Core.getMap().getNativeMap();
        const kept = live.__e2eIsochroneSources ?? {};
        return Object.keys(kept).filter((id) => native.getSource(id) !== kept[id]);
    });
    expect(recreated, "sources recréées par un déplacement").toEqual([]);

    // 5. PAINT — colour and opacity reach the engine's paint (applied on the next frame).
    const restyled = moved;
    const row0 = page.locator(`${ROW}[data-id="${restyled}"]`);
    await setInput(row0.locator("input.gl-isochrone__swatch"), "#123456");
    await setInput(row0.locator("input.gl-isochrone__opacity"), "0.6");
    await expect
        .poll(() => fillOf(page, restyled), { timeout: 10_000 })
        .toEqual({ color: "#123456", opacity: 0.6 });

    // 6. DELETE — the row, its sub-layers and its source go; the others keep their order.
    // ⚠️ The TOP zone goes, not one of the moved pair: the pair is the only order the move
    // created, and the basemap switch below must still have it to lose.
    const removed = expected[0];
    if (!removed) throw new Error("aucune zone à supprimer");
    await page.locator(`${ROW}[data-id="${removed}"] .gl-isochrone__remove`).click();
    const remaining = expected.filter((id) => id !== removed);
    await expect.poll(() => rowIds(page), { timeout: 10_000 }).toEqual(remaining);
    await expect
        .poll(async () => (await mapStack(page)).zones, { timeout: 10_000 })
        .toEqual(remaining);
    const leftovers = await page.evaluate((zone) => {
        const native = (window as Live).GeoLeaf.Core.getMap().getNativeMap();
        const layers = native.getLayersOrder().filter((id) => id.startsWith(`gl-${zone}-`));
        return { layers, source: !!native.getSource(`gl-src-${zone}`) };
    }, removed);
    expect(leftovers, "une zone supprimée a laissé de quoi la dessiner").toEqual({
        layers: [],
        source: false,
    });

    // 7. BASEMAP — raster → vector downloads a style, vector → raster applies one inline: two
    // paths through the engine. Same zones, same order, same paint, and no new computation.
    const paintBefore = await fillOf(page, restyled);
    await page.evaluate(
        ({ key, url }) => {
            const bl = (window as Live).GeoLeaf.Baselayers;
            bl.registerBaseLayer(key, {
                type: "maplibre",
                label: "E2E vector",
                style: location.origin + url,
            });
            bl.setBaseLayer(key);
        },
        { key: VECTOR_KEY, url: STYLE_PATH }
    );
    await page.waitForFunction(
        (name) => {
            const native = (window as Live).GeoLeaf.Core.getMap().getNativeMap();
            return native.getStyle().name === name && native.isStyleLoaded() === true;
        },
        STYLE_NAME,
        { timeout: WAIT_MS }
    );
    const onVector = await mapStack(page);
    expect.soft(onVector.zones, "ordre perdu par raster → vecteur").toEqual(remaining);
    expect.soft(onVector.interleaved, "zones entrelacées après raster → vecteur").toBe(false);
    expect.soft(onVector.below, "le fond vectoriel n'est pas sous les zones").toContain("e2e-base");
    expect
        .soft(await fillOf(page, restyled), "peinture perdue par raster → vecteur")
        .toEqual(paintBefore);

    await page.evaluate((key) => (window as Live).GeoLeaf.Baselayers.setBaseLayer(key), rasterKey);
    await page.waitForFunction(
        () => {
            const native = (window as Live).GeoLeaf.Core.getMap().getNativeMap();
            return !!native.getSource("__geoleaf_basemap__") && native.isStyleLoaded() === true;
        },
        null,
        { timeout: WAIT_MS }
    );
    const onRaster = await mapStack(page);
    expect.soft(onRaster.zones, "ordre perdu par vecteur → raster").toEqual(remaining);
    expect.soft(onRaster.interleaved, "zones entrelacées après vecteur → raster").toBe(false);
    expect
        .soft(onRaster.below, "le fond raster n'est pas sous les zones")
        .toContain("__geoleaf_basemap__");
    expect
        .soft(await fillOf(page, restyled), "peinture perdue par vecteur → raster")
        .toEqual(paintBefore);
    await expect(page.locator(ROW), "la liste a changé avec le fond").toHaveCount(remaining.length);
    await expect(page.locator(ORIGIN), "le marqueur d'origine a disparu avec le fond").toHaveCount(
        1
    );
    expect(engineCalls, "un changement de fond a relancé un calcul").toBe(1);

    expect(pageErrors, `exceptions non rattrapées : ${pageErrors.join(" | ")}`).toEqual([]);
});

// A module may declare a second button for wide windows; the isochrone's function belongs to the
// menu at every width, so it declares none, here AND in its `entry.ts`.
test("au-delà de 1440 px, une seule commande, dans le ruban", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await armAppReadyWitness(page);
    await page.goto("/");
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 10_000 });
    await pressFunction(page, FUNCTION);
    const button = page.locator(`[data-gl-function="${FUNCTION}"]:visible`);
    await expect(button, "une seule commande isochrone visible").toHaveCount(1);
    await expect(page.locator(".gl-shell__ribbon").filter({ has: button })).toHaveCount(1);
});
