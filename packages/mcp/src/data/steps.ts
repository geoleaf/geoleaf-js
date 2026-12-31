/*!
 * @geoleaf/mcp — the steps prepare_data may apply, a closed list
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The transformations of `prepare_data`. Each is a typed object a client fills, never an
 * expression: there is nothing to evaluate, so nothing a client writes can run.
 *
 * - `keep` — keep some columns, in the given order;
 * - `rename` — give a column another name, to join two tables that share one;
 * - `derive` — a new column, the ratio or the sum of others;
 * - `aggregate` — one row per value of a key: other columns summed, or their maximum, minimum,
 *   mean, first or last filled cell, and the rows counted (see `steps-groups.ts`);
 * - `points` — a CSV with a latitude and a longitude becomes point features;
 * - `wkt` — a CSV whose column holds `POINT(lon lat)` becomes point features;
 * - `coordinates` — a CSV whose column holds `[lon, lat]` (France's charging-point schema) too;
 * - `join` — the columns of a second table, by a shared key (the table is read by the tool, or
 *   written in the call);
 * - `filter`, `extract`, `recode`, `pivot` — rows kept by a test, a code cut out of a cell, values
 *   rewritten by a closed table of correspondence, a long series made wide (see `steps-rows.ts`);
 * - `dates` — a column of dates rewritten the way the timeline reads them (see `steps-dates.ts`);
 * - `simplify`, `clip`, `track`, `centroid` — contours made lighter with neighbours kept joined,
 *   features of a box, points joined into lines, surfaces and lines turned into a point inside
 *   them (see `steps-geometry.ts`).
 */

import { z } from "zod";

import { isUnsafeKey } from "@geoleaf/profile-kit";

import { MAX_PATH, boundedText, safeText } from "../net/sniff.js";
import type { ToolJson } from "../tool.js";
import { givenRowsSchema } from "./given-rows.js";
import { type Cell, PrepareError, type Row, type Table, column, numberOf } from "./data-table.js";

/**
 * A refusal that concerns names a third party wrote — a column of a downloaded table, an entry of
 * an archive. The sentence is the server's own; the names travel beside it, as data, cleaned and
 * bounded, so that a crafted name is never read as the server speaking.
 */
export class PrepareRefusal extends PrepareError {
    /**
     * @param code - A stable code, e.g. `column-exists`.
     * @param message - One sentence, naming no third-party text.
     * @param details - The names concerned, already bounded.
     */
    constructor(code: string, message: string, details: ToolJson) {
        super(code, message, details);
    }
}

const name = z
    .string()
    .min(1)
    .max(128)
    // A column named `__proto__` would be written as such into the prepared GeoJSON.
    .refine((n) => !isUnsafeKey(n), { message: "this name is reserved" });

/** The columns one function of an aggregate takes; a column asked twice is named `column_function`. */
const names = z.array(name).max(100).optional();

/** A value a filter compares a cell with: text, or a number. */
const value = z.union([z.string().max(256), z.number()]);

