/**
 * 239 — THE GUIDED TOUR, on a demonstration: the question of the first visit and who is not asked,
 * the short chapter from one end to the other, the map given back, and the places it is hard to be
 * in — a phone, a reload in the middle, a keyboard.
 *
 * Its profile is a demonstration, not the bench: the bench switches the tour off.
 *
 * Target: deploy-full (port 8767).
 */
import type { Locator, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { deliverableProfileWith } from "./helpers/reference-profile.js";
import { openSettings } from "./helpers/shell.js";

/** A map in relief, with cards read from a local file: what the tour finds hardest to give back. */
const { profile } = deliverableProfileWith(
    ({ layer, atBoot }) => atBoot && layer.data?.mapping !== undefined,
    "une couche locale à fiches, montrée au démarrage"
);

test.use({
    baseURL: baseURL("full"),
    benchProfile: profile,
    guidedTour: true,
    serviceWorkers: "block",
});

const question = (page: Page): Locator => page.locator(".gl-guided-tour-window");
const bubble = (page: Page): Locator => page.locator(".gl-guided-tour__bubble");
const title = (page: Page): Locator => bubble(page).getByRole("heading");

interface Seen {
    type: string;
    detail: { step?: string; rank?: number; count?: number; reason?: string };
}
type TourWin = Window & {
    __tour: Seen[];
    GeoLeaf: {
        UI: { listFunctions(): { id: string }[]; getOpenPanels(): string[] };
        Layers: { listLayerIds(): string[]; isVisible(id: string): boolean };
        ThemeSelector: { getCurrentTheme(): string };
        GuidedTour: {
            listChapters(): Promise<{ id: string; isSeen: boolean }[]>;
            start(id?: string): Promise<boolean>;
            isRunning(): boolean;
        };
        Storage: { forgetDevice(): Promise<{ forgotten: boolean }> };
        Core: {
            getMap(): {
                getCenter(): { lat: number; lng: number };
                getZoom(): number;
                setView(at: { lat: number; lng: number }, zoom: number): void;
            };
        };
    };
};

test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context, profile);
    await page.addInitScript(() => {
        const w = window as unknown as TourWin;
        w.__tour = [];
        for (const name of ["started", "step", "ended"]) {
            const type = `geoleaf:guided-tour:${name}`;
            document.addEventListener(type, (e) =>
                w.__tour.push({ type: name, detail: (e as CustomEvent<Seen["detail"]>).detail })
            );
        }
        document.addEventListener("geoleaf:app:ready", () => {
            document.documentElement.dataset["ready"] = "1";
        });
    });
});

async function visit(page: Page, address = "/"): Promise<void> {
    await page.goto(address);
    await page.locator("html[data-ready]").waitFor({ timeout: 30_000 });
}
const seen = (page: Page): Promise<Seen[]> =>
    page.evaluate(() => (window as unknown as TourWin).__tour);

/** What the tour must give back. */
const state = (page: Page) =>
    page.evaluate(() => {
        const { UI, Layers, ThemeSelector, Core } = (window as unknown as TourWin).GeoLeaf;
        const map = Core.getMap();
        const { lat, lng } = map.getCenter();
        return {
            theme: ThemeSelector.getCurrentTheme(),
            layers: Layers.listLayerIds().filter((id) => Layers.isVisible(id)),
            panels: UI.getOpenPanels(),
            view: [lat.toFixed(3), lng.toFixed(3), map.getZoom().toFixed(1)],
        };
    });

