/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Class bounds → ordinary style rules, so that a graduated style is drawn and put in the legend
 * by what `styleRules` already does — nothing of the style conversion is rewritten.
 *
 * 🛑 THE "NO DATA" RULE COMES FIRST, AND THAT IS NOT COSMETIC. Rules become one MapLibre
 * `case` expression; a `between` rule compares the field with `>=` and `<=`, and on a feature
 * without the value that comparison is an evaluation ERROR, not a `false` — the whole `case`
 * then falls back to the engine's default colour (black fill), skipping every later branch. The
 * equality test on `null` cannot fail, so placed first it catches those features before any
 * comparison runs. Its legend `order` puts it last all the same.
 */

import type { ClassesDeclaration } from "../../contracts/join.contract.js";
import { getActiveLang, getLabel } from "../../utils/i18n/i18n.js";
import { NO_DATA_COLOR } from "../../utils/constants/constants.js";
import type { ClassBreaks } from "./class-breaks.js";

/** A graduated style, resolved: its rules and the legend title naming its method. */
export interface ResolvedClasses {
    /** Style rules as `styleRules` reads them: the no-data rule first, then one per class. */
    rules: {
        when: { field: string; operator: "==" | "between"; value: null | [number, number] };
        style: { fillColor: string };
        legend: { label: string; order: number };
    }[];
    /** « Quantiles, 5 classes » — the method changes what the map says, so the legend says it. */
    title: string;
    /** The bounds, or `null` when no feature had a value. */
    breaks: ClassBreaks | null;
}

const _HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function _rgb(hex: string): [number, number, number] {
    const digits = hex.slice(1);
    const full =
        digits.length === 3
            ? digits
                  .split("")
                  .map((d) => d + d)
                  .join("")
            : digits;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

function _hex(rgb: readonly number[]): string {
    return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * The colours of `count` classes: the declared ones when there are exactly as many, else an
 * even interpolation through the declared stops.
 *
 * @param stops - Hex colours, two or more (a single one paints every class).
 * @param count - Classes to paint.
 * @returns One hex colour per class.
 * @throws {TypeError} When a colour is not a hex colour.
 */
function classColors(stops: readonly string[], count: number): string[] {
    for (const s of stops) if (!_HEX.test(s)) throw new TypeError(`Not a hex colour: ${s}`);
    if (stops.length === count) return [...stops];
    if (stops.length === 1 || count === 1) return new Array<string>(count).fill(stops[0] ?? "");
    const rgbs = stops.map(_rgb);
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
        const t = (i / (count - 1)) * (rgbs.length - 1);
        const lo = Math.min(Math.floor(t), rgbs.length - 2);
        const f = t - lo;
        const a = rgbs[lo] ?? [0, 0, 0];
        const b = rgbs[lo + 1] ?? a;
        out.push(_hex(a.map((c, k) => c + ((b[k] ?? c) - c) * f)));
    }
    return out;
}

function _decimals(decl: ClassesDeclaration, breaks: readonly number[]): number {
    const d = decl.decimals;
    if (typeof d === "number" && Number.isInteger(d) && d >= 0 && d <= 6) return d;
    return breaks.every(Number.isInteger) ? 0 : 2;
}

/**
 * The legend title of a graduated style, in the active language.
 *
 * @param method - The classification method.
 * @param count - Classes drawn.
 * @returns E.g. « Quantiles, 5 classes », « Quantiles, 1 classe » for a single class, or an
 *   empty text when no value was classified: « 0 classes » would name a method that drew nothing.
 */
function classesTitle(method: ClassesDeclaration["method"], count: number): string {
    if (count === 0) return "";
    // A single class reads « 1 classe », not « 1 classes »: one key per form, as the filter
    // panel's `match_count_one`.
    return count === 1
        ? getLabel(`legend.classes.${method}_one`)
        : getLabel(`legend.classes.${method}`, String(count));
}

/**
 * Builds the style rules of a graduated style: the "no data" rule first, then one `between`
 * rule per class, labelled with its bounds in the active language.
 *
 * @param decl - The style's `classes` block.
 * @param breaks - Bounds computed on the layer's values, or `null` when none had a value.
 * @returns The rules, and the legend title naming the method.
 * @example
 * const breaks = computeClasses(values, "quantile", 5);
 * buildClassRules({ field: "rate", method: "quantile", count: 5, colors: ["#fee", "#900"] }, breaks);
 */
export function buildClassRules(
    decl: ClassesDeclaration,
    breaks: ClassBreaks | null
): ResolvedClasses {
    const bounds = breaks?.breaks ?? [];
    const classCount = Math.max(bounds.length - 1, 0);
    const colors = classCount > 0 ? classColors(decl.colors, classCount) : [];
    const noData = decl.noDataColor ?? NO_DATA_COLOR;
    if (!_HEX.test(noData)) throw new TypeError(`Not a hex colour: ${noData}`);
    const digits = _decimals(decl, bounds);
    const format = new Intl.NumberFormat(getActiveLang(), {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    });
    const rules: ResolvedClasses["rules"] = [
        {
            when: { field: decl.field, operator: "==", value: null },
            style: { fillColor: noData },
            legend: { label: getLabel("legend.classes.no_data"), order: classCount + 1 },
        },
    ];
    for (let i = 0; i < classCount; i++) {
        const lo = bounds[i] ?? 0;
        const hi = bounds[i + 1] ?? lo;
        rules.push({
            when: { field: decl.field, operator: "between", value: [lo, hi] },
            style: { fillColor: colors[i] ?? noData },
            legend: { label: `${format.format(lo)} – ${format.format(hi)}`, order: i + 1 },
        });
    }
    return { rules, title: classesTitle(decl.method, classCount), breaks };
}