/** The steps, as a client writes them. */
export const stepSchema = z.discriminatedUnion("op", [
    z.object({ op: z.literal("keep"), columns: z.array(name).min(1).max(100) }),
    z.object({ op: z.literal("rename"), column: name, to: name }),
    z.object({
        op: z.literal("derive"),
        name,
        kind: z.enum(["ratio", "sum"]),
        of: z.array(name).min(2).max(20).describe("ratio: [numerator, denominator]; sum: columns."),
        scale: z
            .number()
            .positive()
            .max(1e9)
            .optional()
            .describe("ratio only: × 100 for a percentage."),
        decimals: z
            .number()
            .int()
            .min(0)
            .max(6)
            .optional()
            .describe("Decimals kept, for a value a card shows: 46.272 → 46.3 with 1."),
    }),
    z.object({
        op: z.literal("aggregate"),
        by: name,
        sum: names.describe("Columns summed."),
        max: names.describe("…or their highest number."),
        min: names.describe("…or their lowest number."),
        mean: names.describe("…or their mean."),
        first: names.describe("…or their first filled cell, as written."),
        last: names.describe("…or their last filled cell."),
        count: name.optional().describe("A new column: the rows of each group."),
    }),
    z.object({ op: z.literal("points"), latitude: name, longitude: name }),
    z.object({
        op: z.literal("coordinates"),
        column: name.describe("A column of [longitude, latitude] pairs, longitude first, WGS 84."),
    }),
    z.object({
        op: z.literal("wkt"),
        column: name.describe("A column of WKT points, POINT(longitude latitude), WGS 84."),
    }),
    z.object({
        op: z.literal("join"),
        url: z
            .string()
            .max(2048)
            .optional()
            .describe("A CSV table, https. Required unless rows is given."),
        rows: givenRowsSchema
            .optional()
            .describe(
                "Instead of url: rows you write yourself, the text and the date of each stage, say."
            ),
        on: z.object({ left: name, right: name }),
        columns: z.array(name).max(100).optional().describe("The columns brought; all by default."),
        delimiter: z.string().length(1).optional(),
    }),
    z.object({
        op: z.literal("filter"),
        column: name,
        equals: value.optional().describe("Keep the rows whose cell is this value."),
        in: z.array(value).min(1).max(1000).optional().describe("…or one of these values."),
        min: z.number().optional().describe("…or a number at least this (with or without max)."),
        max: z.number().optional().describe("…or a number at most this."),
        not: z.boolean().optional().describe("Drop the rows the test selects, instead."),
    }),
    z.object({
        op: z.literal("extract"),
        column: name,
        after: z
            .string()
            .min(1)
            .max(8)
            .optional()
            .describe(
                "Keep what follows the first occurrence of this text: FR_LFPG after _ → LFPG."
            ),
        from: z.number().int().min(0).max(256).optional().describe("Then a slice, from 0."),
        length: z.number().int().min(1).max(256).optional(),
        pad: z
            .number()
            .int()
            .min(2)
            .max(16)
            .optional()
            .describe("Then zeros in front up to this length: 1001 → 01001 with 5."),
        to: name.optional().describe("A new column for the result; the column itself when absent."),
    }),
    z.object({
        op: z.literal("recode"),
        column: name,
        values: z
            .array(z.tuple([value, value]))
            .min(1)
            .max(1000)
            .describe(
                'Pairs [from, to]: a cell equal to from is written to. GR → EL: [["GR", "EL"]].'
            ),
        others: z
            .enum(["keep", "empty"])
            .optional()
            .describe("A cell the pairs do not list: kept as it is (default), or emptied."),
        to: name.optional().describe("A new column for the result; the column itself when absent."),
    }),
    z.object({
        op: z.literal("dates"),
        column: name.describe(
            "Dates as the source writes them: 12/03/2010, 20100312, seconds or milliseconds since 1970…"
        ),
        order: z
            .enum(["DMY", "MDY"])
            .optional()
            .describe("Day or month first; read from the column when one of its days is past 12."),
        precision: z
            .enum(["year", "month", "day"])
            .optional()
            .describe("What is kept: year gives one date of the timeline per year."),
        to: name.optional().describe("A new column for the result; the column itself when absent."),
    }),
    z.object({
        op: z.literal("pivot"),
        index: name.describe("One row per value of this column (a place)."),
        columns: name.describe("One column per value of this one (a year)."),
        values: name.describe("The value written in each new column."),
        prefix: z
            .string()
            .max(32)
            .optional()
            .describe("Before each new column's name: y gives y2021."),
    }),
    z.object({
        op: z.literal("simplify"),
        tolerance: z
            .number()
            .min(1)
            .max(10_000)
            .describe(
                "Metres: a vertex goes when its triangle with its neighbours is under tolerance² m². Neighbouring polygons stay joined. 20 to 100 for towns."
            ),
    }),
    z.object({
        op: z.literal("clip"),
        bbox: z
            .tuple([
                z.number().min(-180).max(180),
                z.number().min(-90).max(90),
                z.number().min(-180).max(180),
                z.number().min(-90).max(90),
            ])
            .describe("West, south, east, north: features meeting the box are kept, whole."),
    }),
    z.object({
        op: z
            .literal("centroid")
            .describe(
                "Each surface or line becomes one point inside it: a surface's centroid (moved inside when it falls outside), a line's middle vertex."
            ),
    }),
    z.object({
        op: z.literal("track"),
        by: name.describe("One line per value of this column (a storm, a route)."),
        order: name.describe(
            "The points of a line in the order of this column (a date, a sequence)."
        ),
    }),
]);

