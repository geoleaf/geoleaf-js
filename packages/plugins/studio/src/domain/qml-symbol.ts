/*!
 * @geoleaf-plugins/studio — a QGIS symbol as a GeoLeaf flat style
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Turns one symbol of a QGIS style into the flat style a GeoLeaf rule carries. Only the simple
 * symbol layers have an equivalent — a simple fill, a simple line, a simple marker — and the
 * translation is a closed table: colours `r,g,b,a` to a hex colour and an opacity, sizes in
 * millimetres or points to screen pixels at 96 dpi, line styles to a dash pattern, the hatched
 * brushes to a GeoLeaf hatch, and a line drawn over a wider one to a casing. Whatever the table
 * does not hold is not guessed: it is reported as lost, with the QGIS name it carried.
 */

import type { JsonObject } from "@geoleaf/profile-kit";
import type { QmlSymbol, QmlSymbolLayer } from "./qml-read.js";

/** Something the conversion did not carry over: a translation key, and the QGIS name involved. */
export interface QmlLoss {
    readonly key: string;
    readonly detail?: string;
}

/** Screen pixels per unit QGIS sizes in, at the 96 dpi CSS assumes. */
const PX_PER_UNIT: Readonly<Record<string, number>> = {
    MM: 96 / 25.4,
    Point: 96 / 72,
    Pixel: 1,
};

/**
 * The hatched brushes of QGIS, as GeoLeaf hatches. The dense brushes are dots, sparser as the
 * number grows (`dense1` is 94 % covered, `dense7` 6 %); the line brushes keep their direction.
 * Qt's forward diagonal falls from top left to bottom right, as GeoLeaf's `diagonal` does.
 */
const BRUSH_HATCH: Readonly<Record<string, { type: string; spacingPx: number }>> = {
    dense1: { type: "dot", spacingPx: 4 },
    dense2: { type: "dot", spacingPx: 6 },
    dense3: { type: "dot", spacingPx: 8 },
    dense4: { type: "dot", spacingPx: 10 },
    dense5: { type: "dot", spacingPx: 12 },
    dense6: { type: "dot", spacingPx: 14 },
    dense7: { type: "dot", spacingPx: 16 },
    horizontal: { type: "horizontal", spacingPx: 8 },
    vertical: { type: "vertical", spacingPx: 8 },
    cross: { type: "cross", spacingPx: 8 },
    f_diagonal: { type: "diagonal", spacingPx: 8 },
    diagonal_x: { type: "x", spacingPx: 8 },
};

/** Dash patterns of the QGIS line styles, in line widths as GeoLeaf reads `dashArray`. */
const LINE_DASH: Readonly<Record<string, string>> = {
    dash: "4 2",
    dot: "1 2",
    "dash dot": "4 2 1 2",
    "dash dot dot": "4 2 1 2 1 2",
};

const LINE_JOIN: Readonly<Record<string, string>> = {
    bevel: "bevel",
    miter: "miter",
    round: "round",
};
const LINE_CAP: Readonly<Record<string, string>> = {
    flat: "butt",
    square: "square",
    round: "round",
};

/**
 * Converts a symbol.
 *
 * A fill drawn as a simple line only — an outline with no fill — keeps the line as its outline;
 * a simple line over a simple fill replaces the fill's own outline.
 *
 * @param symbol - The symbol, as read.
 * @param lost - Receives what could not be carried over.
 * @param opacity - The layer's opacity, which multiplies the symbol's.
 * @returns The flat style; empty when the symbol has no simple layer.
 */
export function symbolStyle(symbol: QmlSymbol, lost: QmlLoss[], opacity = 1): JsonObject {
    const alpha = symbol.alpha * opacity;
    const layers = symbol.layers.filter((l) => l.enabled);
    for (const l of layers) {
        if (!SIMPLE[symbol.type]?.includes(l.cls))
            lost.push({ key: "studio.qml.lost.symbolLayer", detail: l.cls });
        if (l.dataDefined) lost.push({ key: "studio.qml.lost.dataDefined", detail: l.cls });
        if (hasOffset(l)) lost.push({ key: "studio.qml.lost.offset", detail: l.cls });
    }
    const simple = layers.filter((l) => SIMPLE[symbol.type]?.includes(l.cls));
    const first = simple[0];
    if (!first) return {};
    if (symbol.type === "line") return lineSymbol(simple, alpha, lost);
    if (symbol.type === "fill") return fillSymbol(simple, alpha, lost);
    if (simple.length > 1) lost.push({ key: "studio.qml.lost.extraLayers", detail: symbol.type });
    return markerLayer(first, alpha, lost);
}

