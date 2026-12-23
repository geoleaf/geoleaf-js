/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table — Cell value formatting
 * Renders a raw property value as the string shown in a data cell, according to its
 * declared column type.
 *
 * Split out of `table-renderer-utils.ts` (STRUCT S8, N3).
 */

import { getActiveLang } from "@geoleaf/host-runtime";

/** An ISO date without a time: `2025-01-09`. */
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Formats a value according to its column type. A `date` is shown in the profile's language; one
 * given without a time is shown as the day it names, whatever the reader's time zone.
 * @param {*} value - Value to format
 * @param {string} type - Data type (string, number, date)
 * @returns {string}
 */
export function formatValue(value: unknown, type: string | undefined): string {
    if (value == null || value === "") return "—";
    // Locale comes from the PROFILE, not from a hard-coded "fr-FR" (CAPACITÉS B.26
    // remainder). These are data cells: a quantity or a date shown to an English user
    // must read in English. That is the opposite call from the SCALE DENOMINATOR of
    // `scale-control`/`plugin-print`, where B.26 settled on a locale-independent space —
    // there, `1:250.000` would read as a decimal. Different field, different answer.
    if (type === "number") {
        const num = Number(value);
        if (isNaN(num)) return String(value);
        return num.toLocaleString(getActiveLang());
    }
    if (type === "date") {
        const date = new Date(value as string | number | Date);
        if (isNaN(date.getTime())) return String(value);
        // A date without a time names a day, not an instant: the engine reads it as midnight
        // UTC, so it is shown in UTC too. In local time it read as the day before anywhere west
        // of Greenwich.
        const dayOnly = typeof value === "string" && DAY_ONLY.test(value.trim());
        return date.toLocaleDateString(getActiveLang(), dayOnly ? { timeZone: "UTC" } : undefined);
    }
    return String(value);
}
