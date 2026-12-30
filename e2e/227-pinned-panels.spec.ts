/**
 * 227 — AN OPEN PANE STANDS BESIDE THE MAP, not over it.
 *
 * On a wide window the side panes and the bottom one push the map: its frame ends where they begin,
 * with everything laid out in it — the credit, the scale, the buttons. There is no pin to press any
 * more: opening is enough. What is judged is the boxes a browser draws: jsdom has none.
 *
 * Also held here: the view is centred again in what is left of the map — cropped without moving, a
 * pane changed nothing on screen —, the table stops at the side panes, a first view is framed in
 * the map an opening pane leaves, and on a phone a sheet lies over the map, which keeps its size.
 *
 * Target: deploy-full.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE, rewriteBundle } from "./helpers/reference-profile.js";
import { openPane, pressFunction } from "./helpers/shell.js";

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    // The panes slide: at rest, they are measured where they stand.
    contextOptions: { reducedMotion: "reduce" },
});

const MAP = "#geoleaf-map";
const LEFT = ".gl-shell__pane--left";
const RIGHT = ".gl-shell__pane--right";
const BOTTOM = ".gl-shell__pane--bottom";
/** What is laid out on the map, and moves with its edges. */
const IN_FRAME = [
    ".gl-shell__map-buttons",
    ".maplibregl-ctrl-top-right .maplibregl-ctrl",
    ".gl-shell__status",
];
/** The width of a side pane. */
const SIDE_PX = 340;

const openLegend = (page: Page) => openPane(page, "legend.panel", "legend");
const openTable = async (page: Page) => {
    // Pressed, not `openPane`: beside an open side pane, the page names that one as the open panel.
    await pressFunction(page, "table.panel");
    await expect(page.locator(".gl-table-panel")).toBeVisible({ timeout: 20_000 });
};
/** Closes a pane with the button of its heading. */
const close = (page: Page, pane: string) =>
    page.locator(`${pane} [data-gl-function="shell.close"]`).click();
const width = async (page: Page) => (await page.locator(MAP).boundingBox())?.width;

async function boot(page: Page, across: number, height = 900): Promise<void> {
    await page.setViewportSize({ width: across, height });
    await installSignals(page);
    await serveBasemapTilesLocally(page.context(), REFERENCE_PROFILE);
    await bootPage(page);
}

/** By how many px each of `selectors`, drawn, reaches into `panel`. Those it clears are left out. */
const overlaps = (page: Page, panel: string, selectors: readonly string[]) =>
    page.evaluate(
        ([over, list]) => {
            const p = document.querySelector(over)?.getBoundingClientRect();
            if (!p || p.width === 0) throw new Error(`${over} is not drawn`);
            const found: Record<string, number> = {};
            for (const selector of list) {
                const r = document.querySelector(selector)?.getBoundingClientRect();
                if (!r || r.width === 0) continue;
                const x = Math.min(r.right, p.right) - Math.max(r.left, p.left);
                const y = Math.min(r.bottom, p.bottom) - Math.max(r.top, p.top);
                // Half a pixel is a rounding, not a cover.
                if (x > 0.5 && y > 0.5) found[selector] = Math.round(Math.min(x, y));
            }
            return found;
        },
        [panel, [...selectors]] as [string, string[]]
    );

