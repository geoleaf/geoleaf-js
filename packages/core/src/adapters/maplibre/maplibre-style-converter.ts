/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * MapLibre Style Converter
 *
 * Converts GeoLeaf style format (flat) to MapLibre GL paint/layout properties.
 * No engine dependency, fully testable in isolation. One side effect only: a warning when a
 * style rule declares a value the engine takes once per layer (see {@link styleRulesToPaint}).
 *
 * **Style input formats supported:**
 * 1. Flat: `{ fillColor, fillOpacity, color, weight, ... }`
 * 2. Native pass-through: `{ expressionPaint: { "fill-color": [...expression] } }`
 *
 * The legacy nested format `{ fill: { color }, stroke: { color, widthPx } }` is
 * no longer supported. Use the flat format instead.
 * `expressionPaint` bypasses GeoLeaf conversion and is injected as-is into the
 * MapLibre paint object, enabling zoom interpolations, match expressions, etc.
 */

import type {
    GeoJSONStyleRule,
    GeoJSONStyleRuleCondition,
} from "../../kernel/geojson/geojson-types.js";
import type {
    ClusterStep,
    ResolvedClusterStyle,
    ResolvedProportional,
} from "../../contracts/map-adapter.types.js";
import { Log } from "../../utils/log/index.js";

import { buildHatchPatternId, type HatchConfig } from "./maplibre-hatch-patterns.js";
import {
    DEFAULT_FEATURE_COLOR,
    PROPORTIONAL_DEFAULT_FILL,
} from "../../utils/constants/constants.js";
import { isUnsafeKey } from "../../utils/general/object-path-guard.js";
import { styleRuleFieldKey } from "../../utils/general/style-rule-field.js";

// ─── Types ───────────────────────────────────────────────────────────────────

/** Flat normalized style — input to all converters. */
export interface FlatStyle {
    fillColor?: string;
    fillOpacity?: number;
    color?: string;
    weight?: number;
    opacity?: number;
    dashArray?: string;
    lineCap?: string;
    lineJoin?: string;
    radius?: number;
    /** fill-extrusion: face color (hex). */
    fillExtrusionColor?: string;
    /** fill-extrusion: global opacity (0–1). */
    fillExtrusionOpacity?: number;
    /** fill-extrusion: height in metres. Number = fixed, string = feature field name. */
    fillExtrusionHeight?: number | string;
    /** fill-extrusion: base height in metres. Number = fixed, string = feature field name. */
    fillExtrusionBase?: number | string;
    /**
     * Polygons: distance, in metres, over which each corner of the FILL is rounded (MapLibre
     * `fill-rounded-corner-distance`, engine 6.22+); the outline line keeps square corners and
     * hides the rounding unless `weight` is thin or `0`. `0` or absent: sharp corners. ONE value
     * per layer: a style rule cannot vary it, the default style's value is kept. A native
     * `paint` or `expressionPaint` entry for the same property wins over it.
     */
    cornerRadius?: number;
    /**
     * Native MapLibre GL paint properties (literal form) passed through as-is.
     * Keys must be MapLibre paint property names (e.g. `"fill-color"`, `"circle-radius"`).
     * Merged into the layer paint, overriding GeoLeaf-derived keys for the same key;
     * `expressionPaint` (expression form) still wins last. (ANO-059 — finalized in Archi S2)
     */
    paint?: Record<string, unknown>;
    /**
     * Native MapLibre GL paint properties passed through as-is.
     * Keys must be MapLibre paint property names (e.g. `"fill-color"`, `"line-width"`).
     * Values can be scalars or MapLibre GL expression arrays.
     * These override any GeoLeaf-derived paint properties for the same key.
     */
    expressionPaint?: Record<string, unknown>;
    [key: string]: unknown;
}

/** MapLibre paint properties for a fill layer. */
export interface FillPaint {
    "fill-color"?: string | unknown[];
    "fill-opacity"?: number | unknown[];
    "fill-outline-color"?: string | unknown[];
    "fill-pattern"?: string;
    "fill-rounded-corner-distance"?: number;
    [key: string]: unknown;
}

/**
 * Paint properties the engine evaluates once per layer (`data-constant` in the style
 * specification): a per-feature `case` expression on them is refused, and the layer with it.
 */
const LAYER_CONSTANT_PAINT_KEYS: ReadonlySet<string> = new Set(["fill-rounded-corner-distance"]);

/** MapLibre paint properties for a line layer. */
export interface LinePaint {
    "line-color"?: string | unknown[];
    "line-width"?: number | unknown[];
    "line-opacity"?: number | unknown[];
    "line-dasharray"?: number[];
    "line-gap-width"?: number;
    [key: string]: unknown;
}