/** One step. */
export type Step = z.infer<typeof stepSchema>;

/** A step's report, for the client. */
export type StepReport = Readonly<Record<string, string | number>>;

/**
 * A ratio or a mean as a map shows it: six significant digits, and never less than the unit — six
 * digits of a number above the million would round its units away.
 *
 * @param value - The quotient.
 * @returns The value, to six significant digits, or to the unit from a million up.
 * @example
 * rounded(4 / 3); // 1.33333
 * rounded(1_234_567.8); // 1234568
 */
export function rounded(value: number): number {
    return Math.abs(value) >= 1e6 ? Math.round(value) : Number(value.toPrecision(6));
}

/**
 * A sum as it is: only the binary noise of decimal additions (`0.1 + 0.2`) is dropped. Rounding a
 * sum to a map's precision would change a count — and rounding at every addition adds up.
 *
 * @param value - A sum.
 * @returns The sum, to 15 significant digits.
 */
export function exact(value: number): number {
    return Number(value.toPrecision(15));
}

/**
 * A compensated sum (Neumaier): the rounding error of each addition is carried, so ten thousand
 * `0.1` make 1000, not 1000.0000000001588.
 *
 * @param values - The numbers.
 * @returns Their sum.
 */
export function sumOf(values: readonly number[]): number {
    let total = 0;
    let carried = 0;
    for (const v of values) {
        const next = total + v;
        carried += Math.abs(total) >= Math.abs(v) ? total - next + v : v - next + total;
        total = next;
    }
    return total + carried;
}

function withCells(row: Row, cells: ReadonlyMap<string, Cell>): Row {
    return row.geometry === undefined ? { cells } : { cells, geometry: row.geometry };
}

function copy(row: Row): Map<string, Cell> {
    return new Map(row.cells);
}

/**
 * Keeps some columns.
 *
 * @param table - The table.
 * @param columns - The columns kept, in order; each must exist.
 * @returns The table, the others dropped.
 */
export function keep(table: Table, columns: readonly string[]): Table {
    for (const c of columns) column(table, c);
    const rows = table.rows.map((row) =>
        withCells(row, new Map(columns.map((c): [string, Cell] => [c, row.cells.get(c) ?? null])))
    );
    return { columns: [...columns], rows };
}

/**
 * Gives a column another name, in place.
 *
 * @param table - The table.
 * @param from - The column renamed; it must exist.
 * @param to - Its new name; refused when another column has it.
 * @returns The table, the column renamed.
 * @throws {PrepareError} `unknown-column`, `column-exists`.
 * @example
 * rename(table, "OBS_VALUE", "jeunes"); // the second Insee table can then join
 */
export function rename(table: Table, from: string, to: string): Table {
    column(table, from);
    if (from === to) return table;
    if (table.columns.includes(to))
        throw new PrepareRefusal(
            "column-exists",
            "the new name is a column the table already has (see details.column)",
            { column: safeText(to) }
        );
    const rows = table.rows.map((row) =>
        withCells(
            row,
            new Map([...row.cells].map(([k, v]): [string, Cell] => [k === from ? to : k, v]))
        )
    );
    return { columns: table.columns.map((c) => (c === from ? to : c)), rows };
}

