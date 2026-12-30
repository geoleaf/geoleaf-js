/**
 * Clearing the filters clears the area around a point.
 *
 * The area is a filter like the others, in the filter panel: a button arms it, a click on the map
 * places its centre, and the filter engine reads it from a hidden element of its own.
 *
 * Both ways of clearing — `GeoLeaf.Filter.reset()` and the panel's « Tout effacer » — once left it
 * in place: the map stayed filtered, the circle drawn. After each, no `proximity` field is active,
 * the panel offers to place a point again, and « Tout effacer » is gone, nothing being filtered.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { EngineMap, Win } from "./helpers/page-api.js";
import { openPane } from "./helpers/shell.js";

/** What this spec calls on the page. */
interface Api {
    Filter: {
        getActiveFilter(): { fields?: { kind: string }[] };
        reset(): void;
    };
    Core: { getAdapter(): { getNativeMap(): EngineMap } };
}

test.use({
    baseURL: baseURL("core"),
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
});

const PROXIMITY = "#gl-filter-panel .gl-filter-panel__proximity-control";
const CLEAR = "#gl-filter-panel [data-gl-action='filter-clear']";
const PLACE = /^(Choisir sur la carte|Pick on the map|Choose on the map)$/;

function hasProximity(page: Page): Promise<boolean> {
    return page.evaluate(
        () =>
            (window as Win<Api>).GeoLeaf.Filter.getActiveFilter().fields?.some(
                (f) => f.kind === "proximity"
            ) ?? false
    );
}

async function placeProximity(page: Page): Promise<void> {
    await openPane(page, "filter.panel", "filters");
    const control = page.locator(PROXIMITY);
    await expect(control.getByRole("slider")).toBeVisible();
    await expect(page.locator(CLEAR)).toBeHidden();
    await control.getByRole("button", { name: PLACE }).click();
    const at = await page.evaluate(() => {
        const r = (window as Win<Api>).GeoLeaf.Core.getAdapter()
            .getNativeMap()
            .getCanvas()
            .getBoundingClientRect();
        return { x: r.left + r.width * 0.7, y: r.top + r.height / 2 };
    });
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => hasProximity(page), { timeout: 5_000 }).toBe(true);
    await expect(page.locator(CLEAR)).toBeVisible();
}

async function expectCleared(page: Page): Promise<void> {
    await expect.poll(() => hasProximity(page), { timeout: 5_000 }).toBe(false);
    await expect(page.locator(PROXIMITY).getByRole("button", { name: PLACE })).toBeVisible();
    await expect(page.locator(CLEAR)).toBeHidden();
}

test.beforeEach(async ({ page }) => {
    await installSignals(page);
    await bootPage(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
});

test("Filter.reset() efface la zone autour d'un point", async ({ page }) => {
    await placeProximity(page);
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Filter.reset());
    await expectCleared(page);
});

test("« Tout effacer » efface la zone autour d'un point", async ({ page }) => {
    await placeProximity(page);
    await page.locator(CLEAR).click();
    await expectCleared(page);
});