/**
 * MapLibre LAYOUT properties of a line layer — `line-cap` and `line-join`.
 *
 * 🛑 Layout, not paint: written in the paint, MapLibre refused the layer and the line was not
 * drawn. They used to live on {@link LinePaint}.
 */
export interface LineLayout {
    "line-cap"?: string;
    "line-join"?: string;
}

/** MapLibre paint properties for a circle layer. */
export interface CirclePaint {
    "circle-color"?: string | unknown[];
    "circle-opacity"?: number | unknown[];
    "circle-radius"?: number | unknown[];
    "circle-stroke-color"?: string | unknown[];
    "circle-stroke-width"?: number | unknown[];
    [key: string]: unknown;
}

/** MapLibre paint properties for a fill-extrusion layer. */
export interface FillExtrusionPaint {
    "fill-extrusion-color"?: string | unknown[];
    "fill-extrusion-opacity"?: number | unknown[];
    "fill-extrusion-height"?: number | unknown[];
    "fill-extrusion-base"?: number | unknown[];
    [key: string]: unknown;
}

/** Casing configuration (thick outline behind a line). */
export interface CasingConfig {
    enabled: boolean;
    color?: string;
    opacity?: number;
    widthPx?: number;
    dashArray?: string;
    lineCap?: string;
    lineJoin?: string;
}

// ─── Security helpers ────────────────────────────────────────────────────────

/**
 * Safe shallow copy: copies own enumerable keys from `source` to `target`,
 * skipping prototype-polluting ones.
 *
 * @security Uses the canonical blocklist
 * ({@link module:utils/general/object-path-guard}). This file used to hold a fourth
 * private copy of the list — as a `Set`, where the other three were Arrays.
 * `JSON.parse` can produce objects where `__proto__` is an own property; copying such
 * an object key by key would invoke the `__proto__` setter and silently re-parent the
 * target. Style JSON is exactly that kind of input.
 */
function _safeCopy(target: Record<string, unknown>, source: Record<string, unknown>): void {
    for (const key of Object.keys(source)) {
        if (!isUnsafeKey(key)) {
            target[key] = source[key];
        }
    }
}

/**
 * Valid MapLibre paint/layout property name: kebab-case with letter-led segments
 * (e.g. `"fill-color"`, `"line-width"`). Anchored; hoisted to module scope so it
 * is compiled once rather than per key on every layer build.
 */
// Linear-time: the `-` separator is unambiguous, so the inner `[a-z0-9]*` and the
// outer `(?:-[a-z][a-z0-9]*)+` can never overlap — no catastrophic backtracking.
// Input is bounded (object keys). The detector is conservative here; false positive.
// eslint-disable-next-line security/detect-unsafe-regex -- false positive: unambiguous `-` delimiter, no overlapping quantifiers, bounded input
const _PAINT_KEY_RE = /^[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)+$/;

/**
 * Merges native MapLibre paint properties (literal `paint` or expression-form
 * `expressionPaint`) into a MapLibre paint object, accepting only keys that look
 * like valid MapLibre paint/layout property names (kebab-case, letter-only
 * segments). Silently ignores invalid or dangerous keys.
 *
 * Valid examples: `"fill-color"`, `"line-width"`, `"circle-radius"`, `"text-size"`.
 */
function _mergeNativePaint(paint: Record<string, unknown>, source: Record<string, unknown>): void {
    for (const key of Object.keys(source)) {
        // Reject prototype-polluting keys and anything that doesn't look like a
        // MapLibre property (must be kebab-case, e.g. "fill-color", "line-width").
        // `_PAINT_KEY_RE` is an ALLOWLIST and is strictly narrower than the blocklist
        // — it already rejects the three unsafe keys, none of which contain a `-`.
        // The `isUnsafeKey` call is therefore redundant and kept deliberately: it is
        // defence in depth, and it keeps this sink legible to the write-sink gate,
        // which recognises a guarded write by the canonical guard being called in the
        // enclosing function.
        if (isUnsafeKey(key) || !_PAINT_KEY_RE.test(key)) {
            continue;
        }
        paint[key] = source[key];
    }
}

/**
 * Applies the native paint passthrough shared by every `to*Paint` converter:
 * literal `style.paint` first, then `style.expressionPaint` (last-wins, so the
 * data-driven expression channel stays authoritative). Both are key-validated by
 * {@link _mergeNativePaint}. See ANO-059.
 */
function _applyNativePaintOverrides(paint: Record<string, unknown>, style: FlatStyle): void {
    if (style.paint) _mergeNativePaint(paint, style.paint);
    if (style.expressionPaint) _mergeNativePaint(paint, style.expressionPaint);
}

// ─── Normalization ────────────────────────────────────────────────────────────

