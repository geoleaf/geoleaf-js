/*!
 * @geoleaf-plugins/elevation-profile — Figures in words
 *
 * Distances, altitudes, slopes and durations, written the way the active language writes them.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getActiveLang, tLabel } from "@geoleaf/host-runtime";

/** Building a formatter is slow, and the cursor writes three figures at each move. */
const formatters = new Map<string, Intl.NumberFormat>();

function format(value: number, options: Intl.NumberFormatOptions): string {
    const lang = getActiveLang();
    const key = `${lang} ${JSON.stringify(options)}`;
    let formatter = formatters.get(key);
    if (!formatter) {
        formatter = new Intl.NumberFormat(lang, options);
        formatters.set(key, formatter);
    }
    return formatter.format(value);
}

/**
 * A distance: metres under one kilometre, kilometres above.
 *
 * @param metres The distance.
 * @param decimals Decimals kept on kilometres.
 * @returns For instance « 850 m », « 12,4 km ».
 */
export function distanceText(metres: number, decimals = 1): string {
    return Math.round(metres) < 1000
        ? format(metres, { style: "unit", unit: "meter", maximumFractionDigits: 0 })
        : format(metres / 1000, {
              style: "unit",
              unit: "kilometer",
              maximumFractionDigits: decimals,
          });
}

/**
 * An altitude or a climb, to the metre.
 *
 * @param metres The value.
 * @returns For instance « 2 352 m ».
 */
export function metresText(metres: number): string {
    return format(metres, { style: "unit", unit: "meter", maximumFractionDigits: 0 });
}

/**
 * A slope, with its sign.
 *
 * @param percent The slope, in PERCENT.
 * @returns For instance « +12 % », « -8 % », « 0 % ».
 */
export function slopeText(percent: number): string {
    return format(percent / 100, {
        style: "percent",
        maximumFractionDigits: 0,
        signDisplay: "exceptZero",
    });
}

/**
 * A walking time, to five minutes — to the minute under ten.
 *
 * @param seconds The duration.
 * @returns For instance « 2 h 35 min ».
 */
export function durationText(seconds: number): string {
    const exact = seconds / 60;
    const minutes = exact < 10 ? Math.max(1, Math.round(exact)) : Math.round(exact / 5) * 5;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    const part = (value: number, unit: string): string =>
        format(value, { style: "unit", unit, unitDisplay: "short" });
    if (hours === 0) return part(minutes, "minute");
    return rest === 0 ? part(hours, "hour") : `${part(hours, "hour")} ${part(rest, "minute")}`;
}

/**
 * A sentence of the dictionary, its `{0}`, `{1}`… filled in.
 *
 * @param key The key.
 * @param values What goes in each place.
 * @returns The sentence.
 */
export function phrase(key: string, ...values: readonly string[]): string {
    return tLabel(key).replace(/\{(\d)\}/g, (whole, i: string) => values[Number(i)] ?? whole);
}
