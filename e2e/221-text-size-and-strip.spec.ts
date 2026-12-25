/**
 * 221 — WHAT IS PINNED AT THE TOP OF THE MAP MAKES ROOM FOR WHAT GROWS THERE
 *
 * Two things grow at the top of the map after it was laid out: the text, when its reader enlarges
 * it, and the synchronisation strip, when a first entry waits to be sent. Measured in a real page:
 * with the text at 200 %, the two theme bars and the address search stay apart, and inside the
 * window; a floating tool opened before the strip — the editor's menu, the measure's, the
 * isochrone window — is not covered by it; and in a low window the editor's menu starts under the
 * address search.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import type { Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE, layerWith, positionInExtent } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await armAppReadyWitness(page);
});

const PRIMARY = "#gl-theme-primary-container";
const SECONDARY = "#gl-theme-secondary-container";
/** The address search, always shown from 769 px. */
const SEARCH = ".gl-geocoding-ctrl";

/** How far two elements overlap, in pixels: the smaller of the two extents, 0 when apart. */
function overlap(page: Page, first: string, second: string): Promise<number> {
    return page.evaluate(
        ([a = "", b = ""]) => {
            const one = document.querySelector(a)?.getBoundingClientRect();
            const two = document.querySelector(b)?.getBoundingClientRect();
            if (!one?.height || !two?.height) throw new Error("un des deux n'est pas à l'écran");
            const wide = Math.min(one.right, two.right) - Math.max(one.left, two.left);
            const high = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top);
            return Math.max(0, Math.min(wide, high));
        },
        [first, second]
    );
}

/** How far an element runs out of the window sideways, in pixels. */
function outOfWindow(page: Page, selector: string): Promise<number> {
    return page.locator(selector).evaluate((el) => {
        const { left, right } = el.getBoundingClientRect();
        // The children too: a container bounded by its rule lets them run past it.
        const ends = [...el.children].map((child) => child.getBoundingClientRect().right);
        return Math.max(0, -left, Math.max(right, ...ends) - window.innerWidth);
    });
}

for (const width of [320, 390, 800, 1000, 1200, 1400, 1440, 1920]) {
    test(`les barres du haut ne se recouvrent pas et tiennent, texte à 200 %, à ${width} px`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/");
        await waitAppReadyWitness(page);
        // On a phone the secondary bar waits for the toolbar's button.
        await page.evaluate((selector) => {
            document.querySelector(selector)?.classList.add("gl-mobile-secondary-visible");
        }, SECONDARY);
        await expect(page.locator(SECONDARY)).toBeVisible();
        for (const size of ["100%", "200%"]) {
            await page.evaluate((value) => {
                document.documentElement.style.fontSize = value;
            }, size);
            await expect
                .poll(() => overlap(page, PRIMARY, SECONDARY), { message: `texte à ${size}` })
                .toBe(0);
            expect(await outOfWindow(page, SECONDARY), `débord à ${size}`).toBe(0);
            if (width <= 768) continue;
            for (const bar of [PRIMARY, SECONDARY]) {
                expect(await overlap(page, SEARCH, bar), `recherche et ${bar} à ${size}`).toBe(0);
            }
        }
    });
}

/** What this spec calls on the page. */
interface Api {
    Storage: { applyEdit(edit: unknown): Promise<{ entryId?: string; refused?: string }> };
}

/** Puts one entry in the queue: the synchronisation strip appears. */
async function queueAnEntry(page: Page): Promise<void> {
    const layer = layerWith(
        { geometry: "point", editable: true },
        "une couche de points modifiable"
    );
    await page.evaluate(
        async ({ layerId, at }) => {
            const { Storage } = (window as Win<Api>).GeoLeaf;
            const done = await Storage.applyEdit({
                layerId,
                kind: "create",
                feature: {
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [at.lng, at.lat] },
                    properties: {},
                },
            });
            if (!done.entryId) throw new Error(`applyEdit refusé : ${done.refused}`);
        },
        { layerId: layer.id, at: positionInExtent(0.5, 0.5) }
    );
    await expect(page.locator(".gl-sync-banner")).toBeVisible();
}

// Each height is short enough for the tool to start at the top of the map, over the search.
for (const { action, root, height } of [
    { action: "editor", root: ".gl-editor-root", height: 480 },
    { action: "measure", root: ".gl-measure-root", height: 380 },
    { action: "isochrone", root: ".gl-isochrone", height: 380 },
]) {
    test(`l'outil flottant ${action}, ouvert avant le bandeau de synchronisation, n'est pas couvert par lui`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1280, height });
        await page.goto("/");
        await waitAppReadyWitness(page);
        await page.locator(`[data-gl-toolbar-action="${action}"]:visible`).first().click();
        await expect(page.locator(`${root} button:visible`).first()).toBeVisible();
        const before = await page.locator(root).boundingBox();
        await queueAnEntry(page);
        const strip = await page.locator(".gl-sync-banner").boundingBox();
        // Witness: where it opened, the strip would be over it.
        expect(before?.y ?? NaN).toBeLessThan((strip?.y ?? NaN) + (strip?.height ?? NaN));
        await expect.poll(() => overlap(page, ".gl-sync-banner", root)).toBe(0);
        // Pushed down, the tool still ends inside the window: its last controls stay in reach.
        const bottom = await page.locator(root).evaluate((el) => el.getBoundingClientRect().bottom);
        expect(bottom).toBeLessThanOrEqual(height);
    });
}

// The menu is as tall as such a window: it started at the top of the map, its handle and its
// queue badge under the address search.
for (const width of [1000, 1440]) {
    test(`dans une fenêtre basse de ${width} px, le menu de l'éditeur commence sous la recherche`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 560 });
        await page.goto("/");
        await waitAppReadyWitness(page);
        await page.locator('[data-gl-toolbar-action="editor"]:visible').click();
        await expect(page.locator(".gl-editor-menu")).toBeVisible();
        for (const size of ["100%", "200%"]) {
            await page.evaluate((value) => {
                document.documentElement.style.fontSize = value;
            }, size);
            await expect
                .poll(() => overlap(page, SEARCH, ".gl-editor-root"), { message: size })
                .toBe(0);
        }
        await queueAnEntry(page);
        await expect(page.locator(".gl-editor-queue-badge")).toBeVisible();
        await expect.poll(() => overlap(page, SEARCH, ".gl-editor-root")).toBe(0);
        // Nor under the theme bar, whose row is the next one below 1440 px, at either text size.
        for (const size of ["200%", "100%"]) {
            await page.evaluate((value) => {
                document.documentElement.style.fontSize = value;
            }, size);
            for (const control of [".gl-editor-queue-badge", ".gl-editor-menu__handle"]) {
                const seen = page.locator(control).evaluate((el) => {
                    const { x, y, width, height } = el.getBoundingClientRect();
                    const top = document.elementFromPoint(x + width / 2, y + height / 2);
                    return el.contains(top);
                });
                expect(await seen, `${control} à ${size}`).toBe(true);
            }
        }
    });
}