const SIMPLE: Readonly<Record<string, readonly string[]>> = {
    fill: ["SimpleFill", "SimpleLine"],
    line: ["SimpleLine"],
    marker: ["SimpleMarker"],
};

function fillSymbol(layers: QmlSymbolLayer[], alpha: number, lost: QmlLoss[]): JsonObject {
    const fills = layers.filter((l) => l.cls === "SimpleFill");
    const lines = layers.filter((l) => l.cls === "SimpleLine");
    if (fills.length > 1 || lines.length > 1)
        lost.push({ key: "studio.qml.lost.extraLayers", detail: "fill" });
    const fill = fills[0];
    const out: JsonObject = fill ? fillLayer(fill, alpha, lost) : { fillOpacity: 0 };
    const line = lines[0];
    if (!line) return out;
    for (const key of ["color", "opacity", "weight", "dashArray"]) delete out[key];
    return { ...out, ...lineLayer(line, alpha, lost) };
}

function fillLayer(l: QmlSymbolLayer, alpha: number, lost: QmlLoss[]): JsonObject {
    const p = l.props;
    const out: JsonObject = {};
    const fill = colorOf(p["color"], alpha);
    const brush = p["style"] ?? "solid";
    if (fill) {
        out["fillColor"] = fill.hex;
        out["fillOpacity"] = brush === "no" ? 0 : fill.opacity;
    }
    const hatch = BRUSH_HATCH[brush];
    if (hatch && fill) {
        out["hatch"] = {
            enabled: true,
            type: hatch.type,
            angleDeg: null,
            spacingPx: hatch.spacingPx,
            stroke: { color: fill.hex, opacity: fill.opacity, widthPx: 1 },
            renderMode: "pattern_only",
        };
    } else if (brush !== "solid" && brush !== "no") {
        lost.push({ key: "studio.qml.lost.brush", detail: brush });
    }
    Object.assign(out, stroke(p, "outline_color", "outline_style", "outline_width", alpha, lost));
    const join = LINE_JOIN[p["joinstyle"] ?? ""];
    if (join) out["lineJoin"] = join;
    return out;
}

function lineSymbol(layers: QmlSymbolLayer[], alpha: number, lost: QmlLoss[]): JsonObject {
    const top = layers[layers.length - 1] as QmlSymbolLayer;
    const out = lineLayer(top, alpha, lost);
    if (layers.length === 2) {
        const under = lineLayer(layers[0] as QmlSymbolLayer, alpha, lost);
        const mainWeight = typeof out["weight"] === "number" ? out["weight"] : 1;
        const underWeight = typeof under["weight"] === "number" ? under["weight"] : mainWeight;
        out["casing"] = {
            enabled: true,
            color: under["color"] ?? "#000000",
            opacity: under["opacity"] ?? 1,
            widthPx: round(Math.max(0, (underWeight - mainWeight) / 2)),
        };
    } else if (layers.length > 2) {
        lost.push({ key: "studio.qml.lost.extraLayers", detail: "line" });
    }
    return out;
}

function lineLayer(l: QmlSymbolLayer, alpha: number, lost: QmlLoss[]): JsonObject {
    const p = l.props;
    const out = stroke(p, "line_color", "line_style", "line_width", alpha, lost);
    if (p["use_custom_dash"] === "1" && typeof out["weight"] === "number" && out["weight"] > 0) {
        out["dashArray"] = customDash(p, out["weight"], lost);
    }
    const join = LINE_JOIN[p["joinstyle"] ?? ""];
    if (join) out["lineJoin"] = join;
    const cap = LINE_CAP[p["capstyle"] ?? ""];
    if (cap) out["lineCap"] = cap;
    return out;
}