/**
 * Returns a shallow copy of a flat GeoLeaf style. All properties are copied
 * as-is — `radius` is the canonical point-size key.
 *
 * The nested `fill`/`stroke` format is no longer supported — profile style
 * files should use flat keys (`fillColor`, `fillOpacity`, `color`, `weight`…).
 *
 * Safe against prototype-pollution attacks: keys `__proto__`, `constructor`
 * and `prototype` are never copied.
 */
export function normalizeToFlat(style: Record<string, unknown> | null | undefined): FlatStyle {
    if (!style || typeof style !== "object") return {};

    const flat: FlatStyle = {};
    _safeCopy(flat, style);

    return flat;
}

// ─── Paint converters ────────────────────────────────────────────────────────

/**
 * Parses a CSS dash-array string (`"5, 10"`) into a number array (`[5, 10]`).
 * Returns `undefined` for invalid or empty input.
 */
export function parseDashArray(dashArray: string | undefined): number[] | undefined {
    if (!dashArray || typeof dashArray !== "string") return undefined;
    const parts = dashArray
        .split(/[\s,]+/)
        .map(Number)
        .filter((n) => Number.isFinite(n) && n >= 0);
    return parts.length > 0 ? parts : undefined;
}

/** Converts a flat GeoLeaf style to MapLibre fill paint properties. */
export function toFillPaint(style: FlatStyle, layerId?: string): FillPaint {
    const paint: FillPaint = {};
    // 🛑 Written FIRST so `fillColor` — and the `pattern_only` branch below — overwrite it.
    // Omitting the key left MapLibre's own default in place, an OPAQUE BLACK that reads as
    // data rather than as an omission; the styleRules path never had that hole, because
    // `_getPaintDefault` already answered DEFAULT_FEATURE_COLOR. The two paths now agree.
    paint["fill-color"] = DEFAULT_FEATURE_COLOR;
    if (style.fillColor) paint["fill-color"] = style.fillColor;
    if (typeof style.fillOpacity === "number") paint["fill-opacity"] = style.fillOpacity;
    if (style.color) paint["fill-outline-color"] = style.color;
    if (typeof style.cornerRadius === "number" && style.cornerRadius > 0)
        paint["fill-rounded-corner-distance"] = style.cornerRadius;

    const hatch = style.hatch as HatchConfig | undefined;
    if (hatch?.enabled && layerId) {
        paint["fill-pattern"] = buildHatchPatternId(layerId, hatch);
        if (hatch.renderMode === "pattern_only") {
            paint["fill-color"] = "transparent";
            paint["fill-opacity"] = 1;
        }
    }
    _applyNativePaintOverrides(paint as Record<string, unknown>, style);
    return paint;
}

/** Converts a flat GeoLeaf style to MapLibre line paint properties. */
export function toLinePaint(style: FlatStyle): LinePaint {
    const paint: LinePaint = {};
    // Same default-closing as `toFillPaint` — see the note there.
    paint["line-color"] = DEFAULT_FEATURE_COLOR;
    if (style.color) paint["line-color"] = style.color;
    if (typeof style.weight === "number") paint["line-width"] = style.weight;
    if (typeof style.opacity === "number") paint["line-opacity"] = style.opacity;
    const dash = parseDashArray(style.dashArray);
    if (dash) paint["line-dasharray"] = dash;
    _applyNativePaintOverrides(paint as Record<string, unknown>, style);
    return paint;
}

/**
 * The paint of a line's hit band: transparent, `2 × tolerance` pixels wide — `tolerance` on each
 * side of the axis.
 *
 * A constant width, not `max(stroke, 2 × tolerance)`: the line sub-layer is bound to the same
 * listener, so a stroke wider than the band is clicked through itself. And a zoom expression
 * cannot be wrapped in `max` — MapLibre accepts `["zoom"]` only at the top of a `step` or an
 * `interpolate`.
 *
 * Transparent through its COLOUR, opacity left at 1: the engine still queries the band
 * (`queryRenderedFeatures`), and draws nothing a user can see.
 *
 * @param tolerance - Pixels on each side of the axis; greater than 0.
 * @returns `line-color` and `line-width`.
 */
export function toHitPaint(tolerance: number): Record<string, unknown> {
    return { "line-color": "rgba(0, 0, 0, 0)", "line-width": tolerance * 2 };
}

/**
 * The layout of a line's hit band: round caps and joins, so that the band also reaches past
 * the ends of the line and around its corners, by the same tolerance.
 */
export const HIT_LAYOUT: Readonly<LineLayout> = { "line-cap": "round", "line-join": "round" };

/**
 * The layout of a line layer: `lineCap` and `lineJoin`, which MapLibre reads from the LAYOUT.
 *
 * @param style - The flat style.
 * @returns `line-cap` / `line-join`, only those the style declares.
 */
export function toLineLayout(style: FlatStyle): LineLayout {
    return _capJoin(style.lineCap, style.lineJoin);
}

