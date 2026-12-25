/**
 * 123 — A THIN LINE IS CLICKED BESIDE ITS STROKE, THROUGH ITS HIT BAND
 *
 * MapLibre calls a layer's listener only where one of its features is DRAWN under the pointer:
 * a line 3 px wide was opened by a click 1 px from its axis, and missed by one 2 px away — on a
 * touch screen, or for a cable traced thin, almost always. A transparent `-hit` sub-layer, under
 * each line, `2 × lineHitTolerance` wide (6 px by default), is bound to the same listener.
 *
 * 🛑 WHAT A REAL ENGINE ESTABLISHES, AND THE UNIT TEST CANNOT: that a TRANSPARENT line is still
 * queried by the engine (`queryRenderedFeatures`), that the delegated listener reports the
 * line's feature through it, and that a point drawn above keeps the click it touches. The map
 * double runs no query of its own.
 *
 * The layers are created through `GeoLeaf.Layers.create()`: the mechanism is the subject, not a
 * profile. What is read is the kernel seam, `geoleaf:feature:click` — the popup is drawn from
 * nothing else — and the canvas cursor.
 *
 * Seen RED on the deployed build that preceded the band: no click from the line at 4 px.
 */

import { test, expect } from "./helpers/test.js";
import type { Page } from "@playwright/test";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { bootMapUntilIdle } from "./helpers/boot.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";

/** One click the kernel seam reported. */
interface SeamClick {
    layerId: string;
    featureId: string | number;
}

/** The members of `GeoLeaf` this spec calls. */
interface HitApi extends CoreMapApi {
    Layers: { create(config: Record<string, unknown>): Promise<unknown> };
}

/** `window` with what the boot of the spec lays on it. */
type HitWin = Win<HitApi> & {
    /** The middle of the canvas, in CSS pixels. */
    __mid: [number, number];
    /** The map position of a canvas offset from its middle. */
    __at: (dx: number, dy: number) => [number, number];
    /** The clicks the seam reported since the last reset. */
    __seam: SeamClick[];
};

test.use({ baseURL: baseURL("full") });

/** A line 3 px wide, with the default tolerance. */
const LINE = "e2e_hit_line";
/** A line 3 px wide, its tolerance at 0: the behaviour before the band. */
const BARE = "e2e_hit_line_bare";
/** A point layer drawn ABOVE the line, one point 3 px from its axis. */
const ABOVE = "e2e_hit_point_above";
const WAIT_MS = 20_000;

/** Pixels from the middle of the canvas: the line runs along y = 0, the bare one along y = 90. */
const LINE_Y = 0;
const BARE_Y = 90;
/** Where clicks are aimed along the lines, away from the point. */
const PROBE_X = -80;
/** The point above, 3 px from the line's axis. */
const POINT_PX: [number, number] = [80, -3];

/** Boots, creates the three layers around the camera the profile boots on, and records the seam. */
async function bootWithLines(page: Page): Promise<void> {
    const args: [string, string, string, number, number, [number, number]] = [
        LINE,
        BARE,
        ABOVE,
        LINE_Y,
        BARE_Y,
        POINT_PX,
    ];
    // The loader gone, as a pointer user finds the page: under its veil a click lands on the
    // overlay, and the map hears nothing — a red that names no defect.
    await bootMapUntilIdle(page);
    await awaitSettledCamera(page);
    await page.evaluate(async ([line, bare, above, lineY, bareY, pointPx]) => {
        const w = window as HitWin;
        const G = w.GeoLeaf;
        const map = G.Core.getMap().getNativeMap();
        const canvas = map.getCanvas();
        const mid: [number, number] = [canvas.clientWidth / 2, canvas.clientHeight / 2];
        const at = (dx: number, dy: number): [number, number] =>
            map.unproject([mid[0] + dx, mid[1] + dy]).toArray();
        w.__mid = mid;
        w.__at = at;
        const fc = (id: string, type: string, coordinates: unknown) => ({
            type: "FeatureCollection",
            features: [
                { type: "Feature", id, properties: { id }, geometry: { type, coordinates } },
            ],
        });
        const lineStyle = { color: "#d33", weight: 3 };
        await G.Layers.create({
            id: line,
            label: "E2E — ligne fine",
            geometry: "line",
            style: lineStyle,
            inlineData: fc("cable", "LineString", [at(-200, lineY), at(200, lineY)]),
        });
        await G.Layers.create({
            id: bare,
            label: "E2E — ligne fine sans bande",
            geometry: "line",
            style: lineStyle,
            interaction: { lineHitTolerance: 0 },
            inlineData: fc("bare-cable", "LineString", [at(-200, bareY), at(200, bareY)]),
        });
        await G.Layers.create({
            id: above,
            label: "E2E — point au-dessus",
            geometry: "point",
            zIndex: 50,
            inlineData: fc("point-above", "Point", at(pointPx[0], pointPx[1])),
        });
        w.__seam = [];
        document.addEventListener("geoleaf:feature:click", (e) => {
            const d = (e as CustomEvent<SeamClick>).detail;
            w.__seam.push({ layerId: d.layerId, featureId: d.featureId });
        });
    }, args);
    // Drawn, not merely stored: a gesture reaches what the engine has rendered.
    await expect
        .poll(
            () =>
                page.evaluate(
                    (ids) => {
                        const map = (window as HitWin).GeoLeaf.Core.getMap().getNativeMap();
                        return ids.map(
                            (id) =>
                                map.queryRenderedFeatures({
                                    layers: [
                                        id.endsWith("above") ? `gl-${id}-circle` : `gl-${id}-line`,
                                    ],
                                }).length > 0
                        );
                    },
                    [LINE, BARE, ABOVE]
                ),
            { timeout: WAIT_MS, message: "les deux lignes et le point sont dessinés" }
        )
        .toEqual([true, true, true]);
    await awaitSettledCamera(page);
}

