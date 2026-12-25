/*!
 * @geoleaf-plugins/print — Printed legend
 *
 * The legend of the screen, set below the map: every drawn layer under its name, in columns. The
 * band takes the height the legend needs and the map gives it up, within a bound; past it the
 * text shrinks, then the bound rises, and what still finds no place is counted on the page.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { getGeoLeaf } from "@geoleaf/host-runtime";
import { packColumns, type LegendRow, type PackedLegend } from "./legend-columns.js";
import { readLegend } from "./legend-content.js";
import { makeSwatch, type Swatch } from "./legend-swatches.js";

/** Pixel rectangle of the legend band on the composed canvas. */
interface LegendZonePx {
    x: number;
    y: number;
    widthPx: number;
    heightPx: number;
}

/** A legend laid out for a page: the height it asks for, and how to draw it. */
export interface LegendPlan {
    /** Height of the band, in mm; 0 when no layer has anything to say. */
    heightMm: number;
    /** Draws it in the band given — laid out again if that band is lower than asked for. */
    draw(ctx: CanvasRenderingContext2D, zone: LegendZonePx, dpi: number): void;
}

/** The legend of the layers now drawn, read once, laid out for as many pages as asked. */
export interface PreparedLegend {
    /**
     * @param widthMm - Width of the band.
     * @param pageMm - Height the map and the legend share.
     */
    plan(widthMm: number, pageMm: number): LegendPlan;
}

/** One CSS pixel on paper, in mm. */
const CSS_PX_MM = 25.4 / 96;
/** Narrowest column, in mm: a page takes as many as its width holds. */
const COLUMN_MM = 42;
const COLUMN_GAP_MM = 4;
/** Space around the legend, in mm. */
const MARGIN_MM = { top: 2.5, bottom: 1, side: 1 };
/** Between a symbol and its label, and between a line of text and the next (share of its size). */
const LABEL_GAP_MM = 1.8;
const LINE_HEIGHT = 1.25;
/** Least width kept for the symbols of a layer, so that its labels line up, in CSS pixels. */
const SYMBOL_WIDTH = 16;

/**
 * What is tried in turn, until the legend holds: the share of the page it may take, and the size
 * of its text. At the smallest, a label is still 5 points high.
 */
const LADDER = [
    { share: 1 / 3, scale: 1 },
    { share: 1 / 3, scale: 0.8 },
    { share: 1 / 2, scale: 1 },
    { share: 1 / 2, scale: 0.8 },
] as const;
/** Size of the text at the last step: that of a legend left incomplete. */
const LAST_SCALE = 0.8;

/** A style of text: its size in mm, its weight and its colour. */
interface TextStyle {
    mm: number;
    weight: "bold" | "normal";
    color: string;
}

const TEXT = {
    layer: { mm: 2.4, weight: "bold", color: "#111" },
    section: { mm: 2.1, weight: "bold", color: "#444" },
    label: { mm: 2.2, weight: "normal", color: "#222" },
    description: { mm: 1.9, weight: "normal", color: "#555" },
    note: { mm: 2.2, weight: "bold", color: "#a00" },
} as const satisfies Record<string, TextStyle>;

/** Lines of text in one style, at a size already scaled. */
interface TextBlock {
    style: TextStyle;
    lines: string[];
}

/** A row ready to be placed and drawn. */
interface DrawnRow extends LegendRow {
    swatch: Swatch | null;
    /** Where its text starts, in mm. */
    textMm: number;
    texts: TextBlock[];
}

/** An entry with its symbol ready. */
interface ReadyEntry {
    swatch: Swatch;
    label: string;
    description: string;
}

/** A layer with its symbols ready. */
interface ReadyLayer {
    label: string;
    groups: { title: string; entries: ReadyEntry[] }[];
}

/** Sizes text in mm, whatever the resolution of the page. */
type Measure = (text: string, style: TextStyle) => number;

/** Canvas pixels per mm the text is measured at — 300 dpi, the resolution of a sheet. */
const MEASURE_PX_PER_MM = 300 / 25.4;

/** The font of a style, for `pxPerMm` canvas pixels per mm. */
function _font(style: TextStyle, pxPerMm: number): string {
    return `${style.weight} ${style.mm * pxPerMm}px sans-serif`;
}

/** Measures text on a canvas of its own. */
function _measurer(): Measure {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) throw new Error("[GeoLeaf.Print] legend: no 2D context.");
    return (text, style) => {
        ctx.font = _font(style, MEASURE_PX_PER_MM);
        return ctx.measureText(text).width / MEASURE_PX_PER_MM;
    };
}

/** A style at another size. */
function _scaled(style: TextStyle, scale: number): TextStyle {
    return { ...style, mm: style.mm * scale };
}

