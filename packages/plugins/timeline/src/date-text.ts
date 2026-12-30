/*!
 * @geoleaf-plugins/timeline — Dates in words
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A step of the axis as the reader's language writes it, at the precision it was declared with.
 */

import { getActiveLang, tLabel } from "@geoleaf/host-runtime";
import type { AxisStep } from "./axis.js";
import type { Precision } from "./time-value.js";

type Width = "long" | "short";

function options(precision: Precision, width: Width): Intl.DateTimeFormatOptions {
    const month = width === "long" ? "long" : "short";
    const day = { year: "numeric", month, day: "numeric" } as const;
    const byPrecision: Record<Precision, Intl.DateTimeFormatOptions> = {
        year: { year: "numeric" },
        month: { year: "numeric", month },
        day,
        minute: { ...day, hour: "2-digit", minute: "2-digit" },
        second: { ...day, hour: "2-digit", minute: "2-digit", second: "2-digit" },
    };
    return byPrecision[precision];
}

const formats = new Map<string, Intl.DateTimeFormat>();

/**
 * Writes the date of a step.
 *
 * @param step - The step.
 * @param width - `long` for the date shown, `short` for the marks of the axis.
 * @returns The date, in the language of the interface, in UTC like the axis.
 */
export function dateText(step: AxisStep, width: Width = "long"): string {
    const { unit, start } = step;
    if (unit === "quarter" || unit === "semester") {
        const months = unit === "quarter" ? 3 : 6;
        const date = new Date(start);
        return tLabel(`timeline.at.${unit}`)
            .replace("{0}", String(Math.floor(date.getUTCMonth() / months) + 1))
            .replace("{1}", String(date.getUTCFullYear()));
    }
    // « Week of 1 January 2001 » would not hold on a phone: the month is shortened.
    const text = instantText(step, unit === "week" ? "short" : width);
    return unit === "week" && width === "long"
        ? tLabel("timeline.at.week").replace("{0}", text)
        : text;
}

function instantText(step: AxisStep, width: Width): string {
    const key = `${getActiveLang()}|${step.precision}|${width}`;
    let format = formats.get(key);
    if (!format) {
        format = new Intl.DateTimeFormat(getActiveLang(), {
            ...options(step.precision, width),
            timeZone: "UTC",
        });
        formats.set(key, format);
    }
    return format.format(step.start);
}
