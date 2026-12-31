/*!
 * @geoleaf/mcp — rows a client writes in its call
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The rows of a table no address holds: the stages of a trip, a list of places the user dictated.
 * The client writes them in its call, and the steps of `prepare_data` take them as they take a
 * dataset read from an address.
 *
 * They are meant for what a person could have typed, not for a dataset copied through the model:
 * the bounds are far below those of a download. A column becomes a property of the features, and
 * a text ends up on a card, so both follow the rules of the tools that show them.
 */

import { z } from "zod";

import { fieldNameSchema, shownTextSchema } from "../profile/attribute-fields.js";
import { type Cell, PhotoList, type Table } from "./data-table.js";

/** The most rows a call may write. */
const MAX_GIVEN_ROWS = 500;

/** The most columns they may span, all rows together. */
const MAX_GIVEN_COLUMNS = 30;

/** The most characters one text may hold. */
const MAX_GIVEN_TEXT = 2_000;

/** The most characters the texts may hold together. */
const MAX_GIVEN_CHARS = 200_000;

/** The most photos one row may hold: past it, a panel is an album. */
const MAX_ROW_PHOTOS = 10;

/** An address a photo or its page is read from: https, as every photo of a card. */
const httpsSchema = z
    .string()
    .max(MAX_GIVEN_TEXT)
    .refine((text) => /^https:\/\//i.test(text) && URL.canParse(text), "an https address");

/** The photos of a row, as the gallery of a card reads them. */
const photosSchema = z
    .array(
        z.strictObject({
            src: httpsSchema,
            credit: shownTextSchema(MAX_GIVEN_TEXT).optional(),
            page: httpsSchema.optional(),
        })
    )
    .min(1)
    .max(MAX_ROW_PHOTOS);

type GivenValue = Exclude<Cell, PhotoList> | z.infer<typeof photosSchema>;
type GivenRow = Readonly<Record<string, GivenValue>>;

/** The columns of the rows, in the order they first come. */
function columnsOf(rows: readonly GivenRow[]): string[] {
    return [...new Set(rows.flatMap((row) => Object.keys(row)))];
}

/** The characters a value holds: a text's, or those of the texts of its photos. */
function charsIn(value: GivenValue): number {
    if (typeof value === "string") return value.length;
    if (!Array.isArray(value)) return 0;
    return value.reduce(
        (n, { src, credit, page }) => n + src.length + (credit?.length ?? 0) + (page?.length ?? 0),
        0
    );
}

/** The characters of every text of the rows. */
function charsOf(rows: readonly GivenRow[]): number {
    return rows.flatMap((row) => Object.values(row)).reduce<number>((n, v) => n + charsIn(v), 0);
}

/** A value of a row as a cell. */
function cellOfGiven(value: GivenValue | undefined): Cell {
    if (!Array.isArray(value)) return value ?? null;
    return new PhotoList(
        value.map(({ src, credit, page }) => ({
            src,
            ...(credit !== undefined && { credit }),
            ...(page !== undefined && { page }),
        }))
    );
}

/**
 * Rows as a client writes them: objects of plain values, or of a list of photos, bounded in
 * number, width and length.
 */
export const givenRowsSchema = z
    .array(
        z.record(
            fieldNameSchema,
            z.union([
                shownTextSchema(MAX_GIVEN_TEXT),
                z.number(),
                z.boolean(),
                z.null(),
                photosSchema,
            ])
        )
    )
    .min(1)
    .max(MAX_GIVEN_ROWS)
    .refine((rows) => columnsOf(rows).length > 0, "the rows hold no column")
    .refine(
        (rows) => columnsOf(rows).length <= MAX_GIVEN_COLUMNS,
        `more than ${MAX_GIVEN_COLUMNS} columns`
    )
    .refine(
        (rows) => charsOf(rows) <= MAX_GIVEN_CHARS,
        `more than ${MAX_GIVEN_CHARS} characters in all`
    );

/**
 * The table of rows given in a call.
 *
 * @param rows - The rows, as {@link givenRowsSchema} checked them.
 * @returns One row each, without geometry, the union of their names as columns; a value a row
 *   leaves out is empty.
 */
export function tableOfGiven(rows: readonly GivenRow[]): Table {
    const columns = columnsOf(rows);
    return {
        columns,
        rows: rows.map((row) => ({
            cells: new Map(columns.map((name): [string, Cell] => [name, cellOfGiven(row[name])])),
            geometry: null,
        })),
    };
}