/** Whether the bubble is on screen and beside what it explains; else, where they are. */
async function placed(page: Page): Promise<string> {
    const boxes = await page.evaluate(() => {
        const box = (selector: string) => {
            const el = document.querySelector(selector);
            const r = el?.getBoundingClientRect();
            return r && { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
        };
        return {
            bubble: box(".gl-guided-tour__bubble"),
            target: box('[aria-details="gl-guided-tour-bubble"]'),
            width: innerWidth,
            height: innerHeight,
        };
    });
    const { bubble: b, target: t, width, height } = boxes;
    if (!b) throw new Error("no bubble");
    const isInside = b.x >= 0 && b.y >= 0 && b.right <= width && b.bottom <= height;
    const isApart = !t || b.right <= t.x || t.right <= b.x || b.bottom <= t.y || t.bottom <= b.y;
    return isInside && isApart ? "well placed" : JSON.stringify(boxes);
}

/** Follows the chapter to its last step; returns the steps shown. */
async function followToTheEnd(page: Page): Promise<string[]> {
    for (let i = 1; i < 20; i++) {
        await expect.poll(async () => (await seen(page)).length, { timeout: 15_000 }).toBe(i + 1);
        // What is shown may still be growing: a card fills itself once it is open.
        await expect.poll(() => placed(page), { timeout: 3000 }).toBe("well placed");
        const detail: Seen["detail"] = (await seen(page)).at(-1)?.detail ?? {};
        await bubble(page).locator(".is-main").click();
        if (detail.rank === detail.count) break;
    }
    return (await seen(page)).flatMap(({ detail }) => detail.step ?? []);
}

/** The step of the profile that says what the map is about, then the plugin's own. */
const STEPS = [
    "profile-1.profile-1",
    ...["move", "layers", "theme", "search", "card", "settings"].map((id) => `essentials.${id}`),
];
/** The rank of the first step that shows something one can use: the layers. */
const LAYERS_RANK = STEPS.indexOf("essentials.layers") + 1;

/** Goes on, with `next`, up to the step of the layers. */
async function toLayers(page: Page, next: () => Promise<void>): Promise<void> {
    for (let rank = 1; rank < LAYERS_RANK; rank++) {
        await expect.poll(async () => (await seen(page)).at(-1)?.detail.rank).toBe(rank);
        await next();
    }
    await expect.poll(async () => (await seen(page)).at(-1)?.detail.rank).toBe(LAYERS_RANK);
}

test("the first visit: the question, the short chapter, and the map as it was", async ({
    page,
}) => {
    await visit(page);
    await expect(question(page)).toBeVisible();
    const before = await state(page);
    await question(page).locator(".is-main").click();
    expect(await followToTheEnd(page)).toEqual(STEPS);
    // The list, its chapter marked as seen.
    await expect(question(page).locator("li").first()).toBeVisible();
    await expect.poll(async () => (await seen(page)).at(-1)?.detail.reason).toBe("finished");
    expect(await state(page)).toEqual(before);
    await page.keyboard.press("Escape");
    await expect(question(page)).toHaveCount(0);

    // The question does not come back, and the settings give the tour again.
    await page.reload();
    await page.locator("html[data-ready]").waitFor({ timeout: 30_000 });
    await expect(question(page)).toHaveCount(0);
    const settings = await openSettings(page);
    await settings.locator('[data-gl-function="guided-tour.summary"]').click();
    await expect(question(page).locator("li").first()).toBeVisible();
});

test("« Skip » is an answer, and « forget this device » asks again", async ({ page }) => {
    await visit(page);
    await expect(question(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(question(page)).toHaveCount(0);
    await page.reload();
    await page.locator("html[data-ready]").waitFor({ timeout: 30_000 });
    await expect(question(page)).toHaveCount(0);
    await page.evaluate(() => (window as unknown as TourWin).GeoLeaf.Storage.forgetDevice());
    await page.reload();
    await expect(question(page)).toBeVisible({ timeout: 30_000 });
});

test("a shared view is not interrupted", async ({ page }) => {
    await visit(page, "/?gl_lat=-21.1&gl_lng=55.5&gl_zoom=11");
    await page.waitForTimeout(1500);
    await expect(question(page)).toHaveCount(0);
});

test("what the user changed meanwhile is put back, and Escape leaves", async ({ page }) => {
    await visit(page);
    const before = await state(page);
    await question(page).locator(".is-main").click();
    await expect(title(page)).toBeVisible();
    await toLayers(page, () => bubble(page).locator(".is-main").click());
    // The switch shown is used: it is not under anything.
    await page.locator('[aria-details="gl-guided-tour-bubble"]').click();
    await expect.poll(async () => (await state(page)).layers).not.toEqual(before.layers);
    await page.evaluate(() =>
        (window as unknown as TourWin).GeoLeaf.Core.getMap().setView({ lat: -21, lng: 55.3 }, 12)
    );
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await seen(page)).at(-1)?.detail.reason).toBe("quit");
    await expect.poll(() => state(page)).toEqual(before);
    await expect(question(page)).toHaveCount(0);
});

test("a reload in the middle goes on at the same step", async ({ page }) => {
    await visit(page);
    await question(page).locator(".is-main").click();
    await expect(title(page)).toBeVisible();
    await toLayers(page, () => page.keyboard.press("ArrowRight"));
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => (await seen(page)).at(-1)?.detail.step).toBe("essentials.theme");
    await page.goto("/?lang=en");
    await expect(title(page)).toHaveText("Change the theme", { timeout: 30_000 });
});

test("with the keyboard: the focus is on the bubble, then on what it shows", async ({ page }) => {
    await visit(page);
    await expect(question(page).locator(".is-main")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(bubble(page)).toBeFocused();
    await toLayers(page, () => page.keyboard.press("Enter"));
    await expect(bubble(page)).toBeFocused();
    for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
    await expect(page.locator('[aria-details="gl-guided-tour-bubble"]')).toBeFocused();
});

test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("the short chapter shows every step, its bubble never over what it explains", async ({
        page,
    }) => {
        await visit(page);
        await question(page).locator(".is-main").click();
        expect(await followToTheEnd(page)).toEqual(STEPS);
    });
});

test.describe("on the bench, which switches it off", () => {
    test.use({ benchProfile: undefined });

    test("no question, no function, and the API says no", async ({ page }) => {
        await visit(page);
        await page.waitForTimeout(1000);
        await expect(question(page)).toHaveCount(0);
        const answers = await page.evaluate(async () => {
            const { UI, GuidedTour } = (window as unknown as TourWin).GeoLeaf;
            return {
                isDrawn: UI.listFunctions().some(({ id }) => id === "guided-tour.summary"),
                hasStarted: await GuidedTour.start(),
                chapters: (await GuidedTour.listChapters()).length,
            };
        });
        expect(answers).toEqual({ isDrawn: false, hasStarted: false, chapters: 0 });
    });
});
