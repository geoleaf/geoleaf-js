/*!
 * @geoleaf-plugins/studio — a QGIS style as a GeoLeaf style file
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Turns a read QGIS style into the content of a GeoLeaf style file, and lists what it lost.
 * - A single symbol becomes the `style`.
 * - A categorized renderer becomes one equality rule per category, labelled as QGIS labels it.
 *   QGIS draws nothing for a value no category names, unless the « all other values » category
 *   exists: that category becomes the `style`, and without it the `style` is invisible.
 * - A graduated renderer becomes one `between` rule per range, in increasing order — never a
 *   `classes` block, which the map would compute again from the data: a QGIS range is fixed. The
 *   bounds of `between` are both inclusive and the first matching rule wins, so a value on a
 *   bound falls in the lower range, as in QGIS (`lower < v ≤ upper`).
 * - The scale-based visibility of the layer and of its labels keep their denominators: QGIS and
 *   GeoLeaf both count the scale actually drawn.
 * - Simple labels become the `label` block; any other labelling is reported.
 * Attribute names and labels come from a third party: they are only ever values of the file.
 */

import type { JsonObject, JsonValue } from "@geoleaf/profile-kit";
import type { QmlCategory, QmlDocument, QmlLabeling, QmlRenderer, QmlSymbol } from "./qml-read.js";
import { type QmlLoss, colorOf, round, symbolStyle, toPx } from "./qml-symbol.js";

/** A converted style: the content of the style file, and what did not make it. */
interface QmlConversion {
    readonly file: JsonObject;
    readonly lost: readonly QmlLoss[];
}

/** The QGIS types of a numeric category value. */
const NUMERIC_TYPE = /^(?:int|integer|long|qlonglong|uint|ulong|qulonglong|double|real)$/i;

/** An attribute name the conversion writes as is: no expression, no quoting. */
const PLAIN_FIELD = /^[\p{L}\p{N}_.-]+$/u;

/** What every step of the conversion shares: the losses, and the layer's opacity. */
interface Ctx {
    readonly lost: QmlLoss[];
    readonly opacity: number;
}

/** Points per millimetre, for a label size QGIS gives in millimetres. */
const PT_PER_MM = 72 / 25.4;

/**
 * Converts a read QGIS style.
 *
 * @param doc - The style, as {@link readQml} read it.
 * @returns The content of the style file, without `id`, and the deduplicated list of losses.
 * @example
 * const read = readQml(text, parse);
 * if (read.ok) convertQml(read.doc).file; // { style: { … }, styleRules: [ … ] }
 */
export function convertQml(doc: QmlDocument): QmlConversion {
    const ctx: Ctx = { lost: [], opacity: doc.opacity };
    const lost = ctx.lost;
    const file: JsonObject = renderer(doc.renderer, ctx);
    if (doc.scale.enabled) {
        file["scaleConfig"] = { minScale: doc.scale.min || null, maxScale: doc.scale.max || null };
    }
    Object.assign(file, labels(doc, lost));
    return { file, lost: unique(lost) };
}

function renderer(r: QmlRenderer | null, ctx: Ctx): JsonObject {
    const { lost } = ctx;
    if (!r) {
        lost.push({ key: "studio.qml.lost.renderer", detail: "" });
        return { style: {} };
    }
    if (r.type === "singleSymbol")
        return { style: styleOf(r.symbols.get("0") ?? r.sourceSymbol, ctx) };
    if (r.type !== "categorizedSymbol" && r.type !== "graduatedSymbol") {
        lost.push({ key: "studio.qml.lost.renderer", detail: r.type });
        return { style: styleOf(r.sourceSymbol ?? first(r), ctx) };
    }
    const field = r.attr ?? "";
    if (!PLAIN_FIELD.test(field)) {
        lost.push({ key: "studio.qml.lost.expression", detail: field });
        return { style: styleOf(r.sourceSymbol ?? first(r), ctx) };
    }
    return r.type === "categorizedSymbol" ? categorized(r, field, ctx) : graduated(r, field, ctx);
}

function categorized(r: QmlRenderer, field: string, ctx: Ctx): JsonObject {
    const numeric = isNumericField(r.categories);
    const other = r.categories.find((c) => c.value === "" && c.valueType !== "NULL");
    const hidden = hiddenStyle(first(r));
    const rules: JsonObject[] = [];
    for (const c of r.categories) {
        if (c === other) continue;
        const when = { field, operator: "==", value: categoryValue(c, numeric) };
        if (!c.render) {
            // A category QGIS hides still names its values: hidden here too, rather than drawn
            // with the « all other values » style.
            if (other?.render) rules.push({ when, style: hidden });
            continue;
        }
        rules.push(rule(when, r.symbols.get(c.symbol), c.label, ctx));
    }
    const style = other?.render ? styleOf(r.symbols.get(other.symbol), ctx) : hidden;
    return { style, styleRules: rules };
}

function graduated(r: QmlRenderer, field: string, ctx: Ctx): JsonObject {
    const ranges = [...r.ranges].sort((a, b) => a.lower - b.lower);
    const rules = ranges
        .filter((g) => g.render)
        .map((g) =>
            rule(
                { field, operator: "between", value: [g.lower, g.upper] },
                r.symbols.get(g.symbol),
                g.label,
                ctx
            )
        );
    return { style: hiddenStyle(first(r)), styleRules: rules };
}

