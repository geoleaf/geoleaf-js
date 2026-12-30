// Keyboard-only journeys on the map: consult an entity, designate a point.
//
// WHY. A pointer user reads the map by looking at it and opens an entity by clicking it; until
// the `map-access` capability, a keyboard user could do neither — the canvas held every entity
// and no key reached one. These journeys are played with the keyboard ALONE: no click, no
// `element.focus()`, names read from the accessibility tree (`getByRole`), never from an
// attribute.
//
// Each journey asserts where the focus IS after each key, because losing it is the defect a
// keyboard user cannot recover from without starting the page over.

import type { Locator, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { installSignals, bootPage } from "./helpers/mount.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { tabTo } from "./helpers/keyboard.js";
import type { Win } from "./helpers/page-api.js";
import { openPane } from "./helpers/shell.js";
import {
    layerDataPath,
    layerWith,
    positionInExtent,
    rewriteBundle,
} from "./helpers/reference-profile.js";

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
});

const LIST_NAME = /Entités de la carte|Map entities/;

/** A picked point. */
interface Picked {
    lat: number;
    lng: number;
}

/** What this spec calls on the page. */
interface Api {
    MapAccess: { pickPoint(options: { prompt: string }): Promise<Picked> };
}

/** `window`, with the pending pick this spec sets aside. */
type PickWin = Win<Api> & { __picked: Promise<Picked> };

/**
 * The layer the profile reads live, on the map right after the boot: a local snapshot first,
 * then a third-party feed polled once the map is up.
 */
const LIVE = layerWith(
    { live: true, localFile: true, atBoot: true },
    "une couche lue en direct, à instantané local, montrée au démarrage"
);

/** The origin of the live feed that layer polls. */
const LIVE_ORIGIN = (() => {
    const url = LIVE.data?.realtime?.url;
    if (!url) throw new Error("la couche en direct du profil de référence ne déclare aucun flux");
    return new URL(url).origin;
})();

/** A place inside the profile's extent, on a half-degree: what the journey types. */
const TYPED = (() => {
    const spot = positionInExtent(0.25, 0.25);
    return { lat: Math.round(spot.lat * 2) / 2, lng: Math.round(spot.lng * 2) / 2 };
})();

/**
 * Reaches a function of the ribbon with the keyboard alone: Tab to the row's one stop, then the
 * arrow until its button holds the focus.
 */
async function reachFunction(page: Page, target: Locator): Promise<void> {
    await expect(target).toBeVisible({ timeout: 10_000 });
    const isOnRow = (): Promise<boolean> =>
        page.evaluate(
            () =>
                document.activeElement?.matches('.gl-shell__ribbon [role="toolbar"] > button') ===
                true
        );
    for (let i = 0; i < 80 && !(await isOnRow()); i++) await page.keyboard.press("Tab");
    for (let i = 0; i < 12; i++) {
        if (await target.evaluate((el) => el === document.activeElement)) return;
        await page.keyboard.press("ArrowRight");
    }
    await expect(target, "not reached with the arrows").toBeFocused();
}

/** The button of the ribbon that opens the list. */
const listAction = (page: Page): Locator =>
    page.locator('.gl-shell__ribbon button[data-gl-function="map-access.list"]');

async function boot(page: Page): Promise<void> {
    await installSignals(page);
    await armAppReadyWitness(page);
    await bootPage(page);
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
}