/** The page position of a canvas offset from its middle. */
function pageAt(page: Page, dx: number, dy: number): Promise<{ x: number; y: number }> {
    return page.evaluate(
        ({ x, y }) => {
            const w = window as HitWin;
            const box = w.GeoLeaf.Core.getMap().getNativeMap().getCanvas().getBoundingClientRect();
            return { x: box.left + w.__mid[0] + x, y: box.top + w.__mid[1] + y };
        },
        { x: dx, y: dy }
    );
}

/** Clicks at a canvas offset, then reads the seam once the map has had time to answer. */
async function clickAt(page: Page, dx: number, dy: number): Promise<SeamClick[]> {
    await page.evaluate(() => {
        (window as HitWin).__seam = [];
    });
    const at = await pageAt(page, dx, dy);
    await page.mouse.click(at.x, at.y);
    // A click the map does NOT answer emits nothing: give it the time an answer would take.
    await page.waitForTimeout(400);
    return page.evaluate(() => (window as HitWin).__seam);
}

test.beforeEach(async ({ context }) => {
    // The basemap is not this spec's subject: its third-party latency must not decide it.
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

test("[geojson] une ligne de 3 px a sa bande de saisie, sous son trait", async ({ page }) => {
    await bootWithLines(page);
    const order = await page.evaluate(
        ({ line, bare }) => {
            const map = (window as HitWin).GeoLeaf.Core.getMap().getNativeMap();
            const own = (id: string) =>
                map.getLayersOrder().filter((l) => l.startsWith(`gl-${id}-`));
            return { line: own(line), bare: own(bare) };
        },
        { line: LINE, bare: BARE }
    );
    expect(order.line).toEqual([`gl-${LINE}-hit`, `gl-${LINE}-line`]);
    expect(order.bare, "à 0, aucune bande").toEqual([`gl-${BARE}-line`]);
});

test("[geojson] un clic à 4 px de l'axe ouvre la ligne, une seule fois ; à 10 px, rien", async ({
    page,
}) => {
    await bootWithLines(page);
    expect(await clickAt(page, PROBE_X, LINE_Y + 4)).toEqual([
        { layerId: LINE, featureId: "cable" },
    ]);
    expect(await clickAt(page, PROBE_X, LINE_Y - 4)).toEqual([
        { layerId: LINE, featureId: "cable" },
    ]);
    expect(await clickAt(page, PROBE_X, LINE_Y + 10)).toEqual([]);
});

test("[geojson] le point d'une couche au-dessus garde le clic qui le touche", async ({ page }) => {
    await bootWithLines(page);
    // The point sits 3 px from the line's axis, inside the band: it is drawn above, it answers.
    expect(await clickAt(page, POINT_PX[0], POINT_PX[1])).toEqual([
        { layerId: ABOVE, featureId: "point-above" },
    ]);
});

test("[geojson] le curseur change au survol de la bande", async ({ page }) => {
    await bootWithLines(page);
    const away = await pageAt(page, PROBE_X, LINE_Y + 30);
    const near = await pageAt(page, PROBE_X, LINE_Y + 4);
    await page.mouse.move(away.x, away.y);
    await page.mouse.move(near.x, near.y);
    await expect
        .poll(
            () =>
                page.evaluate(
                    () =>
                        (window as HitWin).GeoLeaf.Core.getMap().getNativeMap().getCanvas().style
                            .cursor
                ),
            { timeout: WAIT_MS }
        )
        .toBe("pointer");
});

test("[geojson] tolérance à 0 : le comportement d'avant, le trait seul se clique", async ({
    page,
}) => {
    await bootWithLines(page);
    expect(await clickAt(page, PROBE_X, BARE_Y + 4)).toEqual([]);
    expect(await clickAt(page, PROBE_X, BARE_Y)).toEqual([
        { layerId: BARE, featureId: "bare-cable" },
    ]);
});