/** Where the map shows a fixed place: its position in the window, in px. */
const placeOnScreen = (page: Page, lngLat: [number, number]) =>
    page.evaluate((at) => {
        const map = (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap();
        const box = map.getContainer().getBoundingClientRect();
        const p = map.project(at);
        return { x: Math.round(box.left + p.x), y: Math.round(box.top + p.y) };
    }, lngLat);

const centre = (page: Page) =>
    page.evaluate(() => {
        const c = (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap().getCenter();
        return [c.lng, c.lat] as [number, number];
    });

/** The canvas has followed its container: the engine resizes it a frame or more later. */
async function mapSettled(page: Page): Promise<void> {
    await expect
        .poll(() =>
            page.evaluate(() => {
                const map = (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap();
                const box = map.getContainer().getBoundingClientRect();
                const canvas = map.getCanvas().getBoundingClientRect();
                return (
                    Math.abs(box.width - canvas.width) + Math.abs(box.height - canvas.height) < 1.5
                );
            })
        )
        .toBe(true);
}

for (const across of [1440, 1920]) {
    test(`the legend open at ${across} px covers nothing of the map`, async ({ page }) => {
        await boot(page, across);
        expect(await width(page), "the witness: the map had the whole width").toBe(across);
        const at = await centre(page);
        const before = await placeOnScreen(page, at);

        await openLegend(page);
        await mapSettled(page);
        await expect.poll(() => overlaps(page, LEFT, [MAP, ...IN_FRAME])).toEqual({});
        expect(await width(page)).toBe(across - SIDE_PX);

        // Centred again: what was in the middle of the window is in the middle of the map.
        await expect
            .poll(async () =>
                Math.abs((await placeOnScreen(page, at)).x - (before.x + SIDE_PX / 2))
            )
            .toBeLessThanOrEqual(1);

        await close(page, LEFT);
        await mapSettled(page);
        expect(await width(page), "the map has its width back").toBe(across);
        await expect
            .poll(async () => Math.abs((await placeOnScreen(page, at)).x - before.x))
            .toBeLessThanOrEqual(1);
    });
}

test("the table open at 1024 px stands under the map", async ({ page }) => {
    await boot(page, 1024, 800);
    const height = async () => (await page.locator(MAP).boundingBox())?.height ?? 0;
    const whole = await height();
    await openTable(page);
    await mapSettled(page);
    const underneath = [MAP, ...IN_FRAME, ".gl-shell__ribbon"];
    await expect.poll(() => overlaps(page, BOTTOM, underneath)).toEqual({});
    const cropped = await height();
    expect(cropped).toBeLessThan(whole);

    // The map follows the table's height.
    await page.locator(`${BOTTOM} [role="separator"]`).focus();
    await page.keyboard.press("ArrowUp");
    await expect.poll(height).toBe(cropped - 24);
    await mapSettled(page);
    await expect.poll(() => overlaps(page, BOTTOM, underneath)).toEqual({});

    await close(page, BOTTOM);
    await mapSettled(page);
    await expect.poll(height).toBe(whole);
});

for (const first of ["side pane", "table"]) {
    test(`the table stops at the side pane (${first} first)`, async ({ page }) => {
        await boot(page, 1440);
        if (first === "table") await openTable(page);
        await openLegend(page);
        if (first === "side pane") await openTable(page);

        // The table begins where the side pane ends, which keeps its height.
        await expect.poll(() => overlaps(page, BOTTOM, [LEFT, MAP])).toEqual({});
        const table = await page.locator(BOTTOM).boundingBox();
        const side = await page.locator(LEFT).boundingBox();
        const status = await page.locator(".gl-shell__status").boundingBox();
        if (!table || !side || !status) throw new Error("no table, no side pane or no status bar");
        expect(Math.abs(table.x - (side.x + side.width))).toBeLessThanOrEqual(1);
        expect(Math.abs(side.y + side.height - status.y)).toBeLessThanOrEqual(1);

        // Closed, the side pane gives the table its width back.
        await close(page, LEFT);
        await expect.poll(async () => (await page.locator(BOTTOM).boundingBox())?.x).toBe(0);
    });
}

test("a first view is framed in the map the opening pane leaves", async ({ page }) => {
    await page.addInitScript(() => {
        // The room of the frame when the start view is set, just before this event.
        document.addEventListener("geoleaf:app:ready", () => {
            const frame = document.querySelector(".gl-main");
            Object.assign(window, {
                __room: frame && parseFloat(getComputedStyle(frame).marginLeft),
            });
        });
    });
    // The profile asks for its legend at the start.
    const witness = await rewriteBundle(page, (bundle) => {
        (bundle.ui.ui as Record<string, unknown>)["openPanel"] = "legend";
    });
    await boot(page, 1440);
    expect(witness.served, "the profile was not rewritten").toBeGreaterThan(0);
    expect(await page.evaluate(() => (window as unknown as { __room: number }).__room)).toBe(
        SIDE_PX
    );
    await expect(page.locator(LEFT)).toBeVisible();
});

test("a feature card opens beside the open pane, not over it", async ({ page }) => {
    await boot(page, 1920);
    await openLegend(page);
    await page.evaluate(() =>
        (
            window as unknown as {
                GeoLeaf: { FeatureInfo: { openSidePanel(d: unknown): void } };
            }
        ).GeoLeaf.FeatureInfo.openSidePanel({
            layerId: "e2e",
            featureId: "1",
            properties: { name: "Card" },
            geometry: null,
            lngLat: { lng: 0, lat: 0 },
            point: { x: 0, y: 0 },
        })
    );
    await expect(page.locator(`${RIGHT} .gl-poi-sidepanel`)).toBeVisible();
    await expect(page.locator(LEFT)).toBeVisible();
    await mapSettled(page);
    await expect.poll(() => overlaps(page, RIGHT, [LEFT, MAP, ...IN_FRAME])).toEqual({});
    expect(await width(page), "the map keeps what the two panes leave").toBe(1920 - 2 * SIDE_PX);
});

test("the immersive mode takes the whole window, and gives the pane back after", async ({
    page,
}) => {
    await boot(page, 1440);
    await openLegend(page);
    await expect.poll(() => width(page)).toBe(1440 - SIDE_PX);
    await page.evaluate(() => document.body.classList.add("gl-immersive"));
    await expect.poll(() => width(page)).toBe(1440);
    await page.evaluate(() => document.body.classList.remove("gl-immersive"));
    await expect.poll(() => width(page)).toBe(1440 - SIDE_PX);
});

test("on a phone the table is a sheet over the map, which keeps its size", async ({ page }) => {
    await boot(page, 412, 839);
    const before = await page.locator(MAP).boundingBox();
    await openTable(page);
    await expect.poll(() => overlaps(page, BOTTOM, [MAP])).not.toEqual({});
    expect(await page.locator(MAP).boundingBox()).toEqual(before);
    await expect(page.locator(`${BOTTOM} .gl-shell__resizer`)).toBeHidden();
});