test.describe("[a11y][keyboard] consult an entity", () => {
    test("ribbon → list → entity → its surface → back to the entry", async ({ page }) => {
        test.setTimeout(90_000);
        // The list is built from what the view holds, and the live layer boots from a
        // local snapshot, then polls the live feed once the map is up. Let through, the feed
        // decides the verdict: its entities in view may all be grouped, the first
        // entry that is not a group then belongs to a layer that opens no surface, and Enter
        // opens nothing; a run fast enough to read the list before the feed still holds the
        // snapshot, and passes. A list that changes is also rebuilt, under the entry holding
        // the focus. Cut off, the poll falls back to the same snapshot, and the list is read
        // only once that fallback has come: the same entries on every run.
        let cut = 0;
        let fellBack = 0;
        await page.route(`${LIVE_ORIGIN}/**`, (route) => {
            cut += 1;
            return route.abort();
        });
        page.on("response", (response) => {
            if (cut > 0 && response.url().includes(layerDataPath(LIVE))) {
                fellBack += 1;
            }
        });
        await boot(page);
        await expect
            .poll(() => fellBack, {
                message: "the live feed was cut and the layer fell back to its snapshot",
                timeout: 15_000,
            })
            .toBeGreaterThan(0);

        // 1. The function is reached in the ribbon, and named.
        const action = listAction(page);
        await reachFunction(page, action);
        await expect(action).toHaveAccessibleName(LIST_NAME);
        await page.keyboard.press("Enter");

        // 2. A named region opens in its pane, the focus on the title; the search comes next.
        const region = page.getByRole("region", { name: LIST_NAME });
        await expect(region).toBeVisible();
        const pane = page.locator(".gl-shell__pane", { has: region });
        await expect(pane.getByRole("heading", { name: LIST_NAME })).toBeFocused();
        await expect(action).toHaveAttribute("aria-pressed", "true");
        await tabTo(page, region.getByRole("searchbox"), 5);

        // 3. Tab reaches the first entity of the list (not a cluster).
        const entry = region
            .locator(".gl-map-access__entry:not(.gl-map-access__entry--cluster)")
            .first();
        await expect(entry).toBeVisible({ timeout: 15_000 });
        await tabTo(page, entry, 20);
        const label = (await entry.textContent())?.trim();
        expect(label, "the entry has a name").toBeTruthy();
        // The entry is found again by its key: two layers may each hold an entity of the same
        // name, and the focus must come back to THIS one.
        const key = await entry.getAttribute("data-key");

        // 4. Enter opens the entity's surface, and the focus lands inside it.
        await page.keyboard.press("Enter");
        const surface = page.locator(".gl-poi-popup, .gl-poi-sidepanel.open").first();
        await expect(surface).toBeVisible();
        await expect
            .poll(() => surface.evaluate((el) => el.contains(document.activeElement)))
            .toBe(true);
        // ...and the pane it was opened from does not cover it, wherever the entity stands: the
        // map ends where the pane begins.
        const covered = await surface.evaluate((el) => {
            const list = document
                .getElementById("gl-map-access")
                ?.closest(".gl-shell__pane") as HTMLElement;
            const r = el.getBoundingClientRect();
            const hits: [number, number][] = [];
            for (const fx of [0.1, 0.5, 0.9])
                for (const fy of [0.1, 0.5, 0.9]) {
                    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width * fx));
                    const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height * fy));
                    const hit = document.elementFromPoint(x, y);
                    if (hit && list.contains(hit)) hits.push([fx, fy]);
                }
            return hits;
        });
        expect(covered, "points of the open surface hidden by the entity list").toEqual([]);

        // 5. Escape closes it, and the focus is back on the entry it was opened from.
        await page.keyboard.press("Escape");
        await expect(surface).toBeHidden();
        // One press closes one thing: the list stays.
        await expect(action).toHaveAttribute("aria-pressed", "true");
        const back = region.locator(`[data-key="${key}"]`);
        await expect(back).toBeFocused();
        await expect(back).toHaveAccessibleName(label as string);

        // 6. Escape in the list closes it, and the focus is back on the function.
        await page.keyboard.press("Escape");
        await expect(region).toBeHidden();
        await expect(action).toBeFocused();
        await expect(action).toHaveAttribute("aria-pressed", "false");
    });

    test("an interactive layer that declares nothing to read: its entities are read, not buttons", async ({
        page,
    }) => {
        test.setTimeout(90_000);
        await page.route(`${LIVE_ORIGIN}/**`, (route) => route.abort());
        const witness = await rewriteBundle(page, (bundle) => {
            // The layers stay interactive: only their reading declaration goes.
            for (const config of Object.values(bundle.layerConfigs)) delete config["attributes"];
        });
        await boot(page);
        expect(witness.served, "the bundle was rewritten").toBeGreaterThan(0);

        await reachFunction(page, listAction(page));
        await page.keyboard.press("Enter");
        const region = page.getByRole("region", { name: LIST_NAME });
        await expect(region).toBeVisible();

        const entries = region.locator(".gl-map-access__entry:not(.gl-map-access__entry--cluster)");
        await expect(entries.first(), "the entities are still listed").toBeVisible({
            timeout: 15_000,
        });
        // Enter on such an entry opened nothing and said nothing.
        await expect(
            region.locator("button.gl-map-access__entry:not([class*='--cluster'])")
        ).toHaveCount(0);
    });
});