/**
 * The layout of a casing line layer: its own `lineCap` and `lineJoin`.
 *
 * @param casing - The casing configuration.
 * @returns `line-cap` / `line-join`, only those the casing declares.
 */
export function toCasingLayout(casing: CasingConfig): LineLayout {
    return _capJoin(casing.lineCap, casing.lineJoin);
}

/**
 * The layout a line or casing sub-layer reads from a flat style — `{}` for any other sub-layer.
 *
 * @param subType - The sub-layer type (`"line"`, `"casing"`, …).
 * @param style - The flat style; the casing's own values come from `style.casing`.
 * @returns `line-cap` / `line-join` for a line or an enabled casing, else `{}`.
 */
export function lineLayoutFor(subType: string, style: FlatStyle): LineLayout {
    if (subType === "line") return toLineLayout(style);
    const casing = style.casing as CasingConfig | undefined;
    if (subType === "casing" && casing?.enabled) return toCasingLayout(casing);
    return {};
}

/**
 * Takes a point's own symbol off where its proportional circle stands: on a layer of points,
 * the circle IS the symbol. Drawn under it, the point's disc hid every circle smaller than
 * itself — a national layer of charging stations read as a blue mass dotted with the white
 * outlines of circles under a pixel. A point without a positive value draws no circle, and
 * keeps its symbol: it stays on the map. Applied last, over the badge and the selection halo
 * — a point that wears a circle is selected and hovered through the circle.
 *
 * @param paint - The point sub-layer's circle paint, changed in place.
 * @param p - The layer's resolved `proportional` block; absent, nothing changes.
 * @example
 * const paint = { "circle-opacity": 0.8 };
 * hideProportionalPoints(paint, { field: "pop", maxRadius: 30, maxValue: 1e6 });
 * paint["circle-opacity"]; // → ["case", [">", ["to-number", ["get", "pop"], 0], 0], 0, 0.8]
 */
export function hideProportionalPoints(
    paint: Record<string, unknown>,
    p: ResolvedProportional | undefined
): void {
    if (p === undefined) return;
    const circled = proportionalCircleFilter(p);
    paint["circle-opacity"] = ["case", circled, 0, paint["circle-opacity"] ?? 1];
    paint["circle-stroke-opacity"] = ["case", circled, 0, paint["circle-stroke-opacity"] ?? 1];
}

/** `line-cap` / `line-join` from declared values — absent keys stay absent. */
function _capJoin(cap: unknown, join: unknown): LineLayout {
    const layout: LineLayout = {};
    if (typeof cap === "string" && cap) layout["line-cap"] = cap;
    if (typeof join === "string" && join) layout["line-join"] = join;
    return layout;
}

/** Converts a flat GeoLeaf style to MapLibre circle paint properties. */
export function toCirclePaint(style: FlatStyle): CirclePaint {
    const paint: CirclePaint = {};
    // Same default-closing as `toFillPaint` — see the note there. ⚠️ Colour ONLY: the SIZE
    // defaults (`circle-radius` above all) stay MapLibre's, because most layer styles in the
    // wild omit `radius` and moving it would resize almost every point layer for a defect
    // that is not the one being closed.
    paint["circle-color"] = DEFAULT_FEATURE_COLOR;
    if (style.fillColor) paint["circle-color"] = style.fillColor;
    if (typeof style.fillOpacity === "number") paint["circle-opacity"] = style.fillOpacity;
    if (typeof style.radius === "number") paint["circle-radius"] = style.radius;
    if (style.color) paint["circle-stroke-color"] = style.color;
    if (typeof style.weight === "number") paint["circle-stroke-width"] = style.weight;
    _applyNativePaintOverrides(paint as Record<string, unknown>, style);
    return paint;
}

/** Resolves extrusion height/base: string → `["coalesce", ["get", field], fallback]` expression; number → direct value. */
function _resolveExtrusionValue(
    value: number | string | undefined,
    fallback: number
): number | unknown[] {
    if (typeof value === "string") return ["coalesce", ["get", value], fallback];
    if (typeof value === "number") return value;
    return fallback;
}

/** Converts a flat GeoLeaf style to MapLibre fill-extrusion paint properties. */
export function toFillExtrusionPaint(style: FlatStyle): FillExtrusionPaint {
    const paint: FillExtrusionPaint = {};
    if (style.fillExtrusionColor) paint["fill-extrusion-color"] = style.fillExtrusionColor;
    paint["fill-extrusion-opacity"] =
        typeof style.fillExtrusionOpacity === "number" ? style.fillExtrusionOpacity : 1.0;
    paint["fill-extrusion-height"] = _resolveExtrusionValue(style.fillExtrusionHeight, 0);
    paint["fill-extrusion-base"] = _resolveExtrusionValue(style.fillExtrusionBase, 0);
    _applyNativePaintOverrides(paint as Record<string, unknown>, style);
    return paint;
}

