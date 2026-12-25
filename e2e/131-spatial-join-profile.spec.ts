/**
 * 131 — A SPATIAL JOIN COUNTS THE POINTS OF ONE LAYER PER POLYGON OF ANOTHER, IN A WORKER, AND
 *       THE CLASSES FOLLOW A WRITE OF THE POINTS
 *
 * The reference profile declares a counting join (`config/plugins/spatial-join.json`): the points
 * of one layer counted per polygon of another, in an attribute that a style of the polygons
 * classes. What only the delivered bundle in a real engine establishes:
 *
 * - the app preloads the plugin because the profile declares a join, and the join runs once both
 *   layers are there — in a WORKER built from a `blob:` URL, which the app's CSP allows;
 * - every polygon carries the count, and the counts add up to the points placed;
 * - a write of the points runs the join again, writes the new counts, and asks the core to compute
 *   the classes again (`GeoLeaf.Layers.restyle`) — the report says `restyled: true`.
 *
 * The join, its two layers and the theme that shows them under the style reading the count are
 * read from the profile's files (`helpers/reference-profile.ts`), never written here.
 *
 * ⚠️ The reference profile's style reads the count through FIXED rules, which nothing computes:
 * `restyle` rightly answers `false` on it. The served bundle is rewritten so that this style
 * classes the count by quantiles (`classes`), and the rewrite is witnessed.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import type { StoredFeature, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    layerById,
    layerStyleDocument,
    moduleConfig,
    rewriteBundle,
    themes,
    visibleLayerIds,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** A join as the profile's module file declares it. */
interface JoinDeclaration {
    id: string;
    points: string;
    contours: string;
    aggregates: { op: string; as: string }[];
}

/** The first join of the profile that counts points, and the attribute it writes the count in. */
function countingJoin(): { join: JoinDeclaration; countField: string } {
    const joins = moduleConfig("spatial-join")["joins"] as JoinDeclaration[];
    for (const join of joins) {
        const count = join.aggregates.find((a) => a.op === "count");
        if (count) return { join, countField: count.as };
    }
    throw new Error("131: le profil de référence ne déclare aucune jointure spatiale de comptage");
}

const { join: DECLARED, countField: COUNT_FIELD } = countingJoin();
const JOIN = DECLARED.id;
const POINTS = DECLARED.points;
const CONTOURS = DECLARED.contours;

/** The theme that shows both layers, the polygons under a style that reads the count. */
function themeReadingTheCount(): { theme: string; style: string } {
    const contours = layerById(CONTOURS);
    for (const theme of themes()) {
        const visible = visibleLayerIds(theme);
        const style = theme.layers.find((l) => l.id === CONTOURS)?.style;
        if (
            visible.includes(POINTS) &&
            visible.includes(CONTOURS) &&
            style !== undefined &&
            JSON.stringify(layerStyleDocument(contours, style)).includes(`"${COUNT_FIELD}"`)
        ) {
            return { theme: theme.id, style };
        }
    }
    throw new Error("131: aucun thème du profil de référence ne lit le compte de la jointure");
}

const { theme: THEME, style: STYLE } = themeReadingTheCount();
/** The computed classes posed on the style that reads the count. */
const CLASSES = {
    field: COUNT_FIELD,
    method: "quantile",
    count: 5,
    colors: ["#f1eef6", "#bdc9e1", "#74a9cf", "#2b8cbe", "#045a8d"],
    decimals: 0,
};
const WAIT_MS = 30_000;

/** A report of the plugin, reduced to what the spec reads. */
interface JoinReport {
    id: string;
    status: string;
    mode: string;
    written: boolean;
    restyled: boolean;
    assigned: number;
    points: number;
}

/** The members of `GeoLeaf` this spec calls. */
interface JoinApi {
    Layers: {
        getFeatures(layerId: string): StoredFeature[];
        setData(layerId: string, features: StoredFeature[]): unknown;
    };
    SpatialJoin: { getReport(id: string): JoinReport };
}

