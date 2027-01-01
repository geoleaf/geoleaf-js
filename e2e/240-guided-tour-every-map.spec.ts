/**
 * 240 — THE WHOLE GUIDED TOUR on every demonstration, and on the variant that carries the
 * fewest plugins. Each map offers its own steps, read from what it has: what is held here is that none of
 * them breaks the tour, leaves its bubble off screen or keeps what it changed.
 *
 * A step whose example did not come is skipped by the tour, and says nothing here: the count is
 * compared with what the list of chapters announces, with the allowance written below.
 *
 * Target: deploy-full (port 8767), deploy-core (port 8766).
 */
import fs from "node:fs";

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { goOffline } from "./helpers/offline.js";
import { deliverableProfiles } from "./helpers/profiles.js";

/** Steps that may be skipped for want of data: third-party services do not answer here. */
const SKIPPED_AT_MOST = 0.2;

interface Seen {
    type: string;
    step?: string;
    rank?: number;
    count?: number;
    reason?: string;
}
type TourWin = Window & {
    __tour: Seen[];
    GeoLeaf: {
        Storage: {
            whenReady(): Promise<unknown>;
            CacheManager: {
                cacheProfile(
                    id: string,
                    options: {
                        selection: { layers: string[]; basemaps: string[]; includeTiles: boolean };
                    }
                ): Promise<unknown>;
            };
        };
        UI: { getOpenPanels(): string[] };
        Layers: { listLayerIds(): string[]; isVisible(id: string): boolean };
        ThemeSelector: { getCurrentTheme(): string };
        GuidedTour?: {
            listChapters(): Promise<{ id: string; count: number }[]>;
            start(ids: string[]): Promise<boolean>;
        };
        Core: { getMap(): { getCenter(): { lat: number; lng: number }; getZoom(): number } };
    };
};

async function visit(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const w = window as unknown as TourWin;
        w.__tour = [];
        for (const type of ["step", "ended"]) {
            document.addEventListener(`geoleaf:guided-tour:${type}`, (e) =>
                w.__tour.push({ type, ...(e as CustomEvent<Omit<Seen, "type">>).detail })
            );
        }
        document.addEventListener("geoleaf:app:ready", () => {
            document.documentElement.dataset["ready"] = "1";
        });
    });
    await page.goto("/");
    await page.locator("html[data-ready]").waitFor({ timeout: 30_000 });
}
const last = (page: Page): Promise<Seen & { shown: number }> =>
    page.evaluate(() => {
        const all = (window as unknown as TourWin).__tour;
        return { ...(all.at(-1) ?? { type: "none" }), shown: all.length };
    });

/** What the tour must give back. */
const state = (page: Page) =>
    page.evaluate(() => {
        const { UI, Layers, ThemeSelector, Core } = (window as unknown as TourWin).GeoLeaf;
        const { lat, lng } = Core.getMap().getCenter();
        return {
            theme: ThemeSelector.getCurrentTheme(),
            layers: Layers.listLayerIds().filter((id) => Layers.isVisible(id)),
            panels: UI.getOpenPanels(),
            view: [lat.toFixed(3), lng.toFixed(3), Core.getMap().getZoom().toFixed(1)],
        };
    });

/** Whether the bubble is whole on the screen. */
const isOnScreen = (page: Page): Promise<boolean> =>
    page.evaluate(() => {
        const box = document.querySelector(".gl-guided-tour__bubble")?.getBoundingClientRect();
        if (!box) return false;
        const isWide = box.left >= 0 && box.right <= innerWidth;
        return isWide && box.top >= 0 && box.bottom <= innerHeight;
    });

/** Follows the tour to its end; returns how many steps were shown and the event of the end. */
async function followAll(page: Page): Promise<{ shown: number; end: Seen }> {
    let shown = 0;
    for (;;) {
        await expect
            .poll(async () => (await last(page)).shown, { timeout: 30_000 })
            .toBe(shown + 1);
        const now = await last(page);
        if (now.type === "ended") return { shown, end: now };
        await expect
            .poll(() => isOnScreen(page), { timeout: 3000, message: `bubble of ${now.step}` })
            .toBe(true);
        shown++;
        await page.locator(".gl-guided-tour__bubble .is-main").click();
    }
}

/** Starts every chapter; returns how many steps they announce. */
const startAll = (page: Page): Promise<number> =>
    page.evaluate(async () => {
        const tour = (window as unknown as TourWin).GeoLeaf.GuidedTour;
        const chapters = (await tour?.listChapters()) ?? [];
        void tour?.start(chapters.map(({ id }) => id));
        return chapters.reduce((sum, { count }) => sum + count, 0);
    });

/** The map the demonstration opens on. */
const { data } = JSON.parse(
    fs.readFileSync(new URL("../profiles/geoleaf.config.json", import.meta.url), "utf8")
) as { data: { activeProfile: string } };
const OPENED = data.activeProfile;

const MAPS = [
    ...deliverableProfiles().map((profile) => ({
        variant: "full" as const,
        profile,
    })),
    { variant: "core" as const, profile: OPENED },
];

for (const { variant, profile } of MAPS) {
    test.describe(`on ${profile}, ${variant}`, () => {
        test.use({ baseURL: baseURL(variant), benchProfile: profile, serviceWorkers: "block" });

        test("the whole tour is followed to its end and gives the map back", async ({
            context,
            page,
        }) => {
            test.setTimeout(240_000);
            await serveBasemapTilesLocally(context, profile);
            await visit(page);
            const before = await state(page);
            const planned = await startAll(page);
            const { shown, end } = await followAll(page);
            expect(end.reason).toBe("finished");
            expect(shown).toBeGreaterThan(planned * (1 - SKIPPED_AT_MOST));
            await expect.poll(() => state(page), { timeout: 15_000 }).toEqual(before);
        });
    });
}

test.describe("with the network cut, once the profile is kept on the device", () => {
    const profile = OPENED;
    test.use({ baseURL: baseURL("full"), benchProfile: profile });

    test("the whole tour is followed, never fetched before", async ({ context, page }) => {
        test.setTimeout(300_000);
        await serveBasemapTilesLocally(context, profile);
        await visit(page);
        await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, {
            timeout: 45_000,
        });
        await page.evaluate(async (id) => {
            const { Storage, Layers } = (window as unknown as TourWin).GeoLeaf;
            await Storage.whenReady();
            const layers = Layers.listLayerIds().filter((one) => Layers.isVisible(one));
            await Storage.CacheManager.cacheProfile(id, {
                selection: { layers, basemaps: [], includeTiles: false },
            });
        }, profile);
        const before = await state(page);
        await goOffline(context, page);
        await startAll(page);
        const { shown, end } = await followAll(page);
        expect(end.reason).toBe("finished");
        // The layers of the other themes are not kept: their steps have no example to show.
        expect(shown).toBeGreaterThan(30);
        await expect.poll(() => state(page), { timeout: 15_000 }).toEqual(before);
    });
});
