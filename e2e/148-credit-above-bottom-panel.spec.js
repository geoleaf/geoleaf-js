// @ts-check
/**
 * 148 — THE CREDIT AND THE SCALE, above a bottom panel and after it, on a phone.
 *
 * Expanded, the credit spans a phone's bottom edge, and the scale is lifted above it. A bottom
 * panel lifts both. The lift was measured from the bottom of the MAP: with a panel open the credit
 * seemed as high as the panel, and the scale stayed half-way up the map once it had closed. And
 * while the panel was open the lift did not count at all: the credit covered the scale.
 *
 * Both panels are measured, because the sheet that lifts the controls is shared, not theirs.
 *
 * Target: deploy-coverage (port 8769).
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import { cardButton, clickCircuit, serveElevationLocally, showCircuit } from "./helpers/circuit.js";

/** @typedef {import('@playwright/test').Page} Page */

test.use({
    baseURL: baseURL("coverage"),
    serviceWorkers: "block",
    viewport: { width: 412, height: 839 },
    // The controls slide for 0.3 s: at rest, they are measured where they stand.
    contextOptions: { reducedMotion: "reduce" },
});

const CREDIT = ".maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib";
const SCALE = ".maplibregl-ctrl-bottom-left";

/** @type {Array<[string, (page: Page) => Promise<void>, string]>} */
const PANELS = [
    [
        "the table",
        (page) => page.locator('[data-gl-toolbar-action="table"]:visible').click(),
        ".gl-table-panel.gl-is-visible",
    ],
    [
        "the elevation profile",
        async (page) => {
            await clickCircuit(page);
            await cardButton(page, "elevation-profile.open").click();
        },
        ".gl-elevation-profile.gl-is-visible",
    ],
];

/**
 * The top of the scale's corner, and how far the credit reaches into it.
 * @param {Page} page The page.
 */
const measure = (page) =>
    page.evaluate(
        ([credit, scale]) => {
            const a = document.querySelector(credit ?? "")?.getBoundingClientRect();
            const c = document.querySelector(scale ?? "")?.getBoundingClientRect();
            if (!a || !c) throw new Error("no credit or no scale");
            const beside = a.left >= c.right || a.right <= c.left;
            return { top: Math.round(c.top), over: beside ? 0 : Math.round(c.bottom - a.top) };
        },
        [CREDIT, SCALE]
    );

/**
 * Folds the credit then opens it again: it is measured anew, as when a basemap rewrites it.
 * @param {Page} page The page.
 */
async function rewriteCredit(page) {
    const button = page.locator(`${CREDIT} .maplibregl-ctrl-attrib-button`);
    const credit = page.locator(CREDIT);
    await button.click();
    await expect(credit).not.toHaveClass(/compact-show/);
    await button.click();
    await expect(credit).toHaveClass(/compact-show/);
}

test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context);
    await serveElevationLocally(context);
    await installSignals(page);
});

for (const [name, open, panel] of PANELS) {
    test(`${name}: the credit never covers the scale, which comes back down`, async ({ page }) => {
        await bootPage(page);
        await showCircuit(page);
        await expect(page.locator(CREDIT)).toHaveClass(/compact-show/);
        await expect.poll(async () => (await measure(page)).over).toBeLessThanOrEqual(0);
        const before = await measure(page);

        await open(page);
        await expect(page.locator(panel)).toBeVisible({ timeout: 20_000 });
        await rewriteCredit(page);
        await expect.poll(async () => (await measure(page)).top).toBeLessThan(before.top - 100);
        await expect.poll(async () => (await measure(page)).over).toBeLessThanOrEqual(0);

        // Sent to the panel: folding the credit has taken the focus out of it.
        await page.locator(panel).press("Escape");
        await expect(page.locator(panel)).toHaveCount(0);
        await expect.poll(async () => (await measure(page)).top).toBe(before.top);
    });
}
