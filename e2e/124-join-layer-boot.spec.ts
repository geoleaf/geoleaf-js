/**
 * 124 — A LAYER JOINED TO A TABLE WITHOUT GEOMETRY BOOTS, SAYS WHAT IT JOINED, AND IS CLASSED
 *
 * The demonstration profiles join CSV tables to outlines by a territory code. Two shapes are
 * exercised: on the reference profile, a long table read for one year (`where`), whose keys carry
 * a prefix the declaration strips, classes being computed on the joined values; on another
 * deliverable profile, a wide table that covers every outline. What only the delivered bundle in
 * a real engine establishes:
 *
 * - the lazy join chunk is loaded by the layer that declares a `join`, the table is read from the
 *   profile, and every feature carries the joined field — a number, or `null` without a row;
 * - the join report reaches a reader through the event AND through `GeoLeaf.Join.getReport`, and
 *   it names the features without a row and the rows without a feature;
 * - the legend draws the computed classes, titled by the method;
 * - a table that cannot be read leaves the outlines drawn, every joined field `null`, and a
 *   report that names the cause.
 *
 * The profiles' data are the ASSERTION SUBJECT, and nothing of them is written here: the layers
 * are FOUND by what they declare, and every expected value — a key that joins, a key whose cell
 * is empty, the legend's title and ramp — is read from the profile's own files (`joinSources`,
 * `layerStyleDocument`), the input of the join; the page is its output. The files are dated
 * snapshots stored in the repository (`LICENSE-DATA.md` of each profile), and no request leaves
 * the origin. The cases a snapshot cannot show (another vintage of codes, a table that cannot be
 * read) are served by a route, from synthetic rows.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, selectProfile, waitAppReadyWitness } from "./helpers/boot.js";
import type { StoredFeature, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    deliverableProfileWith,
    joinOf,
    joinSources,
    layerStyleDocument,
    layerWith,
    themeShowing,
    type JoinSources,
    type LayerConfig,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const WAIT_MS = 30_000;

/** A count of keys and the first of them, as the report carries it. */
interface KeySample {
    count: number;
    sample: string[];
}

/** A join report, reduced to what this spec reads. */
interface JoinReport {
    layerId: string;
    status: string;
    cause?: string;
    rowsRead: number;
    rowsSelected: number;
    joined: number;
    featuresWithoutRow: KeySample;
    rowsWithoutFeature: KeySample;
    duplicateKeys: KeySample;
}

/** A legend entry, reduced to its first section. */
interface LegendEntry {
    legendData?: {
        sections?: {
            title?: string;
            items?: { label?: string; symbol?: { fillColor?: string } }[];
        }[];
    };
}

/** What this spec calls on the page. */
interface Api {
    Layers: { getFeatures(layerId: string): StoredFeature[] | null | undefined };
    Join: { getReport(layerId: string): JoinReport | null | undefined };
    Legend: { getAllLayers(): Map<string, LegendEntry> };
}

/** `window`, with the reports this spec records on it. */
type ReportWin = Win<Api> & { __joinReports: JoinReport[] };

/** The classes block of a style, as the profile's file declares it. */
interface StyleClasses {
    field: string;
    method: string;
    count: number;
    colors: string[];
    decimals?: number;
}

/** The classes block of a layer's style, or `null` when the style computes no class. */
function classesOf(layer: LayerConfig, styleId: string | undefined): StyleClasses | null {
    if (!styleId) return null;
    const classes = layerStyleDocument(layer, styleId)["classes"];
    return typeof classes === "object" && classes !== null ? (classes as StyleClasses) : null;
}

/** The id of a layer's default style. */
function defaultStyleId(layer: LayerConfig): string | undefined {
    return layer.styles?.available?.find((style) => style.file === layer.styles?.default)?.id;
}

// ── The reference profile's joined layer ────────────────────────────────────────────────────

/**
 * A layer of the reference profile whose join reads a long table for a part of its rows
 * (`where`), strips a prefix from the table's keys, and whose default style computes classes.
 */
const WORLD = layerWith(
    {
        joined: true,
        localFile: true,
        where: (layer) => {
            const join = joinOf(layer);
            return (
                join.where !== undefined &&
                (join.keys?.table?.stripPrefix?.length ?? 0) > 0 &&
                classesOf(layer, defaultStyleId(layer)) !== null
            );
        },
    },
    "une couche jointe à une table filtrée par `where`, aux clés préfixées, au style classé"
);
/** The theme whose button shows the layer. */
const WORLD_THEME = themeShowing(WORLD.id);
const WORLD_SOURCES = joinSources(WORLD);
const WORLD_JOIN = WORLD_SOURCES.join;
/** The style the theme draws the layer with, and its classes. */
const WORLD_STYLE_ID =
    WORLD_THEME.layers.find((entry) => entry.id === WORLD.id)?.style ?? defaultStyleId(WORLD);