/**
 * Converts a flat GeoLeaf style to MapLibre paint for a casing line layer.
 * Casing = thicker line rendered behind the main line for outline effect.
 */
export function toCasingPaint(casing: CasingConfig, mainWeight: number): LinePaint {
    const paint: LinePaint = {};
    paint["line-color"] = casing.color || "#000000";
    // Casing = main stroke + configurable border on each side
    paint["line-width"] = mainWeight + (casing.widthPx ?? 1) * 2;
    if (typeof casing.opacity === "number") paint["line-opacity"] = casing.opacity;
    const dash = parseDashArray(casing.dashArray);
    if (dash) paint["line-dasharray"] = dash;
    return paint;
}

// ─── Hatch pattern collection ────────────────────────────────────────────────

/**
 * Collects unique hatch patterns from a default style and optional styleRules.
 * Returns `{ patternId, hatchConfig }` pairs to register on the map.
 */
export function collectHatchPatterns(
    defaultStyle: FlatStyle,
    styleRules: GeoJSONStyleRule[] | undefined,
    layerId: string
): { patternId: string; hatchConfig: HatchConfig }[] {
    const patterns: Map<string, HatchConfig> = new Map();

    const defaultHatch = defaultStyle.hatch as HatchConfig | undefined;
    if (defaultHatch?.enabled) {
        patterns.set(buildHatchPatternId(layerId, defaultHatch), defaultHatch);
    }

    if (styleRules?.length) {
        for (const rule of styleRules) {
            if (!rule.style) continue;
            const ruleFlat = normalizeToFlat(rule.style as Record<string, unknown>);
            const h = ruleFlat.hatch as HatchConfig | undefined;
            if (h?.enabled) {
                patterns.set(buildHatchPatternId(layerId, h), h);
            }
        }
    }

    return [...patterns.entries()].map(([patternId, hatchConfig]) => ({ patternId, hatchConfig }));
}

// ─── Data-driven style expressions ──────────────────────────────────────────

/** Comparison operators (==, !=, >, >=, <, <=) → MapLibre expression, or null if unhandled. */
function _comparisonExpression(
    operator: string,
    getter: unknown[],
    value: unknown
): unknown[] | null {
    switch (operator) {
        case "==":
        case "===":
        case "eq":
            return ["==", getter, value];

        case "!=":
        case "!==":
        case "neq":
            return ["!=", getter, value];

        case ">":
            return [">", getter, value];
        case ">=":
            return [">=", getter, value];
        case "<":
            return ["<", getter, value];
        case "<=":
            return ["<=", getter, value];

        default:
            return null;
    }
}

/** String/array operators (contains, startsWith, endsWith, in, notIn, between) → expression, or null. */
function _stringArrayExpression(
    operator: string,
    getter: unknown[],
    value: unknown
): unknown[] | null {
    switch (operator) {
        case "contains": {
            const lowerVal = String(value).toLowerCase();
            // MapLibre: check if lowercase string contains the substring
            return ["in", lowerVal, ["downcase", ["to-string", getter]]];
        }

        case "startsWith": {
            const lowerVal = String(value).toLowerCase();
            const len = lowerVal.length;
            return ["==", ["slice", ["downcase", ["to-string", getter]], 0, len], lowerVal];
        }

        case "endsWith": {
            const lowerVal = String(value).toLowerCase();
            const len = lowerVal.length;
            return [
                "==",
                [
                    "slice",
                    ["downcase", ["to-string", getter]],
                    ["-", ["length", ["to-string", getter]], len],
                ],
                lowerVal,
            ];
        }

        case "in": {
            if (!Array.isArray(value)) return null;
            return ["in", getter, ["literal", value]];
        }

        case "notIn": {
            if (!Array.isArray(value)) return null;
            return ["!", ["in", getter, ["literal", value]]];
        }

        case "between": {
            if (!Array.isArray(value) || value.length !== 2) return null;
            return ["all", [">=", getter, value[0]], ["<=", getter, value[1]]];
        }

        default:
            return null;
    }
}

/**
 * Converts a single GeoLeaf style condition to a MapLibre filter expression.
 *
 * @param condition - `{ field, operator, value }` or `{ all: [...] }`
 * @returns MapLibre expression array, e.g. `["==", ["get", "type"], "park"]`
 */
