// @ts-check
/**
 * 131 — A SPATIAL JOIN COUNTS THE POINTS OF ONE LAYER PER POLYGON OF ANOTHER, IN A WORKER, AND
 *       THE CLASSES FOLLOW A WRITE OF THE POINTS
 *
 * The `tourism` demonstration profile declares one join (`config/plugins/spatial-join.json`):
 * the accommodations counted per department, in `nb_hebergements`, which the style `hebergements`
 * of `departements` classes by quantiles. What only the delivered bundle in a real engine
 * establishes:
 *
 * - the app preloads the plugin because the profile declares a join, and the join runs once both
 *   layers are there — in a WORKER built from a `blob:` URL, which the app's CSP allows;
 * - every department carries the count, and the counts add up to the points placed;
 * - a write of the points runs the join again, writes the new counts, and asks the core to compute
 *   the classes again (`GeoLeaf.Layers.restyle`) — the report says `restyled: true`.
 *
 * The profile and its layers are the ASSERTION SUBJECT, so they are named in literals.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, selectProfile, waitAppReadyWitness } from "./helpers/boot.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const JOIN = "hebergements-par-departement";
const THEME = "hebergements-departements";
const WAIT_MS = 30_000;

/**
 * Boots `tourism`, records every report, and opens the theme that shows both layers.
 * @param {import('@playwright/test').Page} page
 */
async function bootOnTheme(page) {
    await selectProfile(page, "tourism");
    await page.addInitScript(() => {
        const w = /** @type {any} */ (window);
        w.__sjReports = [];
        document.addEventListener("geoleaf:spatial-join:report", (e) =>
            w.__sjReports.push(/** @type {CustomEvent} */ (e).detail)
        );
    });
    await armAppReadyWitness(page);
    await page.goto("/");
    await waitAppReadyWitness(page, WAIT_MS);
    await page.locator(`[data-theme-id="${THEME}"]`).first().click();
    await page.waitForFunction(
        (id) =>
            /** @type {any} */ (window).__sjReports.some((r) => r.id === id && r.status === "ok"),
        JOIN,
        { timeout: WAIT_MS }
    );
}

/**
 * The last report, and the counts the departments carry.
 * @param {import('@playwright/test').Page} page
 */
async function read(page) {
    return page.evaluate((id) => {
        const w = /** @type {any} */ (window);
        const counts = w.GeoLeaf.Layers.getFeatures("departements").map(
            (/** @type {any} */ f) => f.properties.nb_hebergements
        );
        return {
            report: w.GeoLeaf.SpatialJoin.getReport(id),
            counts,
            reports: w.__sjReports.length,
        };
    }, JOIN);
}

test.describe("131 — spatial join on the tourism profile", () => {
    test.beforeEach(async ({ context }) => {
        await serveBasemapTilesLocally(context);
    });

    test("counts the accommodations per department, in a worker", async ({ page }) => {
        await bootOnTheme(page);
        const { report, counts } = await read(page);
        expect(report).toMatchObject({ status: "ok", mode: "worker", written: true });
        expect(report.assigned).toBeGreaterThan(0);
        expect(counts.every((/** @type {unknown} */ c) => Number.isInteger(c))).toBe(true);
        expect(counts.reduce((/** @type {number} */ a, /** @type {number} */ b) => a + b, 0)).toBe(
            report.assigned
        );
    });

    test("runs again on a write of the points, and computes the classes again", async ({
        page,
    }) => {
        await bootOnTheme(page);
        const before = await read(page);
        // Twenty more accommodations at the position of the first one placed.
        await page.evaluate(() => {
            const L = /** @type {any} */ (window).GeoLeaf.Layers;
            const points = L.getFeatures("hebergements");
            const seed = points[0];
            const extra = Array.from({ length: 20 }, (_, i) => ({
                ...seed,
                id: `e2e-${i}`,
                properties: { ...seed.properties, id: `e2e-${i}` },
            }));
            L.setData("hebergements", [...points, ...extra]);
        });
        await page.waitForFunction(
            (n) => /** @type {any} */ (window).__sjReports.length > n,
            before.reports,
            { timeout: WAIT_MS }
        );
        const after = await read(page);
        expect(after.report).toMatchObject({ status: "ok", written: true, restyled: true });
        expect(after.report.points).toBe(before.report.points + 20);
        const sum = (/** @type {number[]} */ list) => list.reduce((a, b) => a + b, 0);
        expect(sum(after.counts) - sum(before.counts)).toBe(
            after.report.assigned - before.report.assigned
        );
    });
});