test.describe("[a11y][keyboard] proximity filter", () => {
    for (const [format, viewport] of [
        ["desktop", { width: 1440, height: 900 }],
        ["phone", { width: 412, height: 915 }],
        ["tablet", { width: 1024, height: 768 }],
    ] as const) {
        test(`the keyboard designation leaves the radius slider usable (${format})`, async ({
            page,
        }) => {
            test.setTimeout(60_000);
            await page.setViewportSize(viewport);
            await boot(page);
            await openPane(page, "filter.panel", "filters");
            const bar = page.locator(".gl-filter-panel__proximity-control");
            await bar.getByRole("button").first().click();
            const slider = bar.getByRole("slider");
            // A slider squeezed to its thumb cannot be dragged nor read: 96 px at least.
            await expect
                .poll(async () => (await slider.boundingBox())?.width ?? 0)
                .toBeGreaterThanOrEqual(96);
            // The same name whatever its face (words or pictogram).
            await expect(
                bar.getByRole("button", { name: /Désigner au clavier|keyboard/i })
            ).toBeVisible();
            // ...and the panel hides none of the buttons of the header, of the tabs nor of the
            // ribbon, even in part (WCAG 2.4.11): any overlap of a control's box with theirs, the
            // panel drawn on top.
            const hidden = () =>
                page.evaluate(() => {
                    const bar = document.querySelector(".gl-shell__pane--left") as HTMLElement;
                    const b = bar.getBoundingClientRect();
                    return [
                        ...document.querySelectorAll(
                            ".gl-shell__header button, .gl-shell__nav button, .gl-shell__strip button"
                        ),
                    ]
                        .filter((el) => el.getClientRects().length > 0)
                        .filter((el) => {
                            const r = el.getBoundingClientRect();
                            const x0 = Math.max(r.left, b.left);
                            const x1 = Math.min(r.right, b.right);
                            const y0 = Math.max(r.top, b.top);
                            const y1 = Math.min(r.bottom, b.bottom);
                            if (x1 - x0 < 2 || y1 - y0 < 2) return false;
                            const hit = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);
                            return !!hit && bar.contains(hit);
                        })
                        .map((el) => el.getAttribute("aria-label") || el.textContent?.trim());
                });
            await expect.poll(hidden, { message: "controls hidden by the panel" }).toEqual([]);
        });
    }
});

test.describe("[a11y][keyboard] designate a point", () => {
    // No tool consumes the pointer before the plugins are wired to it: the journey starts it
    // through the public API — the one call a tool makes — and plays everything after it with
    // the keyboard alone.
    test("pointer → arrows → typed coordinates → Enter → the point, focus back", async ({
        page,
    }) => {
        test.setTimeout(90_000);
        await boot(page);

        // The element the focus must come back to: the list function, reached with the keyboard.
        const opener = listAction(page);
        await reachFunction(page, opener);

        await page.evaluate(() => {
            const w = window as PickWin;
            w.__picked = w.GeoLeaf.MapAccess.pickPoint({ prompt: "Point d'essai" });
        });

        // 1. A named dialog, the focus on its main button.
        const dialog = page.getByRole("dialog", { name: "Point d'essai" });
        await expect(dialog).toBeVisible();
        const validate = dialog.getByRole("button", { name: /Valider ce point|Use this point/ });
        await expect(validate).toBeFocused();

        // 2. `+` zooms in, then an arrow moves the map: the centre written in the dialog changes.
        // Zoom first: at the start the profile's whole extent fits the view, and the engine
        // refuses to pan beyond its `maxBounds` — an arrow there would rightly move nothing.
        const position = dialog.locator(".gl-map-pointer__position");
        const start = await position.textContent();
        await page.keyboard.press("+");
        await page.keyboard.press("+");
        await expect(position).not.toHaveText(start as string);
        const before = await position.textContent();
        await page.keyboard.press("ArrowRight");
        await expect(position).not.toHaveText(before as string);

        // 3. Typed coordinates move the centre there, and hand the focus back to validation.
        const field = dialog.getByRole("textbox", {
            name: /Coordonnées ou adresse|Coordinates or address/,
        });
        await tabTo(page, field, 20);
        // Inside the profile's extent: the engine clamps any centre to its `maxBounds`.
        await page.keyboard.type(`${TYPED.lat.toFixed(1)}, ${TYPED.lng.toFixed(1)}`);
        await page.keyboard.press("Enter");
        await expect(validate).toBeFocused();
        await expect(position).toHaveText(
            new RegExp(`${TYPED.lat.toFixed(5)}, ${TYPED.lng.toFixed(5)}`.replace(/[.]/g, "[.]"))
        );

        // 4. Enter takes the centre; the dialog goes, the focus comes back to the opener.
        await page.keyboard.press("Enter");
        await expect(dialog).toBeHidden();
        const picked = await page.evaluate(() => (window as PickWin).__picked);
        expect(picked.lat).toBeCloseTo(TYPED.lat, 4);
        expect(picked.lng).toBeCloseTo(TYPED.lng, 4);
        await expect(opener).toBeFocused();
    });
});