export function conditionToExpression(condition: GeoJSONStyleRuleCondition): unknown[] | null {
    if (condition.all && Array.isArray(condition.all)) {
        const subs = condition.all
            .map((c) => conditionToExpression(c))
            .filter((e): e is unknown[] => e !== null);
        if (subs.length === 0) return null;
        if (subs.length === 1) return subs[0] ?? null;
        return ["all", ...subs];
    }

    const { field, operator, value } = condition;
    if (!field || !operator) return null;

    // Strip "properties." prefix — MapLibre ["get"] operates implicitly on feature.properties.
    // The rule is shared with the load-time field diagnostic, so the two judge the same key.
    const getter: unknown[] = ["get", styleRuleFieldKey(field)];

    return (
        _comparisonExpression(operator, getter, value) ??
        _stringArrayExpression(operator, getter, value)
    );
}

/** Strips the `"extends": "base"` marker from a style object before normalization. */
function _resolveRuleStyle(style: Record<string, unknown>): Record<string, unknown> {
    if (style.extends !== "base") return style;
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(style)) {
        if (key !== "extends" && !isUnsafeKey(key)) {
            result[key] = style[key];
        }
    }
    return result;
}

/**
 * Collects all paint keys and builds static or case-expression values per key. A key the
 * engine takes once per layer keeps its default value when the rules vary it, and is pushed
 * to `ignored`: a `case` on it would get the whole layer refused.
 */
function _buildPaintFromRules(
    basePaint: Record<string, unknown>,
    ruleEntries: { expression: unknown[]; paint: Record<string, unknown> }[],
    ignored: string[]
): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    const allKeys = new Set<string>(Object.keys(basePaint));
    for (const entry of ruleEntries) {
        for (const k of Object.keys(entry.paint)) allKeys.add(k);
    }
    for (const key of allKeys) {
        // `allKeys` is built from the keys of `basePaint` and of every rule's `paint`,
        // both of which come from style JSON. The three sibling sinks in this file
        // were guarded; this one was not — the two writes below are dynamic
        // and would otherwise accept `__proto__` straight from a style rule.
        if (isUnsafeKey(key)) continue;
        const defaultVal = basePaint[key];
        const varies = ruleEntries.some(
            (e) => e.paint[key] !== undefined && !_samePaintValue(e.paint[key], defaultVal)
        );
        if (!varies || LAYER_CONSTANT_PAINT_KEYS.has(key)) {
            if (varies) ignored.push(key);
            if (defaultVal !== undefined) result[key] = defaultVal;
            continue;
        }
        result[key] = _buildCaseExpr(key, ruleEntries, defaultVal);
    }
    return result;
}

/**
 * Two paint values are the same when they are equal, or are arrays of the same content: an
 * expression rebuilt for each rule (`["coalesce", ["get", "hauteur"], 0]`) is a new array each
 * time, and compared by reference it made the key "vary" — wrapped in a `literal` by the case,
 * the height of an extruded layer with rules became an array, not a number.
 */
function _samePaintValue(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    return Array.isArray(a) && Array.isArray(b) && JSON.stringify(a) === JSON.stringify(b);
}

/** Builds a `["case", cond, val, ..., default]` expression for one paint key. */
function _buildCaseExpr(
    key: string,
    ruleEntries: { expression: unknown[]; paint: Record<string, unknown> }[],
    defaultVal: unknown
): unknown[] {
    const caseExpr: unknown[] = ["case"];
    for (const entry of ruleEntries) {
        const v = entry.paint[key];
        if (v !== undefined) caseExpr.push(entry.expression, Array.isArray(v) ? ["literal", v] : v);
    }
    const fallback = defaultVal ?? _getPaintDefault(key);
    caseExpr.push(Array.isArray(fallback) ? ["literal", fallback] : fallback);
    return caseExpr;
}

/**
 * Converts GeoLeaf `styleRules` + `defaultStyle` to MapLibre data-driven
 * paint expressions.
 *
 * For each paint property that varies across rules, builds a
 * `["case", cond1, val1, cond2, val2, ..., defaultVal]` expression — except for a property
 * the engine takes once per layer (`cornerRadius`): the default style's value is kept, the
 * rules' values are ignored, and a warning names the layer.
 *
 * If `defaultStyle.expressionPaint` is set, those native MapLibre paint
 * properties are injected last, overriding any GeoLeaf-derived or
 * case-expression values for the same keys.
 *
 * @param styleRules - Array of `{ when, style }` rules from the profile
 * @param defaultStyle - Default style (flat) applied when no rule matches
 * @param geometryType - Target geometry type ('fill' | 'line' | 'circle' | 'fill-extrusion')
 * @param layerId - Layer the paint is built for; used to resolve per-layer style overrides.
 *   Omitted, only the profile-level defaults apply.
 * @returns Paint object with expression values where needed
 */