/**
 * Adds a derived column: a ratio of two columns, or the sum of several.
 *
 * @param table - The table.
 * @param step - The derivation.
 * @returns The table and how many rows had no value (a missing operand, a zero denominator).
 */
export function derive(
    table: Table,
    step: Extract<Step, { op: "derive" }>
): { table: Table; report: StepReport } {
    if (table.columns.includes(step.name)) {
        throw new PrepareRefusal(
            "column-exists",
            "the derived name is a column the table already has (see details.column)",
            { column: safeText(step.name) }
        );
    }
    for (const c of step.of) column(table, c);
    if (step.kind === "ratio" && step.of.length !== 2) {
        throw new PrepareError("bad-step", "a ratio takes [numerator, denominator]");
    }
    let empty = 0;
    const rows = table.rows.map((row) => {
        const values = step.of.map((c) => numberOf(row.cells.get(c)));
        let value: number | null = null;
        if (values.every((v): v is number => v !== null)) {
            const [a = 0, b = 0] = values;
            if (step.kind === "sum") value = sumOf(values);
            else if (b !== 0) value = (a / b) * (step.scale ?? 1);
        }
        if (value === null) empty++;
        const cells = copy(row);
        const shown = step.kind === "sum" ? exact : rounded;
        const cut = (v: number): number =>
            step.decimals === undefined ? shown(v) : Number(v.toFixed(step.decimals));
        cells.set(step.name, value === null ? null : cut(value));
        return withCells(row, cells);
    });
    return { table: { columns: [...table.columns, step.name], rows }, report: { empty } };
}

/**
 * Turns rows with a latitude and a longitude into point features.
 *
 * @param table - The table.
 * @param latitude - The latitude column, WGS 84 degrees.
 * @param longitude - The longitude column.
 * @returns The table with point geometries, rows without valid coordinates dropped and counted.
 */
export function points(
    table: Table,
    latitude: string,
    longitude: string
): { table: Table; report: StepReport } {
    column(table, latitude);
    column(table, longitude);
    const rows: Row[] = [];
    for (const row of table.rows) {
        const lat = numberOf(row.cells.get(latitude));
        const lon = numberOf(row.cells.get(longitude));
        if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
        rows.push({ cells: row.cells, geometry: { type: "Point", coordinates: [lon, lat] } });
    }
    return {
        table: { columns: table.columns, rows },
        report: { kept: rows.length, dropped: table.rows.length - rows.length },
    };
}

/** A decimal number, as WKT writes it: digits, one point, a leading minus; no exponent. */
function isDecimal(text: string): boolean {
    return /^-?[\d.]{1,24}$/.test(text) && text.split(".").length <= 2 && /\d/.test(text);
}

/**
 * The longitude and latitude of a WKT point, `POINT(lon lat)`, with an optional `SRID=4326;`
 * prefix and `Z` or `M` tag; `null` for anything else. Read by cutting the text, not by one
 * pattern: a hostile cell costs one pass.
 */
function wktPoint(cell: string): readonly [number, number] | null {
    const text = cell.trim().replace(/^SRID=4326;/i, "");
    if (!/^POINT/i.test(text) || !text.endsWith(")")) return null;
    const open = text.indexOf("(");
    if (open < 0 || !/^POINT ?[ZM]{0,2} ?$/i.test(text.slice(0, open).replace(/\s+/g, " ")))
        return null;
    const parts = text
        .slice(open + 1, -1)
        .trim()
        .split(/\s+/);
    if (parts.length < 2 || parts.length > 4 || !parts.every(isDecimal)) return null;
    return [Number(parts[0]), Number(parts[1])];
}

/** The longitude and latitude of a `[lon, lat]` pair, brackets optional; `null` otherwise. */
function pairPoint(cell: string): readonly [number, number] | null {
    const text = cell.trim().replace(/^\[/, "").replace(/\]$/, "");
    const parts = text.split(",").map((p) => p.trim());
    if (parts.length !== 2 || !parts.every(isDecimal)) return null;
    return [Number(parts[0]), Number(parts[1])];
}