const WORLD_CLASSES = classesOf(WORLD, WORLD_STYLE_ID);
if (!WORLD_CLASSES || !WORLD_STYLE_ID) {
    throw new Error("124: le style du thème ne calcule aucune classe");
}
/** The joined field the classes are computed on, and the table column it is read from. */
const WORLD_FIELD = WORLD_CLASSES.field;
const WORLD_COLUMN = WORLD_JOIN.fields[WORLD_FIELD]?.column ?? "";
const WORLD_TABLE = `**/${WORLD_JOIN.table.url}`;

/** What the legend names each method, in the suite's language, before « , n classes ». */
const METHOD_NAMES: Record<string, string> = {
    quantile: "Quantiles",
    jenks: "Seuils naturels",
    equal: "Intervalles égaux",
};

/** The first value a `where` clause admits for each of its columns. */
function admitted(join: JoinSources["join"]): Record<string, string> {
    return Object.fromEntries(
        Object.entries(join.where ?? {}).map(([column, value]): [string, string] => [
            column,
            (Array.isArray(value) ? value[0] : value) ?? "",
        ])
    );
}

/**
 * The keys of the reference table this spec expects in the page, read in the two files:
 * `plain` is a feature key a selected row carries as it is, with a value; `prefixed` is a
 * feature key NO selected row carries as it is — only behind a prefix the declaration strips.
 */
function worldKeys(): { plain: string; prefixed: string } {
    const { join, rows, featureKeys } = WORLD_SOURCES;
    const features = new Set(featureKeys);
    const selected = rows.filter((row) =>
        Object.entries(join.where ?? {}).every(([column, value]) => {
            const cell = (row[column] ?? "").trim();
            return Array.isArray(value) ? value.includes(cell) : value === cell;
        })
    );
    const valued = selected.filter((row) => (row[WORLD_COLUMN] ?? "").trim() !== "");
    const keyOf = (row: Record<string, string>): string => (row[join.on.table] ?? "").trim();
    const carried = new Set(selected.map(keyOf));
    const plain = valued.map(keyOf).find((key) => features.has(key));
    let prefixed: string | undefined;
    for (const row of valued) {
        const prefix = join.keys?.table?.stripPrefix?.find((p) => p && keyOf(row).startsWith(p));
        if (prefix === undefined) continue;
        const bare = keyOf(row).slice(prefix.length);
        if (features.has(bare) && !carried.has(bare)) {
            prefixed = bare;
            break;
        }
    }
    if (plain === undefined || prefixed === undefined) {
        throw new Error("124: la table de référence n'a pas de clé nue et de clé préfixée jointes");
    }
    return { plain, prefixed };
}
const WORLD_KEYS = worldKeys();

/** Two codes no outline of the reference layer carries: the codes of « another vintage ». */
const FOREIGN_KEYS = ["XXA", "XXB"];
if (FOREIGN_KEYS.some((key) => WORLD_SOURCES.featureKeys.includes(key))) {
    throw new Error("124: un code « d'un autre millésime » est porté par une entité du profil");
}

/**
 * A synthetic table with the reference table's own columns: the key and the joined value where
 * the declaration reads them, an admitted value in each `where` column, a filler elsewhere.
 */
function syntheticTable(lines: [key: string, value: number][]): string {
    const where = admitted(WORLD_JOIN);
    const delimiter = WORLD_JOIN.table.delimiter ?? ",";
    const cells = ([key, value]: [string, number]): string[] =>
        WORLD_SOURCES.header.map((column) => {
            if (column === WORLD_JOIN.on.table) return key;
            if (column === WORLD_COLUMN) return String(value);
            return where[column] ?? "x";
        });
    return (
        [WORLD_SOURCES.header, ...lines.map(cells)].map((l) => l.join(delimiter)).join("\n") + "\n"
    );
}

// ── Another profile's joined layer ──────────────────────────────────────────────────────────

/** What makes a join complete, with keys that are not numbers and cells that are empty. */
interface CompleteJoin {
    /** A joined number field with empty cells. */
    field: string;
    /** Feature keys that mix letters and digits, each with a value in `field`. */
    alphanumericKeys: string[];
    /** Keys of the rows whose `field` cell is empty. */
    emptyKeys: string[];
}

/**
 * Reads, in a layer's own files, whether its join is COMPLETE — one row per feature on both
 * sides, keys compared as they are written — with alphanumeric keys and a number field that has
 * empty cells. `null` when the layer does not hold all of it.
 */