/** `window` with the reports the init script records. */
type JoinWin = Win<JoinApi> & { __sjReports: JoinReport[] };

/** Boots the reference profile on the theme that shows both layers, and records every report. */
async function bootOnTheme(page: Page): Promise<void> {
    let classed = 0;
    const witness = await rewriteBundle(page.context(), (bundle) => {
        bundle.themes.defaultTheme = THEME;
        const document = bundle.layerStyleDocuments?.[CONTOURS]?.[STYLE];
        if (typeof document !== "object" || document === null) return;
        const style = document as { styleRules?: unknown; classes?: unknown };
        delete style.styleRules;
        style.classes = CLASSES;
        classed += 1;
    });
    await page.addInitScript(() => {
        const w = window as JoinWin;
        w.__sjReports = [];
        document.addEventListener("geoleaf:spatial-join:report", (e) =>
            w.__sjReports.push((e as CustomEvent<JoinReport>).detail)
        );
    });
    await armAppReadyWitness(page);
    await page.goto("/");
    await waitAppReadyWitness(page, WAIT_MS);
    expect(witness.served, "le bundle servi n'a pas été réécrit").toBeGreaterThan(0);
    expect(classed, "le style qui lit le compte n'a pas reçu ses classes").toBeGreaterThan(0);
    await page.waitForFunction(
        (id) => (window as JoinWin).__sjReports.some((r) => r.id === id && r.status === "ok"),
        JOIN,
        { timeout: WAIT_MS }
    );
}

/** The last report, the counts the polygons carry, and how many reports the join has made. */
async function read(
    page: Page
): Promise<{ report: JoinReport; counts: number[]; reports: number }> {
    return page.evaluate(
        ({ id, contours, field }) => {
            const w = window as JoinWin;
            const counts = w.GeoLeaf.Layers.getFeatures(contours).map(
                (f) => f.properties?.[field] as number
            );
            return {
                report: w.GeoLeaf.SpatialJoin.getReport(id),
                counts,
                // The profile declares other joins: only this one's reports are counted.
                reports: w.__sjReports.filter((r) => r.id === id).length,
            };
        },
        { id: JOIN, contours: CONTOURS, field: COUNT_FIELD }
    );
}

test.describe("131 — spatial join on the reference profile", () => {
    test.beforeEach(async ({ context }) => {
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    });

    test("counts the points per polygon, in a worker", async ({ page }) => {
        await bootOnTheme(page);
        const { report, counts } = await read(page);
        expect(report).toMatchObject({ status: "ok", mode: "worker", written: true });
        expect(report.assigned).toBeGreaterThan(0);
        expect(counts.every((c) => Number.isInteger(c))).toBe(true);
        expect(counts.reduce((a, b) => a + b, 0)).toBe(report.assigned);
    });

    test("runs again on a write of the points, and computes the classes again", async ({
        page,
    }) => {
        await bootOnTheme(page);
        const before = await read(page);
        // Twenty more points at the position of the first one placed.
        await page.evaluate((layerId) => {
            const L = (window as JoinWin).GeoLeaf.Layers;
            const points = L.getFeatures(layerId);
            const seed = points[0];
            if (!seed) throw new Error("no point to copy");
            const extra = Array.from({ length: 20 }, (_, i) => ({
                ...seed,
                id: `e2e-${i}`,
                properties: { ...seed.properties, id: `e2e-${i}` },
            }));
            L.setData(layerId, [...points, ...extra]);
        }, POINTS);
        await page.waitForFunction(
            ({ id, n }) => (window as JoinWin).__sjReports.filter((r) => r.id === id).length > n,
            { id: JOIN, n: before.reports },
            { timeout: WAIT_MS }
        );
        const after = await read(page);
        expect(after.report).toMatchObject({ status: "ok", written: true, restyled: true });
        expect(after.report.points).toBe(before.report.points + 20);
        const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);
        expect(sum(after.counts) - sum(before.counts)).toBe(
            after.report.assigned - before.report.assigned
        );
    });
});