function markerLayer(l: QmlSymbolLayer, alpha: number, lost: QmlLoss[]): JsonObject {
    const p = l.props;
    const out: JsonObject = {};
    const fill = colorOf(p["color"], alpha);
    if (fill) {
        out["fillColor"] = fill.hex;
        out["fillOpacity"] = fill.opacity;
    }
    const size = toPx(p["size"], p["size_unit"], lost);
    if (size !== null) out["radius"] = round(size / 2);
    const shape = p["name"] ?? "circle";
    if (shape !== "circle") lost.push({ key: "studio.qml.lost.markerShape", detail: shape });
    Object.assign(out, stroke(p, "outline_color", "outline_style", "outline_width", alpha, lost));
    return out;
}

/** The stroke of a layer: colour, opacity, width and dash, from the three properties named. */
function stroke(
    p: Readonly<Record<string, string>>,
    colorKey: string,
    styleKey: string,
    widthKey: string,
    alpha: number,
    lost: QmlLoss[]
): JsonObject {
    const out: JsonObject = {};
    const color = colorOf(p[colorKey], alpha);
    const style = p[styleKey] ?? "solid";
    if (color) {
        out["color"] = color.hex;
        out["opacity"] = style === "no" ? 0 : color.opacity;
    }
    const width = toPx(p[widthKey], p[`${widthKey}_unit`], lost);
    // QGIS draws a zero width as the thinnest line the device can; so does one pixel.
    if (width !== null) out["weight"] = width === 0 ? 1 : round(width);
    const dash = LINE_DASH[style];
    if (dash) out["dashArray"] = dash;
    else if (style !== "solid" && style !== "no") {
        lost.push({ key: "studio.qml.lost.lineStyle", detail: style });
    }
    return out;
}

/** A custom dash, in millimetres or points, as a pattern in line widths. */
function customDash(p: Readonly<Record<string, string>>, weight: number, lost: QmlLoss[]): string {
    const factor = PX_PER_UNIT[p["customdash_unit"] ?? "MM"];
    if (factor === undefined)
        lost.push({ key: "studio.qml.lost.unit", detail: p["customdash_unit"] ?? "" });
    return (p["customdash"] ?? "")
        .split(";")
        .map((v) => round((Number(v) * (factor ?? 1)) / weight))
        .filter((v) => Number.isFinite(v))
        .join(" ");
}

/**
 * A QGIS colour as a hex colour and an opacity.
 *
 * @param value - `r,g,b,a`, optionally followed by the colour's own spec (`,rgb:…`, `,hsv:…`).
 * @param alpha - The symbol's opacity, which multiplies the colour's.
 * @returns The colour, or `null` when the value is not one.
 */
export function colorOf(
    value: string | undefined,
    alpha = 1
): { hex: string; opacity: number } | null {
    const parts = (value ?? "").split(",").slice(0, 4).map(Number);
    if (parts.length < 3 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
        return null;
    const [r, g, b, a = 255] = parts as [number, number, number, number?];
    const hex = `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
    return { hex, opacity: Math.round((a / 255) * alpha * 1000) / 1000 };
}

/**
 * A QGIS size in screen pixels.
 *
 * @param value - The size.
 * @param unit - Its unit (`MM`, `Point`, `Pixel`); a size in map units is reported as lost.
 * @param lost - Receives the unit when it has no screen equivalent.
 * @returns The size in pixels, or `null`.
 */
export function toPx(
    value: string | undefined,
    unit: string | undefined,
    lost: QmlLoss[]
): number | null {
    const n = Number(value ?? "");
    if (value === undefined || !Number.isFinite(n)) return null;
    const factor = PX_PER_UNIT[unit ?? "MM"];
    if (factor === undefined) {
        lost.push({ key: "studio.qml.lost.unit", detail: unit ?? "" });
        return null;
    }
    return n * factor;
}

function hasOffset(l: QmlSymbolLayer): boolean {
    const offset = l.props["offset"];
    // QGIS writes rounding noise (`5.55112e-17`) where no offset was ever set.
    return offset !== undefined && offset.split(",").some((v) => Math.abs(Number(v)) > 1e-6);
}

/** Two decimals: a hundredth of a pixel is below what a screen draws. */
export function round(n: number): number {
    return Math.round(n * 100) / 100;
}