function rule(
    when: JsonObject,
    symbol: QmlSymbol | undefined,
    label: string,
    ctx: Ctx
): JsonObject {
    const out: JsonObject = { when, style: styleOf(symbol, ctx) };
    if (label) out["legend"] = { label };
    return out;
}

function styleOf(symbol: QmlSymbol | null | undefined, ctx: Ctx): JsonObject {
    return symbol ? symbolStyle(symbol, ctx.lost, ctx.opacity) : {};
}

/** The style of what QGIS does not draw: nothing visible, whatever the geometry. */
function hiddenStyle(symbol: QmlSymbol | undefined): JsonObject {
    const out: JsonObject = { fillOpacity: 0, opacity: 0 };
    if (symbol?.type === "marker") out["radius"] = 0;
    return out;
}

function first(r: QmlRenderer): QmlSymbol | undefined {
    return r.symbols.values().next().value;
}

/**
 * Whether the categories are numbers. QGIS types each value as it was entered, so one field can
 * show `long` and `string` values side by side: the field is numeric when one value is typed as
 * a number and every value reads as one.
 */
function isNumericField(categories: readonly QmlCategory[]): boolean {
    const valued = categories.filter((c) => c.valueType !== "NULL" && c.value !== "");
    return (
        valued.some((c) => NUMERIC_TYPE.test(c.valueType)) &&
        valued.every((c) => c.value.trim() !== "" && Number.isFinite(Number(c.value)))
    );
}

function categoryValue(c: QmlCategory, numeric: boolean): JsonValue {
    if (c.valueType === "NULL") return null;
    return numeric ? Number(c.value) : c.value;
}

/** The `label` and `labelScale` keys of simple labels; nothing for a layer without labels. */
function labels(doc: QmlDocument, lost: QmlLoss[]): JsonObject {
    const l = doc.labeling;
    if (!doc.labelsEnabled || !l) return {};
    if (l.type !== "simple") {
        lost.push({ key: "studio.qml.lost.labeling", detail: l.type });
        return {};
    }
    const field = l.text["fieldName"] ?? "";
    if (l.text["isExpression"] === "1" || !PLAIN_FIELD.test(field)) {
        lost.push({ key: "studio.qml.lost.labelExpression", detail: field });
        return {};
    }
    const out: JsonObject = { label: labelBlock(l, field, lost) };
    if (l.rendering["scaleVisibility"] === "1") {
        // QGIS names the bounds by their denominator; GeoLeaf by the view: widest first.
        out["labelScale"] = {
            minScale: Number(l.rendering["scaleMax"]) || null,
            maxScale: Number(l.rendering["scaleMin"]) || null,
        };
    }
    return out;
}

function labelBlock(l: QmlLabeling, field: string, lost: QmlLoss[]): JsonObject {
    const block: JsonObject = { enabled: true, visibleByDefault: true, field };
    const size = labelSize(l.text["fontSize"], l.text["fontSizeUnit"], lost);
    if (size !== null) block["font"] = { sizePt: size };
    const color = colorOf(l.text["textColor"]);
    if (color) {
        block["color"] = color.hex;
        block["opacity"] = round(color.opacity * (Number(l.text["textOpacity"] ?? "1") || 0));
    }
    if (l.buffer["bufferDraw"] === "1") block["buffer"] = labelBuffer(l, lost);
    const family = l.text["fontFamily"] ?? "";
    if (family) lost.push({ key: "studio.qml.lost.labelFont", detail: family });
    if (Number(l.placement["dist"] ?? "0") !== 0) {
        lost.push({ key: "studio.qml.lost.labelPlacement", detail: l.placement["dist"] ?? "" });
    }
    return block;
}

function labelBuffer(l: QmlLabeling, lost: QmlLoss[]): JsonObject {
    const buffer: JsonObject = { enabled: true };
    const color = colorOf(l.buffer["bufferColor"]);
    if (color) buffer["color"] = color.hex;
    const size = toPx(l.buffer["bufferSize"], l.buffer["bufferSizeUnits"], lost);
    if (size !== null) buffer["sizePx"] = round(size);
    return buffer;
}

/** A label size in points, within the 1 to 72 the schema allows. */
function labelSize(
    value: string | undefined,
    unit: string | undefined,
    lost: QmlLoss[]
): number | null {
    const n = Number(value ?? "");
    if (!Number.isFinite(n) || n <= 0) return null;
    const factor = unit === undefined || unit === "Point" ? 1 : unit === "MM" ? PT_PER_MM : null;
    if (factor === null) {
        lost.push({ key: "studio.qml.lost.unit", detail: unit ?? "" });
        return null;
    }
    return Math.min(72, Math.max(1, round(n * factor)));
}

function unique(lost: readonly QmlLoss[]): QmlLoss[] {
    const seen = new Set<string>();
    return lost.filter((l) => {
        const id = `${l.key}\u0000${l.detail ?? ""}`;
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
    });
}