/** Breaks a text at its spaces, in lines `widthMm` wide. A longer word keeps a line of its own. */
function _wrap(text: string, style: TextStyle, widthMm: number, measure: Measure): TextBlock {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
        const longer = line ? `${line} ${word}` : word;
        if (line && measure(longer, style) > widthMm) {
            lines.push(line);
            line = word;
        } else line = longer;
    }
    if (line) lines.push(line);
    return { style, lines };
}

/** Height of blocks of text set one under the other, in mm. */
function _textHeight(texts: readonly TextBlock[]): number {
    return texts.reduce((sum, t) => sum + t.lines.length * t.style.mm * LINE_HEIGHT, 0);
}

/** Lays the rows of one column out, for one width and one size of text. */
class RowMaker {
    constructor(
        private readonly widthMm: number,
        private readonly scale: number,
        private readonly measure: Measure
    ) {}

    /** The rows of a layer: its name, then its entries under their titles. */
    layer(layer: ReadyLayer): DrawnRow[] {
        const rows = this.heading(layer.label, TEXT.layer);
        for (const group of layer.groups) {
            rows.push(...this.heading(group.title, TEXT.section));
            const widest = Math.max(
                SYMBOL_WIDTH,
                ...group.entries.map((e) => (e.swatch.isWide ? 0 : e.swatch.width))
            );
            rows.push(...group.entries.flatMap((e) => this.entry(e, widest * CSS_PX_MM)));
        }
        // What parts a layer from the previous one.
        return rows.map((row, i) => (i === 0 ? { ...row, gapMm: 2.4 * this.scale } : row));
    }

    private text(text: string, style: TextStyle, widthMm: number): TextBlock[] {
        return text ? [_wrap(text, _scaled(style, this.scale), widthMm, this.measure)] : [];
    }

    private heading(text: string, style: TextStyle): DrawnRow[] {
        if (!text) return [];
        const texts = this.text(text, style, this.widthMm);
        const row = { swatch: null, textMm: 0, texts, isHeading: true, gapMm: 1 * this.scale };
        return [{ ...row, heightMm: _textHeight(texts) }];
    }

    /** The rows of an entry: one, unless its symbol is wide — its texts then go above. */
    private entry(entry: ReadyEntry, symbolsMm: number): DrawnRow[] {
        const { swatch, label, description } = entry;
        const { isWide } = swatch;
        const textMm = isWide ? 0 : symbolsMm + LABEL_GAP_MM;
        const width = this.widthMm - textMm;
        const texts = [
            ...this.text(label, TEXT.label, width),
            ...this.text(description, TEXT.description, width),
        ];
        const gapMm = 0.9 * this.scale;
        const symbolMm = swatch.height * CSS_PX_MM;
        const textsMm = _textHeight(texts);
        const row = { swatch, textMm, isHeading: false, gapMm };
        if (!isWide) return [{ ...row, texts, heightMm: Math.max(symbolMm, textsMm) }];
        const picture = { ...row, texts: [], heightMm: symbolMm };
        const above = { ...row, swatch: null, isHeading: true, texts, heightMm: textsMm };
        return texts.length > 0 ? [above, picture] : [picture];
    }
}

/** A layout: the placed rows, and what the page says of those left out. */
interface Layout {
    packed: PackedLegend<DrawnRow>;
    columnMm: number;
    note: TextBlock | null;
    heightMm: number;
}

/** The line that says how many entries are not on the page. */
function _note(left: number, widthMm: number, measure: Measure): TextBlock {
    const text = getGeoLeaf()?.I18n?.getLabel?.("print.legend.incomplete") ?? "+ {count}";
    const style = _scaled(TEXT.note, LAST_SCALE);
    return _wrap(text.replace("{count}", String(left)), style, widthMm, measure);
}

/** Lays the legend out in `heightMm` at most, at one size of text. */
function _layOut(
    layers: readonly ReadyLayer[],
    widthMm: number,
    heightMm: number,
    scale: number,
    measure: Measure
): Layout {
    const inner = widthMm - MARGIN_MM.side * 2;
    const columns = Math.max(1, Math.floor((inner + COLUMN_GAP_MM) / (COLUMN_MM + COLUMN_GAP_MM)));
    const columnMm = (inner - COLUMN_GAP_MM * (columns - 1)) / columns;
    const maker = new RowMaker(columnMm, scale, measure);
    const blocks = layers.map((layer) => maker.layer(layer));
    const margins = MARGIN_MM.top + MARGIN_MM.bottom;
    let packed = packColumns(blocks, columns, heightMm - margins);
    let note: TextBlock | null = null;
    if (packed.left > 0) {
        // The line itself takes room: the columns give it up, and the count is taken again.
        const lineMm = _textHeight([_note(packed.left, inner, measure)]) + 1;
        packed = packColumns(blocks, columns, heightMm - margins - lineMm);
        note = _note(packed.left, inner, measure);
    }
    const noteMm = note ? _textHeight([note]) + 1 : 0;
    return { packed, columnMm, note, heightMm: packed.heightMm + noteMm + margins };
}

