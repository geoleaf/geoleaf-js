/*!
 * @geoleaf-plugins/print — Printed legend: columns
 *
 * Places the legend's blocks in columns read from top to bottom, then left to right, in the least
 * height that holds them all. Pure arithmetic in millimetres: no canvas, no host.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** What the packing needs to know of one line of the legend. */
export interface LegendRow {
    /** Height of the row, in mm. */
    heightMm: number;
    /** Space above the row when it does not open a column, in mm. */
    gapMm: number;
    /** A heading: never left alone at the foot of a column. */
    isHeading: boolean;
}

/** A row and the place it was given, its top in mm from the top of the columns. */
interface PlacedRow<R extends LegendRow> {
    row: R;
    column: number;
    topMm: number;
}

/** A legend placed in columns. */
export interface PackedLegend<R extends LegendRow> {
    rows: PlacedRow<R>[];
    /** Height of the tallest column, in mm. */
    heightMm: number;
    /** Entries (headings aside) that found no place. */
    left: number;
}

/** Columns split between rows are kept only when they are at least this much shorter. */
const SPLIT_GAIN = 0.8;

/** How finely the least height is searched, in mm. */
const HEIGHT_STEP_MM = 0.25;

/** The rows, from `from`, that must stay together: the headings and the first row under them. */
function _groupEnd<R extends LegendRow>(rows: readonly R[], from: number): number {
    let end = from;
    while (rows[end]?.isHeading && end < rows.length - 1) end += 1;
    return end + 1;
}

/** Height of consecutive rows, the first one opening a column or not. */
function _heightOf(rows: readonly LegendRow[], isFirst: boolean): number {
    return rows.reduce((sum, r, i) => sum + r.heightMm + (isFirst && i === 0 ? 0 : r.gapMm), 0);
}

/** The pieces that must not be cut: whole blocks, or a heading and the row under it. */
function _pieces<R extends LegendRow>(blocks: readonly (readonly R[])[], isWhole: boolean): R[][] {
    if (isWhole) return blocks.map((b) => [...b]);
    const pieces: R[][] = [];
    for (const rows of blocks) {
        for (let i = 0; i < rows.length;) {
            const end = _groupEnd(rows, i);
            pieces.push(rows.slice(i, end));
            i = end;
        }
    }
    return pieces;
}

/** Fills the columns in order, up to `maxMm`; stops at the first piece that finds no place. */
function _fill<R extends LegendRow>(
    pieces: readonly R[][],
    columns: number,
    maxMm: number
): PackedLegend<R> {
    const placed: PlacedRow<R>[] = [];
    let column = 0;
    let y = 0;
    let tallest = 0;
    for (const [i, piece] of pieces.entries()) {
        if (y > 0 && y + _heightOf(piece, false) > maxMm) {
            column += 1;
            y = 0;
        }
        if (column >= columns || y + _heightOf(piece, y === 0) > maxMm) {
            const rest = pieces.slice(i).flat();
            return {
                rows: placed,
                heightMm: tallest,
                left: rest.filter((r) => !r.isHeading).length,
            };
        }
        for (const row of piece) {
            const topMm = y + (y === 0 ? 0 : row.gapMm);
            placed.push({ row, column, topMm });
            y = topMm + row.heightMm;
        }
        tallest = Math.max(tallest, y);
    }
    return { rows: placed, heightMm: tallest, left: 0 };
}

/** The shortest filling that leaves nothing out, or `null` when `maxMm` does not hold it. */
function _shortest<R extends LegendRow>(
    pieces: readonly R[][],
    columns: number,
    maxMm: number
): PackedLegend<R> | null {
    let best = _fill(pieces, columns, maxMm);
    if (best.left > 0) return null;
    let low = 0;
    let high = best.heightMm;
    while (high - low > HEIGHT_STEP_MM) {
        const middle = (low + high) / 2;
        const tried = _fill(pieces, columns, middle);
        if (tried.left > 0) low = middle;
        else {
            best = tried;
            high = Math.min(middle, tried.heightMm);
        }
    }
    return best;
}

/**
 * Places the blocks in `columns` columns, in the least height that holds them.
 *
 * A layer stays in one column as long as cutting it does not spare much height; a heading is
 * never parted from the row it announces.
 *
 * @param blocks - One list of rows per layer, in reading order.
 * @param columns - Number of columns.
 * @param maxMm - Height the columns may take.
 * @returns The placed rows — with, in `left`, how many entries `maxMm` does not hold.
 */
export function packColumns<R extends LegendRow>(
    blocks: readonly (readonly R[])[],
    columns: number,
    maxMm: number
): PackedLegend<R> {
    const split = _pieces(blocks, false);
    const cut = _shortest(split, columns, maxMm);
    if (!cut) return _fill(split, columns, maxMm);
    const whole = _shortest(_pieces(blocks, true), columns, maxMm);
    return whole && cut.heightMm > whole.heightMm * SPLIT_GAIN ? whole : cut;
}
