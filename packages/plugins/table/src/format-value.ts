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
import { _str } from "./feature-id.js";

/** An ISO date without a time, known to the day, to the month or to the year. */
const NO_TIME = /^\d{4}(-\d\d)?(-\d\d)?$/;

/**
 * How much of a date a value says, as the core's feature sheets read it (`formatDate`,
 * `feature-info/render/widget-dispatch.ts`): the value decides, not the column. The time is shown
 * when it carries one; a midnight without a time zone is what a source writes for a day whose time
 * it does not know. A date without a time names a day, not an instant: the engine reads it as
 * midnight UTC, so it is shown in UTC too — in local time it read as the day before west of
 * Greenwich.
 */
function dateFormatOf(value: unknown): Intl.DateTimeFormatOptions {
    const text = typeof value === "string" ? value.trim() : "";
    if (NO_TIME.test(text)) {
        return {
            timeZone: "UTC",
            year: text[8] ? undefined : "numeric",
            month: text[8] || !text[5] ? undefined : "long",
        };
    }
    return text && (!/\d[T ]\d+:\d/.test(text) || /[T ]00:00[:0.]*$/.test(text))
        ? {}
        : { hour: "2-digit", minute: "2-digit" };
}

/** The text of a cell: a list as its items, separated by commas; anything else as it is written. */
function listText(value: unknown): string {
    return Array.isArray(value) ? value.map(_str).join(",") : _str(value);
}

/** The text of a date cell; `text`, the value as it is written, when it names no date. */
function dateText(value: unknown, text: string): string {
    const date = value instanceof Date ? value : new Date(typeof value === "number" ? value : text);
    if (isNaN(date.getTime())) return text;
    return date.toLocaleDateString(getActiveLang(), dateFormatOf(value));
}

/**
 * Formats a value according to its column type. A `date` is shown in the profile's language, with
 * its time when it carries one, in the reader's time zone; one given without a time is shown as
 * the day, the month or the year it names, whatever that time zone.
 * @param {*} value - Value to format
 * @param {string} type - Data type (string, number, date)
 * @returns {string}
 */
export function formatValue(value: unknown, type: string | undefined): string {
    if (value == null || value === "") return "—";
    const text = value instanceof Date ? String(value) : listText(value);
    // Locale comes from the PROFILE, not from a hard-coded "fr-FR". These are data cells: a quantity or a date shown to an English user
    // must read in English. That is the opposite call from the SCALE DENOMINATOR of
    // `scale-control`/`plugin-print`, which settled on a locale-independent space —
    // there, `1:250.000` would read as a decimal. Different field, different answer.
    if (type === "number") {
        const num = Number(typeof value === "object" ? text : value);
        if (isNaN(num)) return text;
        return num.toLocaleString(getActiveLang());
    }
    return type === "date" ? dateText(value, text) : text;
}
