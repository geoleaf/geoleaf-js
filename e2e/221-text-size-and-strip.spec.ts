/**
 * 221 — THE BARS AROUND THE MAP MAKE ROOM FOR WHAT GROWS
 *
 * Two things grow after the page was laid out: the text, when its reader enlarges it, and the
 * synchronisation strip, when a first entry waits to be sent. Measured in a real page: with the
 * text at 200 %, the title, the tabs, the buttons, the address search and the functions stay
 * apart, and inside the window; the options of a tool opened before the strip — the editor's, the
 * measure's, the isochrone's — are not covered by it; and in a low window the editor's options
 * stay clear of the address search, each in reach.
 */
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import type { Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    layerWith,
    positionInExtent,
    rewriteBundle,
} from "./helpers/reference-profile.js";
import { startTool, toolOptions } from "./helpers/shell.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await armAppReadyWitness(page);
});

/** The parts of the interface that share a row, or stand one above the other. */
const PARTS = {
    title: ".gl-shell__title",
    tabs: ".gl-shell__nav",
    actions: ".gl-shell__actions",
    search: ".gl-geocoding-field",
    functions: '.gl-shell__ribbon [role="toolbar"] > button',
    /** The pane of the options: they scroll in it, past its edges. */
    options: ".gl-shell__pane--left",
};
/** The address search. */
const SEARCH = PARTS.search;

/** The parts that lie over another, or run out of the window, in words. */
function faults(page: Page): Promise<string[]> {
    return page.evaluate((parts) => {
        const boxes = Object.entries(parts).flatMap(([name, selector]) =>
            [...document.querySelectorAll(selector)]
                .map((el) => ({ name, r: el.getBoundingClientRect() }))
                .filter(({ r }) => r.width > 0 && r.height > 0)
        );
        const out: string[] = [];
        for (const [i, { name, r }] of boxes.entries()) {
            const isOut = r.left < -0.5 || r.right > window.innerWidth + 0.5;
            if (isOut) out.push(`${name} hors de la fenêtre`);
            for (const other of boxes.slice(i + 1)) {
                const wide = Math.min(r.right, other.r.right) - Math.max(r.left, other.r.left);
                const high = Math.min(r.bottom, other.r.bottom) - Math.max(r.top, other.r.top);
                if (Math.min(wide, high) > 0.5) out.push(`${name} et ${other.name}`);
            }
        }
        return out;
    }, PARTS);
}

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

for (const width of [320, 390, 800, 1000, 1200, 1400, 1440, 1920]) {
    test(`les barres ne se recouvrent pas et tiennent, texte à 200 %, à ${width} px`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/");
        await waitAppReadyWitness(page);
        await expect(page.locator(PARTS.title)).toBeVisible();
        await expect(page.locator(SEARCH)).toBeVisible();
        for (const size of ["100%", "200%"]) {
            await page.evaluate((value) => {
                document.documentElement.style.fontSize = value;
            }, size);
            await expect.poll(() => faults(page), { message: `texte à ${size}` }).toEqual([]);
        }
    });
}

/** What this spec calls on the page. */
interface Api {
    Storage: { applyEdit(edit: unknown): Promise<{ entryId?: string; refused?: string }> };
}

/** The layer an entry is written on. */
const editableLayer = () =>
    layerWith({ geometry: "point", editable: true }, "une couche de points modifiable");

/**
 * Gives that layer a server, out of reach: its entry waits to be sent. Without a server it is kept
 * on the device, waits for nothing, and the editor has no option to say so.
 */
async function giveServerOutOfReach(context: BrowserContext): Promise<void> {
    const endpoint = "http://127.0.0.1:9/collections/strip/items";
    await context.route(`${endpoint}**`, (route) => route.abort());
    await rewriteBundle(context, (bundle) => {
        bundleLayer(bundle, editableLayer()).write = {
            enabled: true,
            endpoint,
            dialect: "collection",
            geometryProperty: "geom",
            properties: [],
        };
    });
}

/** Puts one entry in the queue: the synchronisation strip appears. */
async function queueAnEntry(page: Page): Promise<void> {
    const layer = editableLayer();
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

/** The options of the running tool that the pointer cannot reach once scrolled to, by name. */
const outOfReach = (page: Page): Promise<string[]> =>
    toolOptions(page).evaluate((zone) =>
        [...zone.querySelectorAll("button")]
            .filter((button) => {
                // Not drawn now: a gesture that has nothing to act on yet.
                if (button.getClientRects().length === 0) return false;
                button.scrollIntoView({ behavior: "instant", block: "nearest" });
                const { x, y, width, height } = button.getBoundingClientRect();
                const top = document.elementFromPoint(x + width / 2, y + height / 2);
                return !button.contains(top);
            })
            .map((button) => button.title)
    );

for (const { tool, height } of [
    { tool: "editor.draw", height: 480 },
    { tool: "measure.tool", height: 380 },
    { tool: "isochrone.tool", height: 380 },
]) {
    test(`les options de l'outil ${tool}, ouvertes avant le bandeau de synchronisation, ne sont pas couvertes par lui`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1280, height });
        await page.goto("/");
        await waitAppReadyWitness(page);
        const options = await startTool(page, tool);
        await expect(options.locator("button").first()).toBeVisible();
        await queueAnEntry(page);
        await expect.poll(() => overlap(page, ".gl-sync-banner", PARTS.options)).toBe(0);
        await expect.poll(() => outOfReach(page)).toEqual([]);
    });
}

for (const width of [1000, 1440]) {
    test(`dans une fenêtre basse de ${width} px, les options de l'éditeur laissent la recherche libre et restent à portée`, async ({
        context,
        page,
    }) => {
        await giveServerOutOfReach(context);
        await page.setViewportSize({ width, height: 560 });
        await page.goto("/");
        await waitAppReadyWitness(page);
        const options = await startTool(page, "editor.draw");
        const count = await options.locator("button").count();
        await queueAnEntry(page);
        // The queue adds its own option.
        await expect.poll(() => options.locator("button").count()).toBeGreaterThan(count);
        for (const size of ["200%", "100%"]) {
            await page.evaluate((value) => {
                document.documentElement.style.fontSize = value;
            }, size);
            await expect.poll(() => faults(page), { message: size }).toEqual([]);
            // An option past the foot of the pane is scrolled to, as the focus does.
            for (const button of await options.locator("button:enabled").all()) {
                await button.focus();
                const isSeen = await button.evaluate((el) => {
                    const { x, y, width: w, height: h } = el.getBoundingClientRect();
                    return el.contains(document.elementFromPoint(x + w / 2, y + h / 2));
                });
                expect(isSeen, `${await button.getAttribute("title")} à ${size}`).toBe(true);
            }
        }
    });
}