/** Points from a column, read by `read`; rows without a valid point dropped and counted. */
function pointsBy(
    table: Table,
    from: string,
    read: (cell: string) => readonly [number, number] | null
): { table: Table; report: StepReport } {
    column(table, from);
    const rows: Row[] = [];
    for (const row of table.rows) {
        const point = read(String(row.cells.get(from) ?? ""));
        if (point === null) continue;
        const [lon, lat] = point;
        if (Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
        rows.push({ cells: row.cells, geometry: { type: "Point", coordinates: [lon, lat] } });
    }
    return {
        table: { columns: table.columns, rows },
        report: { kept: rows.length, dropped: table.rows.length - rows.length },
    };
}

/**
 * Turns rows whose column holds a `[longitude, latitude]` pair into point features — the form of
 * `coordonneesXY` in France's national charging-point schema.
 *
 * @param table - The table.
 * @param pair - The column of pairs, longitude first, WGS 84 degrees.
 * @returns The table with point geometries, rows without a valid pair dropped and counted.
 * @example
 * pairPoints(table, "coordonneesXY"); // "[0.9614, 43.1019]" → coordinates [0.9614, 43.1019]
 */
export function pairPoints(table: Table, pair: string): { table: Table; report: StepReport } {
    return pointsBy(table, pair, pairPoint);
}

/**
 * Turns rows whose column holds a WKT point into point features.
 *
 * @param table - The table.
 * @param wkt - The column of `POINT(longitude latitude)` values, WGS 84 degrees.
 * @returns The table with point geometries, rows without a valid point dropped and counted.
 * @example
 * wktPoints(table, "geom"); // "POINT(-52.65 5.16)" → { type: "Point", coordinates: [-52.65, 5.16] }
 */
export function wktPoints(table: Table, wkt: string): { table: Table; report: StepReport } {
    return pointsBy(table, wkt, wktPoint);
}

/**
 * The value a join key compares by: trimmed, leading zeros of a numeric code kept.
 *
 * @param cell - A cell of the key's column.
 * @returns The text compared; empty for an empty cell, which matches nothing.
 */
export function keyOf(cell: Cell | undefined): string {
    return String(cell ?? "").trim();
}

/**
 * Brings the columns of a second table by a shared key — a left join: every row stays.
 *
 * @param table - The table.
 * @param other - The second table.
 * @param on - The key on each side.
 * @param columns - The columns brought; all but the key when absent.
 * @returns The table, and how many rows matched and did not.
 */
export function join(
    table: Table,
    other: Table,
    on: { readonly left: string; readonly right: string },
    columns?: readonly string[]
): { table: Table; report: StepReport } {
    column(table, on.left);
    column(other, on.right);
    const brought = (columns ?? other.columns.filter((c) => c !== on.right)).map((c) =>
        column(other, c)
    );
    const clash = brought.find((c) => table.columns.includes(c));
    if (clash !== undefined)
        throw new PrepareRefusal(
            "column-exists",
            "a column brought by the join exists in this table: rename it first (a rename step), or bring other columns",
            { column: boundedText(clash, MAX_PATH) }
        );
    const index = new Map<string, Row>();
    for (const row of other.rows) {
        const key = keyOf(row.cells.get(on.right));
        if (key !== "" && !index.has(key)) index.set(key, row);
    }
    let matched = 0;
    const rows = table.rows.map((row) => {
        const hit = index.get(keyOf(row.cells.get(on.left)));
        if (hit !== undefined) matched++;
        const cells = copy(row);
        for (const c of brought) cells.set(c, hit?.cells.get(c) ?? null);
        return withCells(row, cells);
    });
    return {
        table: { columns: [...table.columns, ...brought], rows },
        report: { matched, unmatched: table.rows.length - matched },
    };
}
