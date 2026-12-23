// @ts-check
/**
 * 124 — A LAYER JOINED TO A TABLE WITHOUT GEOMETRY BOOTS, SAYS WHAT IT JOINED, AND IS CLASSED
 *
 * Two demonstration profiles join a CSV table to outlines by a territory code: `monde` (life
 * expectancy, a long table read for one year, classes computed on the joined values) and
 * `metropole` (departments, a wide table of many fields). What only the delivered bundle in a real
 * engine establishes:
 *
 * - the lazy join chunk is loaded by the layer that declares a `join`, the table is read from the
 *   profile, and every feature carries the joined field — a number, or `null` without a row;
 * - the join report reaches a reader through the event AND through `GeoLeaf.Join.getReport`, and
 *   it names the features without a row and the rows without a feature;
 * - the legend draws the computed classes, titled by the method;
 * - a table that cannot be read leaves the outlines drawn, every joined field `null`, and a
 *   report that names the cause.
 *
 * The profile and its data are the ASSERTION SUBJECT, so they are named in literals: the files are
 * dated snapshots stored in the repository (`LICENSE-DATA.md` of each profile), and no
 * request leaves the origin. The cases a snapshot cannot show (another vintage of codes, a table
 * that cannot be read) are served by a route, from synthetic rows.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, selectProfile, waitAppReadyWitness } from "./helpers/boot.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const WORLD_PROFILE = "monde";
const WORLD_THEME = "Population et villes";
const WORLD = "pays_esperance_vie";
const FRANCE_PROFILE = "metropole";
const FRANCE = "departements";
const WORLD_TABLE = "**/profiles/monde/layers/pays_esperance_vie/data/esperance_vie.csv";
const WAIT_MS = 30_000;

/**
 * Records every `geoleaf:join:report` of the page, from its first navigation on.
 * @param {import('@playwright/test').Page} page
 */
async function armReportWitness(page) {
    await page.addInitScript(() => {
        const w = /** @type {any} */ (window);
        w.__joinReports = [];
        document.addEventListener("geoleaf:join:report", (e) =>
            w.__joinReports.push(/** @type {CustomEvent} */ (e).detail)
        );
    });
}

/**
 * Boots a demonstration profile, opens the theme that shows the joined layer when one is named,
 * and waits for that layer's report.
 * @param {import('@playwright/test').Page} page
 * @param {string} profile
 * @param {string} layerId
 * @param {string | null} theme
 */
async function bootJoined(page, profile, layerId, theme) {
    await selectProfile(page, profile);
    await armReportWitness(page);
    await armAppReadyWitness(page);
    await page.goto("/");
    await waitAppReadyWitness(page, WAIT_MS);
    if (theme) await page.locator(".gl-theme-btn", { hasText: theme }).first().click();
    await page.waitForFunction(
        (id) => /** @type {any} */ (window).__joinReports.some((r) => r.layerId === id),
        layerId,
        { timeout: WAIT_MS }
    );
    // The report is published by the join, which runs BEFORE the layer is added: between the
    // two, the layer has a report and no features yet.
    await page.waitForFunction(
        (id) => !!(/** @type {any} */ (window).GeoLeaf.Layers.getFeatures(id)?.length),
        layerId,
        { timeout: WAIT_MS }
    );
}

/** @param {import('@playwright/test').Page} page */
const bootWorld = (page) => bootJoined(page, WORLD_PROFILE, WORLD, WORLD_THEME);

/**
 * The reports emitted for a layer, and the joined field of its features.
 * @param {import('@playwright/test').Page} page
 * @param {string} layerId
 * @param {string} field
 */
async function readLayer(page, layerId, field) {
    return page.evaluate(
        ([id, name]) => {
            const w = /** @type {any} */ (window);
            const features = w.GeoLeaf.Layers.getFeatures(id) ?? [];
            const byKey = {};
            for (const f of features) {
                const p = f.properties ?? {};
                byKey[p.ADM0_A3 ?? p.code] = p[name];
            }
            return {
                events: w.__joinReports.filter((r) => r.layerId === id),
                report: w.GeoLeaf.Join.getReport(id),
                count: features.length,
                values: features.map((f) => f.properties?.[name]),
                byKey,
            };
        },
        [layerId, field]
    );
}

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context);
});

