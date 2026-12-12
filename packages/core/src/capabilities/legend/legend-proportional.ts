/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The legend of proportional symbols: nested circles, each drawn at the radius the map gives its
 * value, so the reader compares a circle of the map with the circles of the legend.
 *
 * Three values, rounded down to 1, 2 or 5 times a power of ten so they read at a glance: the
 * largest round value up to the scale's maximum, then about a quarter and a sixteenth of it —
 * a half and a quarter of the radius, since the AREA follows the value.
 */

import type { ResolvedProportional } from "../../contracts/map-adapter.types.js";
import { PROPORTIONAL_DEFAULT_FILL } from "../../utils/constants/constants.js";
import { getActiveLang, getLabel } from "../../utils/i18n/i18n.js";
import type { LegendItemData } from "./types.js";

/** One circle of the legend. */
interface ProportionalLegendCircle {
    /** The value it stands for. */
    value: number;
    /** Its radius, in pixels — the one the map draws for that value. */
    radius: number;
    /** The value, formatted in the active language. */
    label: string;
}

/** Ratios of the legend's values to the largest one: a half and a quarter of its radius. */
const _RATIOS = [1, 1 / 4, 1 / 16] as const;

/**
 * The largest value not above `value` written 1, 2 or 5 times a power of ten.
 *
 * @param value - A positive number.
 * @returns The round value — 2 611 000 gives 2 000 000, 0.37 gives 0.2 — or `value` itself
 *   when it is not a positive finite number.
 */
function roundDown(value: number): number {
    if (!Number.isFinite(value) || value <= 0) return value;
    const power = 10 ** Math.floor(Math.log10(value));
    const mantissa = value / power;
    // `value / power` may land a hair under the integer it should be (1e-16 off).
    const step = [5, 2, 1].find((s) => mantissa >= s - 1e-9) ?? 1;
    return step * power;
}

/**
 * The circles of a proportional legend, largest first. Their values never round alike: a ratio
 * of 4 between two of them is wider than any gap between 1, 2 and 5.
 *
 * @param p - The resolved `proportional` block.
 * @returns Up to three circles — for a scale up to 2 611 000: 2 000 000, 500 000, 100 000.
 */
function proportionalLegendCircles(p: ResolvedProportional): ProportionalLegendCircle[] {
    const format = new Intl.NumberFormat(getActiveLang(), { maximumFractionDigits: 6 });
    return _RATIOS
        .map((r) => roundDown(p.maxValue * r))
        .filter((v) => Number.isFinite(v) && v > 0)
        .map((value) => ({
            value,
            radius: Math.max(p.minRadius ?? 0, p.maxRadius * Math.sqrt(value / p.maxValue)),
            label: format.format(value),
        }));
}

/**
 * The legend section of proportional symbols: one item, whose symbol draws the nested circles
 * and whose label lists their values — what a screen reader reads, the drawing being hidden
 * from it.
 *
 * @param p - The resolved `proportional` block.
 * @returns The section, or `null` when no circle can be drawn.
 * @example
 * proportionalLegendSection({ field: "pop", maxRadius: 30, maxValue: 400 })?.items[0]?.label;
 * // → "200 · 100 · 20" (in English)
 */
export function proportionalLegendSection(
    p: ResolvedProportional
): { title: string; items: LegendItemData[] } | null {
    const circles = proportionalLegendCircles(p);
    if (circles.length === 0) return null;
    return {
        title: getLabel("legend.proportional.title", p.field),
        items: [
            {
                label: circles.map((c) => c.label).join(" · "),
                order: 0,
                symbol: {
                    type: "proportional",
                    circles,
                    fillColor: p.fillColor ?? PROPORTIONAL_DEFAULT_FILL,
                    fillOpacity: p.fillOpacity ?? 0.6,
                    color: p.strokeColor ?? "#ffffff",
                },
            },
        ],
    };
}