export function styleRulesToPaint(
    styleRules: GeoJSONStyleRule[],
    defaultStyle: FlatStyle,
    geometryType: "fill" | "line" | "circle" | "fill-extrusion",
    layerId?: string
): Record<string, unknown> {
    if (!styleRules || styleRules.length === 0) {
        return _getBasePaint(defaultStyle, geometryType, layerId);
    }

    // Collect all paint property keys that appear in any rule
    const basePaint = _getBasePaint(defaultStyle, geometryType, layerId);
    const ruleEntries: { expression: unknown[]; paint: Record<string, unknown> }[] = [];

    for (const rule of styleRules) {
        if (!rule.when || !rule.style) continue;
        const expr = conditionToExpression(rule.when);
        if (!expr) continue;
        // _resolveRuleStyle strips the "extends": "base" marker; the merge below
        // provides full inheritance from defaultStyle, so the marker is only syntactic.
        const ruleFlat = normalizeToFlat(_resolveRuleStyle(rule.style as Record<string, unknown>));
        const mergedFlat: FlatStyle = { ...defaultStyle, ...ruleFlat };
        ruleEntries.push({
            expression: expr,
            paint: _getBasePaint(mergedFlat, geometryType, layerId),
        });
    }

    if (ruleEntries.length === 0) return basePaint;

    const ignored: string[] = [];
    const result = _buildPaintFromRules(basePaint, ruleEntries, ignored);
    if (ignored.length > 0) {
        Log.warn(
            "[GeoLeaf.Style] a style rule cannot vary a value the map takes once per layer; the default style's is kept:",
            layerId ?? "(layer)",
            ignored.join(", ")
        );
    }

    // Apply expressionPaint from default style as final overrides — bypass case builder,
    // keys are validated to prevent prototype pollution. (style.paint is already merged
    // into basePaint and each rule's paint via _getBasePaint → to*Paint.)
    if (defaultStyle.expressionPaint) {
        _mergeNativePaint(result, defaultStyle.expressionPaint);
    }

    return result;
}

// ─── Private helpers ─────────────────────────────────────────────────────────

/** Returns the base (static) paint for a geometry type. */
function _getBasePaint(
    style: FlatStyle,
    geometryType: "fill" | "line" | "circle" | "fill-extrusion",
    layerId?: string
): Record<string, unknown> {
    switch (geometryType) {
        case "fill":
            return toFillPaint(style, layerId) as Record<string, unknown>;
        case "fill-extrusion":
            return toFillExtrusionPaint(style) as Record<string, unknown>;
        case "line":
            return toLinePaint(style) as Record<string, unknown>;
        case "circle":
            return toCirclePaint(style) as Record<string, unknown>;
    }
}

/** Returns a sensible paint default for a given MapLibre property key. */
function _getPaintDefault(key: string): unknown {
    switch (key) {
        case "fill-color":
        case "line-color":
        case "circle-color":
        case "circle-stroke-color":
        case "fill-outline-color":
            return DEFAULT_FEATURE_COLOR;
        case "fill-extrusion-color":
            return DEFAULT_FEATURE_COLOR;
        case "fill-opacity":
        case "line-opacity":
        case "circle-opacity":
        case "fill-extrusion-opacity":
            return 1;
        case "line-width":
        case "circle-stroke-width":
            return 1;
        case "circle-radius":
            return 6;
        case "fill-pattern":
            return "";
        case "fill-extrusion-height":
        case "fill-extrusion-base":
            return 0;
        case "line-dasharray":
            return [1, 0];
        default:
            return 0;
    }
}

// ─── Cluster paint converter ─────────────────────────────────────────────────

/** Points to CSS pixels, as the labels convert theirs. */
const PT_TO_PX = 96 / 72;

/**
 * A value by number of points: the constant itself when it is the same on every step — the
 * engine refuses a `step` expression without a threshold —, else a `step` on `point_count`.
 */
function _byPointCount<T>(steps: readonly ClusterStep[], valueOf: (step: ClusterStep) => T) {
    const values = steps.map(valueOf);
    if (values.every((v) => v === values[0])) return values[0];
    return [
        "step",
        ["get", "point_count"],
        values[0],
        ...steps.slice(1).flatMap((step) => [step.from, valueOf(step)]),
    ];
}

/**
 * A cluster style → the MapLibre `circle` paint of the clusters.
 *
 * @param style - The complete style. A radius is that of the disc: the outline adds its own
 *   width around it.
 * @returns The paint. A step without a `color` of its own takes the style's.
 * @example
 * toClusterCirclePaint(defaultClusterStyle())["circle-radius"];
 * // → ["step", ["get", "point_count"], 18, 100, 24, 750, 32]
 */
export function toClusterCirclePaint(style: ResolvedClusterStyle): CirclePaint {
    return {
        "circle-color": _byPointCount(style.steps, (s) => s.fillColor),
        "circle-radius": _byPointCount(style.steps, (s) => s.radius),
        "circle-opacity": style.fillOpacity,
        "circle-blur": style.blur,
        "circle-stroke-width": style.weight,
        "circle-stroke-color": _byPointCount(style.steps, (s) => s.color ?? style.color),
        "circle-stroke-opacity": style.opacity,
    } as CirclePaint;
}