test.describe("124 — a joined layer boots, reports and is classed", () => {
    test.setTimeout(90_000);

    test("the world layer carries the joined values and says what it could not join", async ({
        page,
    }) => {
        await bootWorld(page);
        const world = await readLayer(page, WORLD, "esperance_vie");

        // One join per load: the report is emitted once, and the facade returns the same one.
        expect(world.events, "one report per layer load").toHaveLength(1);
        expect(world.report).toEqual(world.events[0]);

        const report = world.report;
        expect(report.status).toBe("partial");
        expect(report.rowsSelected, "`where` keeps one year of a long table").toBeLessThan(
            report.rowsRead
        );
        expect(report.duplicateKeys.count).toBe(0);
        // Both sides are named: territories of the outlines the table does not cover, and
        // aggregates of the table no outline carries.
        expect(report.featuresWithoutRow.count).toBeGreaterThan(0);
        expect(report.rowsWithoutFeature.sample.length).toBeGreaterThan(0);
        expect(report.joined + report.featuresWithoutRow.count).toBe(world.count);

        // Every feature carries the field: a number when joined, `null` otherwise — never a
        // string, which the engine's typed expressions would not compare.
        const numbers = world.values.filter((v) => typeof v === "number");
        expect(numbers).toHaveLength(report.joined);
        expect(world.values.filter((v) => v === null)).toHaveLength(
            report.featuresWithoutRow.count
        );
        // The table's `OWID_` prefix is stripped by the declared normalization: Kosovo joins.
        expect(typeof world.byKey.KOS).toBe("number");
        expect(typeof world.byKey.FRA).toBe("number");

        // The legend draws the classes computed on the joined values: titled by the style's own
        // legend label, then the method, one entry per class of the declared ramp, then the
        // no-data entry.
        const legend = await page.evaluate((id) => {
            const entry = /** @type {any} */ (window).GeoLeaf.Legend.getAllLayers().get(id);
            const section = entry?.legendData?.sections?.[0];
            return {
                title: section?.title,
                labels: (section?.items ?? []).map((i) => i.label),
                fills: (section?.items ?? []).map((i) => i.symbol?.fillColor),
            };
        }, WORLD);
        expect(legend.title).toBe(
            "Espérance de vie à la naissance (ans), 2023 — Our World in Data — Quantiles, 5 classes"
        );
        expect(legend.fills).toEqual([
            "#fde725",
            "#5ec962",
            "#21918c",
            "#3b528b",
            "#440154",
            "#cccccc",
        ]);
        expect(legend.labels.at(-1)).toBe("Sans donnée");
        // Bounds are computed, not declared: each class label is a range of joined values.
        for (const label of legend.labels.slice(0, -1)) expect(label).toMatch(/^\d+,\d – \d+,\d$/);
    });

    test("the France layer joins every department, Corsica included, and keeps an empty cell null", async ({
        page,
    }) => {
        await bootJoined(page, FRANCE_PROFILE, FRANCE, null);
        const france = await readLayer(page, FRANCE, "prix_m2_maison");
        const report = france.report;

        // One row per department of metropolitan France, on both sides.
        expect(report.status).toBe("complete");
        expect(report.featuresWithoutRow.count).toBe(0);
        expect(report.rowsWithoutFeature.count).toBe(0);
        expect(report.joined).toBe(france.count);
        expect(typeof france.byKey["2A"]).toBe("number");
        expect(typeof france.byKey["2B"]).toBe("number");
        // Alsace and Moselle have a row but no value: land registry sales are not published there.
        // An empty cell joins as `null`, never as 0.
        for (const code of ["57", "67", "68"]) expect(france.byKey[code]).toBeNull();
    });

    test("a table of another vintage joins what it can, and the report says what it lost", async ({
        page,
        context,
    }) => {
        // Synthetic rows: one code the outlines carry, two they do not — the shape of a table
        // whose codes belong to another vintage of the nomenclature.
        let served = 0;
        await context.route(WORLD_TABLE, (route) => {
            served += 1;
            return route.fulfill({
                status: 200,
                contentType: "text/csv",
                body: "entity,code,year,life_expectancy_0\nA,FRA,2023,80\nB,XXA,2023,70\nC,XXB,2023,60\n",
            });
        });
        await bootWorld(page);
        const world = await readLayer(page, WORLD, "esperance_vie");

        expect(served, "the route did not serve the table").toBeGreaterThan(0);
        expect(world.report.status).toBe("partial");
        expect(world.report.joined).toBe(1);
        expect(world.report.rowsWithoutFeature.sample.slice().sort()).toEqual(["XXA", "XXB"]);
        expect(world.report.featuresWithoutRow.count).toBe(world.count - 1);
        expect(world.byKey.FRA).toBe(80);
    });

    test("a table that cannot be read leaves the outlines drawn and names the cause", async ({
        page,
        context,
    }) => {
        await context.route(WORLD_TABLE, (route) => route.abort("connectionrefused"));
        await bootWorld(page);
        const world = await readLayer(page, WORLD, "esperance_vie");

        expect(world.report.status).toBe("table-unavailable");
        expect(world.report.cause).toBe("network");
        expect(world.count, "the outlines are still drawn").toBeGreaterThan(0);
        expect(world.values.every((v) => v === null)).toBe(true);
    });
});
