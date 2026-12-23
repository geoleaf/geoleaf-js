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
 *
 * A block that declares `radiusByZoom` draws circles whose size follows the zoom: the legend
 * draws them at the map's zoom, and {@link rescaleProportionalLegend} redraws them at the end
 * of every zoom.
 */

import type { ResolvedProportional } from "../../contracts/map-adapter.types.js";
import { PROPORTIONAL_DEFAULT_FILL } from "../../utils/constants/constants.js";
import { getActiveLang, getLabel } from "../../utils/i18n/i18n.js";
import { maxRadiusAtZoom } from "../../utils/general/proportional-radius.js";
import type { LegendData, LegendItemData } from "./types.js";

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

/** The radius the map draws for `value` at `zoom`. */
function _radiusOf(p: ResolvedProportional, value: number, zoom: number | undefined): number {
    return Math.max(p.minRadius ?? 0, maxRadiusAtZoom(p, zoom) * Math.sqrt(value / p.maxValue));
}

/**
 * The circles of a proportional legend, largest first. Their values never round alike: a ratio
 * of 4 between two of them is wider than any gap between 1, 2 and 5.
 *
 * @param p - The resolved `proportional` block.
 * @param zoom - The map's zoom, read by a block that declares `radiusByZoom`.
 * @returns Up to three circles — for a scale up to 2 611 000: 2 000 000, 500 000, 100 000.
 */
function proportionalLegendCircles(
    p: ResolvedProportional,
    zoom: number | undefined
): ProportionalLegendCircle[] {
    const format = new Intl.NumberFormat(getActiveLang(), { maximumFractionDigits: 6 });
    return _RATIOS
        .map((r) => roundDown(p.maxValue * r))
        .filter((v) => Number.isFinite(v) && v > 0)
        .map((value) => ({
            value,
            radius: _radiusOf(p, value, zoom),
            label: format.format(value),
        }));
}

/**
 * The legend section of proportional symbols: one item, whose symbol draws the nested circles
 * and whose label lists their values — what a screen reader reads, the drawing being hidden
 * from it. Its title names the indicator: `indicator` when given, the field's name otherwise.
 *
 * @param p - The resolved `proportional` block.
 * @param zoom - The map's zoom, for a block that declares `radiusByZoom`; unknown, the circles
 *   are drawn at its first step.
 * @param indicator - The indicator's name, as a reader says it; the field's name when absent.
 * @returns The section, or `null` when no circle can be drawn.
 * @example
 * proportionalLegendSection({ field: "pop", maxRadius: 30, maxValue: 400 })?.items[0]?.label;
 * // → "200 · 100 · 20" (in English)
 */
export function proportionalLegendSection(
    p: ResolvedProportional,
    zoom?: number,
    indicator?: string
): { title: string; items: LegendItemData[] } | null {
    const circles = proportionalLegendCircles(p, zoom);
    if (circles.length === 0) return null;
    return {
        title: getLabel("legend.proportional.title", indicator || p.field),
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
                    // Only a scale that follows the zoom is kept: it is what the redraw reads.
                    ...(p.radiusByZoom?.length ? { zoomScale: p } : {}),
                },
            },
        ],
    };
}

/**
 * Redraws, at `zoom`, the circles of every proportional symbol of a legend whose scale follows
 * the zoom; the others are left alone.
 *
 * @param legendData - A layer's legend, changed in place.
 * @param zoom - The map's zoom.
 * @returns `true` when a circle changed size — the legend is then to be redrawn.
 * @example
 * if (rescaleProportionalLegend(layer.legendData, map.getZoom())) scheduleRebuild();
 */
export function rescaleProportionalLegend(legendData: LegendData, zoom: number): boolean {
    let changed = false;
    for (const section of legendData.sections) {
        for (const item of section.items) {
            const symbol = item.symbol as {
                type?: unknown;
                zoomScale?: ResolvedProportional;
                circles?: ProportionalLegendCircle[];
            };
            if (symbol.type !== "proportional" || !symbol.zoomScale || !symbol.circles) continue;
            const scale = symbol.zoomScale;
            symbol.circles = symbol.circles.map((c) => {
                const radius = _radiusOf(scale, c.value, zoom);
                if (radius !== c.radius) changed = true;
                return { ...c, radius };
            });
        }
    }
    return changed;
}