/**
 * The `label` of a cluster style → the MapLibre size, colour and halo of the number. The font is
 * not a key: it comes from the basemap's glyph server.
 *
 * @param label - The complete label style.
 * @returns The layout and paint entries of the number's symbol layer.
 */
export function toClusterLabelLook(label: ResolvedClusterStyle["label"]): {
    layout: Record<string, unknown>;
    paint: Record<string, unknown>;
} {
    const { enabled, color, sizePx } = label.buffer;
    return {
        layout: { "text-size": Math.round(label.font.sizePt * PT_TO_PX) },
        paint: {
            "text-color": label.color,
            ...(enabled && { "text-halo-color": color, "text-halo-width": sizePx }),
        },
    };
}

// ─── Proportional symbols ────────────────────────────────────────────────────

/**
 * The value a proportional circle is sized by: the field as a number — a numeric string
 * included — or 0 when it is absent or not a number.
 */
function _proportionalValue(field: string): unknown[] {
    return ["to-number", ["get", field], 0];
}

/** The radius of one circle when the largest is `maxRadius` pixels wide. */
function _radiusFor(p: ResolvedProportional, maxRadius: number): unknown[] {
    const value = ["max", 0, _proportionalValue(p.field)];
    return ["max", p.minRadius ?? 0, ["*", maxRadius, ["sqrt", ["/", value, p.maxValue]]]];
}

/**
 * The `circle-radius` expression: one radius at every zoom, or — with `radiusByZoom` — one per
 * step, interpolated linearly on the zoom and held beyond the first and the last step. The zoom
 * must head the expression for MapLibre to read it, so each step carries its own data part.
 */
function _proportionalRadius(p: ResolvedProportional): unknown[] {
    const steps = p.radiusByZoom;
    if (!steps || steps.length === 0) return _radiusFor(p, p.maxRadius);
    return [
        "interpolate",
        ["linear"],
        ["zoom"],
        ...steps.flatMap((s) => [s.zoom, _radiusFor(p, s.maxRadius)]),
    ];
}

/**
 * Paint of a layer of proportional circles: the AREA of each circle is proportional to the
 * feature's value, so the radius is `maxRadius × √(value / maxValue)`, never under `minRadius`.
 * A value above `maxValue` draws a circle larger than `maxRadius`: it is not clamped, since a
 * clamped circle would tell a smaller value than the data holds. With `radiusByZoom`, the
 * largest radius follows the zoom (interpolated between its steps) instead of `maxRadius`.
 *
 * @param p - The resolved `proportional` block.
 * @returns The MapLibre `circle` paint.
 * @example
 * proportionalCirclePaint({ field: "pop", maxRadius: 30, maxValue: 1e6 })["circle-radius"];
 * // → ["max", 0, ["*", 30, ["sqrt", ["/", ["max", 0, ["to-number", ["get", "pop"], 0]], 1000000]]]]
 */
export function proportionalCirclePaint(p: ResolvedProportional): CirclePaint {
    return {
        "circle-radius": _proportionalRadius(p),
        "circle-color": p.fillColor ?? PROPORTIONAL_DEFAULT_FILL,
        "circle-opacity": p.fillOpacity ?? 0.6,
        "circle-stroke-color": p.strokeColor ?? "#ffffff",
        "circle-stroke-width": p.strokeWidth ?? 1,
    } as CirclePaint;
}

/**
 * Layout of a layer of proportional circles: the smaller circles are drawn over the larger
 * ones — the engine draws a higher sort key on top — so no circle hides another whole.
 *
 * @param p - The resolved `proportional` block.
 * @returns The MapLibre `circle` layout entries.
 * @example
 * proportionalCircleLayout({ field: "pop", maxRadius: 30, maxValue: 1e6 });
 * // → { "circle-sort-key": ["-", 0, ["to-number", ["get", "pop"], 0]] }
 */
export function proportionalCircleLayout(p: ResolvedProportional): Record<string, unknown> {
    return { "circle-sort-key": ["-", 0, _proportionalValue(p.field)] };
}

/**
 * Filter of a layer of proportional circles: only the features whose value is a positive
 * number draw a circle — a missing value is not a zero.
 *
 * @param p - The resolved `proportional` block.
 * @returns The MapLibre filter expression.
 * @example
 * proportionalCircleFilter({ field: "pop", maxRadius: 30, maxValue: 1e6 });
 * // → [">", ["to-number", ["get", "pop"], 0], 0]
 */
export function proportionalCircleFilter(p: ResolvedProportional): unknown[] {
    return [">", _proportionalValue(p.field), 0];
}