function completeJoinOf(layer: LayerConfig, profile: string): CompleteJoin | null {
    if (layer.join === undefined) return null;
    let sources: JoinSources;
    try {
        sources = joinSources(layer, profile);
    } catch {
        // No local CSV table, or no local data file: not a candidate.
        return null;
    }
    const { join, rows, featureKeys } = sources;
    // A `where` or a key rule would make "one row per feature" a computation, not a reading.
    if (join.where !== undefined || join.keys !== undefined) return null;
    const keyOf = (row: Record<string, string>): string => (row[join.on.table] ?? "").trim();
    const tableKeys = rows.map(keyOf);
    const table = new Set(tableKeys);
    const features = featureKeys.map((key) => key?.trim() ?? "");
    const complete =
        table.size === tableKeys.length &&
        features.every((key) => table.has(key)) &&
        tableKeys.every((key) => features.includes(key));
    const alphanumericKeys = features.filter((key) => /[A-Za-z]/.test(key) && /\d/.test(key));
    if (!complete || alphanumericKeys.length === 0) return null;
    for (const [field, declared] of Object.entries(join.fields)) {
        if (declared.type !== "number") continue;
        const isEmpty = (row: Record<string, string>): boolean =>
            (row[declared.column] ?? "").trim() === "";
        const emptyKeys = rows.filter(isEmpty).map(keyOf);
        const valued = alphanumericKeys.every((key) => !emptyKeys.includes(key));
        if (emptyKeys.length > 0 && valued) return { field, alphanumericKeys, emptyKeys };
    }
    return null;
}

/** A layer of another deliverable profile, on the map at its boot, whose join is complete. */
const OTHER = deliverableProfileWith(
    ({ profile, layer, atBoot }) => atBoot && completeJoinOf(layer, profile) !== null,
    "une couche montrée au démarrage dont la jointure est complète, à clés alphanumériques et cellules vides"
);
const OTHER_JOIN = completeJoinOf(OTHER.layer, OTHER.profile);
if (!OTHER_JOIN) throw new Error("124: la jointure complète trouvée ne se relit pas");

/** Records every `geoleaf:join:report` of the page, from its first navigation on. */
async function armReportWitness(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const reports: JoinReport[] = [];
        (window as ReportWin).__joinReports = reports;
        document.addEventListener("geoleaf:join:report", (e) =>
            reports.push((e as CustomEvent<JoinReport>).detail)
        );
    });
}

/**
 * Boots a demonstration profile, opens the theme that shows the joined layer when one is named,
 * and waits for that layer's report.
 */
async function bootJoined(
    page: Page,
    profile: string,
    layerId: string,
    theme: string | null
): Promise<void> {
    await selectProfile(page, profile);
    await armReportWitness(page);
    await armAppReadyWitness(page);
    await page.goto("/");
    await waitAppReadyWitness(page, WAIT_MS);
    if (theme) {
        // The maps of the profile are listed under its title.
        await page.locator('[data-gl-function="shell.title"]').click();
        await page.locator("[data-gl-theme]", { hasText: theme }).first().click();
    }
    await page.waitForFunction(
        (id) => (window as ReportWin).__joinReports.some((r) => r.layerId === id),
        layerId,
        { timeout: WAIT_MS }
    );
    // The report is published by the join, which runs BEFORE the layer is added: between the
    // two, the layer has a report and no features yet.
    await page.waitForFunction(
        (id) => !!(window as ReportWin).GeoLeaf.Layers.getFeatures(id)?.length,
        layerId,
        { timeout: WAIT_MS }
    );
}

const bootWorld = (page: Page): Promise<void> =>
    bootJoined(page, REFERENCE_PROFILE, WORLD.id, WORLD_THEME.label);

/** What `readLayer` returns. */
interface LayerReading {
    events: JoinReport[];
    report: JoinReport;
    count: number;
    values: unknown[];
    byKey: Record<string, unknown>;
}

/**
 * The reports emitted for a layer, and the joined field of its features.
 *
 * @param field - The joined field to read.
 * @param keyProperty - The property the features carry their join key in.
 */
async function readLayer(
    page: Page,
    layerId: string,
    field: string,
    keyProperty: string
): Promise<LayerReading> {
    return page.evaluate(
        ([id, name, keyName]): LayerReading => {
            const w = window as ReportWin;
            const features = w.GeoLeaf.Layers.getFeatures(id) ?? [];
            const byKey: Record<string, unknown> = {};
            for (const f of features) {
                const p = f.properties ?? {};
                byKey[String(p[keyName])] = p[name];
            }
            const report = w.GeoLeaf.Join.getReport(id);
            if (!report) throw new Error("no join report for the layer");
            return {
                events: w.__joinReports.filter((r) => r.layerId === id),
                report,
                count: features.length,
                values: features.map((f) => f.properties?.[name]),
                byKey,
            };
        },
        [layerId, field, keyProperty] as const
    );
}

const readWorld = (page: Page): Promise<LayerReading> =>
    readLayer(page, WORLD.id, WORLD_FIELD, WORLD_JOIN.on.feature);

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