/** Draws blocks of text one under the other, from `y`, in canvas pixels. */
function _drawTexts(
    ctx: CanvasRenderingContext2D,
    texts: readonly TextBlock[],
    x: number,
    y: number,
    widthMm: number,
    pxPerMm: number
): void {
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    let middle = y;
    for (const { style, lines } of texts) {
        const line = style.mm * LINE_HEIGHT * pxPerMm;
        ctx.font = _font(style, pxPerMm);
        ctx.fillStyle = style.color;
        for (const text of lines) {
            // The width only holds back a single word wider than its column.
            ctx.fillText(text, x, middle + line / 2, widthMm * pxPerMm);
            middle += line;
        }
    }
    ctx.restore();
}

/** Draws a layout in its band. */
function _draw(
    ctx: CanvasRenderingContext2D,
    layout: Layout,
    zone: LegendZonePx,
    dpi: number
): void {
    const pxPerMm = dpi / 25.4;
    const left = zone.x + MARGIN_MM.side * pxPerMm;
    const top = zone.y + MARGIN_MM.top * pxPerMm;
    for (const { row, column, topMm } of layout.packed.rows) {
        const x = left + column * (layout.columnMm + COLUMN_GAP_MM) * pxPerMm;
        const y = top + topMm * pxPerMm;
        if (row.swatch) {
            const { width, height } = row.swatch;
            // Centred over the labels' own margin, so that narrow and wide symbols line up.
            const spare = row.textMm > 0 ? row.textMm - LABEL_GAP_MM - width * CSS_PX_MM : 0;
            const dy = (row.heightMm - height * CSS_PX_MM) / 2;
            row.swatch.draw(ctx, {
                x: x + (spare / 2) * pxPerMm,
                y: y + dy * pxPerMm,
                k: dpi / 96,
            });
        }
        const dy = (row.heightMm - _textHeight(row.texts)) / 2;
        const width = layout.columnMm - row.textMm;
        _drawTexts(ctx, row.texts, x + row.textMm * pxPerMm, y + dy * pxPerMm, width, pxPerMm);
    }
    if (layout.note) {
        const y = top + (layout.packed.heightMm + 1) * pxPerMm;
        _drawTexts(ctx, [layout.note], left, y, zone.widthPx / pxPerMm, pxPerMm);
    }
}

/** Reads the legend and loads its symbols. */
async function _readyLayers(): Promise<ReadyLayer[]> {
    return Promise.all(
        readLegend().map(async ({ label, groups }) => ({
            label,
            groups: await Promise.all(
                groups.map(async ({ title, entries }) => ({
                    title,
                    entries: await Promise.all(
                        entries.map(async ({ symbol, ...texts }) => ({
                            ...texts,
                            swatch: await makeSwatch(symbol),
                        }))
                    ),
                }))
            ),
        }))
    );
}

/**
 * Reads the legend of the layers now drawn, and readies its symbols.
 *
 * @returns What lays it out for a page. Without `GeoLeaf.Legend`, or with nothing drawn that has
 *   a legend, its plans ask for no height.
 * @example
 * const legend = await prepareLegend();
 * const plan = legend.plan(190, 260);
 * plan.draw(ctx, zone, 300);
 */
export async function prepareLegend(): Promise<PreparedLegend> {
    const layers = await _readyLayers();
    const measure = _measurer();
    return {
        plan(widthMm, pageMm) {
            if (layers.length === 0) return { heightMm: 0, draw: () => {} };
            const at = (step: { share: number; scale: number }): Layout =>
                _layOut(layers, widthMm, pageMm * step.share, step.scale, measure);
            let chosen = at(LADDER[0]);
            for (const step of LADDER.slice(1)) if (chosen.note) chosen = at(step);
            const wanted = chosen;
            return {
                heightMm: wanted.heightMm,
                draw(ctx, zone, dpi) {
                    const band = (zone.heightPx / dpi) * 25.4;
                    const isHeld = wanted.heightMm <= band + 0.2;
                    // A third-party format keeps the height it chose for its band.
                    const drawn = isHeld
                        ? wanted
                        : _layOut(layers, widthMm, band, LAST_SCALE, measure);
                    _draw(ctx, drawn, zone, dpi);
                },
            };
        },
    };
}