test.describe("124 — a joined layer boots, reports and is classed", () => {
    test.setTimeout(90_000);

    test("the world layer carries the joined values and says what it could not join", async ({
        page,
    }) => {
        await bootWorld(page);
        const world = await readWorld(page);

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
        // The table's prefix is stripped by the declared normalization: a feature whose key the
        // table only carries behind that prefix joins.
        expect(typeof world.byKey[WORLD_KEYS.prefixed]).toBe("number");
        expect(typeof world.byKey[WORLD_KEYS.plain]).toBe("number");

        // The legend draws the classes computed on the joined values: titled by the style's own
        // legend label, then the method, one entry per class of the declared ramp, then the
        // no-data entry.
        const legend = await page.evaluate((id) => {
            const entry = (window as ReportWin).GeoLeaf.Legend.getAllLayers().get(id);
            const section = entry?.legendData?.sections?.[0];
            return {
                title: section?.title,
                labels: (section?.items ?? []).map((i) => i.label),
                fills: (section?.items ?? []).map((i) => i.symbol?.fillColor),
            };
        }, WORLD.id);
        const style = layerStyleDocument(WORLD, WORLD_STYLE_ID) as { legend?: { label?: string } };
        expect(legend.title).toBe(
            `${style.legend?.label} — ${METHOD_NAMES[WORLD_CLASSES.method]}, ${WORLD_CLASSES.count} classes`
        );
        // The declared ramp, then the product's own no-data colour.
        expect(legend.fills).toEqual([...WORLD_CLASSES.colors, "#cccccc"]);
        expect(legend.labels.at(-1)).toBe("Sans donnée");
        // Bounds are computed, not declared: each class label is a range of joined values, at
        // the decimals the style declares.
        const bound = WORLD_CLASSES.decimals ? `\\d+,\\d{${WORLD_CLASSES.decimals}}` : "\\d+";
        const range = new RegExp(`^${bound} – ${bound}$`);
        for (const label of legend.labels.slice(0, -1)) expect(label).toMatch(range);
    });

    test("another profile's layer joins every feature, alphanumeric keys included, and keeps an empty cell null", async ({
        page,
    }) => {
        await bootJoined(page, OTHER.profile, OTHER.layer.id, null);
        const other = await readLayer(
            page,
            OTHER.layer.id,
            OTHER_JOIN.field,
            joinOf(OTHER.layer).on.feature
        );
        const report = other.report;

        // One row per feature, on both sides.
        expect(report.status).toBe("complete");
        expect(report.featuresWithoutRow.count).toBe(0);
        expect(report.rowsWithoutFeature.count).toBe(0);
        expect(report.joined).toBe(other.count);
        // A key that is not a number joins like any other.
        for (const key of OTHER_JOIN.alphanumericKeys)
            expect(typeof other.byKey[key]).toBe("number");
        // Some rows have a key and no value in this column. An empty cell joins as `null`,
        // never as 0.
        for (const key of OTHER_JOIN.emptyKeys) expect(other.byKey[key]).toBeNull();
    });

    test("a table of another vintage joins what it can, and the report says what it lost", async ({
        page,
        context,
    }) => {
        // Synthetic rows: one code the outlines carry, two they do not — the shape of a table
        // whose codes belong to another vintage of the nomenclature.
        const [foreignA = "", foreignB = ""] = FOREIGN_KEYS;
        let served = 0;
        await context.route(WORLD_TABLE, (route) => {
            served += 1;
            return route.fulfill({
                status: 200,
                contentType: "text/csv",
                body: syntheticTable([
                    [WORLD_KEYS.plain, 80],
                    [foreignA, 70],
                    [foreignB, 60],
                ]),
            });
        });
        await bootWorld(page);
        const world = await readWorld(page);

        expect(served, "the route did not serve the table").toBeGreaterThan(0);
        expect(world.report.status).toBe("partial");
        expect(world.report.joined).toBe(1);
        expect(world.report.rowsWithoutFeature.sample.slice().sort()).toEqual(FOREIGN_KEYS);
        expect(world.report.featuresWithoutRow.count).toBe(world.count - 1);
        expect(world.byKey[WORLD_KEYS.plain]).toBe(80);
    });

    test("a table that cannot be read leaves the outlines drawn and names the cause", async ({
        page,
        context,
    }) => {
        await context.route(WORLD_TABLE, (route) => route.abort("connectionrefused"));
        await bootWorld(page);
        const world = await readWorld(page);

        expect(world.report.status).toBe("table-unavailable");
        expect(world.report.cause).toBe("network");
        expect(world.count, "the outlines are still drawn").toBeGreaterThan(0);
        expect(world.values.every((v) => v === null)).toBe(true);
    });
});
