/*!
 * @geoleaf-plugins/timeline — Config reader
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Single door onto the plugin's branch of the profile, `modules.timeline`: every other module
 * reads its settings through here. The dates are not here — each layer declares its own.
 */

import { coreConfigGet } from "@geoleaf/host-runtime";
import { fromNow } from "./host.js";

const DEFAULTS = {
    enabled: true,
    initialDate: "first",
    step: null,
    start: null,
    end: null,
    showSettings: false,
    showNow: true,
    stepSeconds: 2,
    fadeSeconds: 0.5,
    maxWaitSeconds: 10,
    loop: false,
} as const;

/**
 * The plugin's configuration, as read from `modules.timeline` in the active profile.
 *
 * ⚠️ This interface is the ORACLE of the plugin's README: `check-plugin-readme-config.cjs`
 * requires every member here to be documented there.
 */
export interface PluginConfig {
    /** Draws the dated layers at one date and shows the bar. `false`: they are drawn whole. */
    enabled: boolean;
    /** The date shown first: `first`, `last`, or a date, which may be written from now (`now`). */
    initialDate: string | number;
    /** A regular step for the axis (`P1Y`, `P6M`, `P3M`, `P1M`, `P1W`, `P1D`, `PT6H`). `null`: one stop per date met. */
    step: string | null;
    /** The first date of the axis, which may be written from now (`now-P7D`). `null`: that of the data. */
    start: string | number | null;
    /** The last date of the axis, included. `null`: that of the data. */
    end: string | number | null;
    /** Lets a visitor change the scale and the bounds, by a button of the bar. */
    showSettings: boolean;
    /** Marks the present on the axis, and says « forecast » on a later date, when the axis holds one. */
    showNow: boolean;
    /** Seconds spent on a date while playing at ×1. */
    stepSeconds: number;
    /** Seconds a cross-fade lasts. `0`: none. */
    fadeSeconds: number;
    /** Seconds a slow source is waited for before the timeline goes on without it. */
    maxWaitSeconds: number;
    /** Starts again from the first date after the last, until the visitor presses the loop button. */
    loop: boolean;
}

/** A number within bounds, or the default when it is not one. */
function within(value: unknown, min: number, max: number, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value)
        ? Math.min(max, Math.max(min, value))
        : fallback;
}

/** A date as written, one from now as the date it stands for, or the default when it cannot be one. */
function written<T>(declared: unknown, fallback: T): string | number | T {
    const value = fromNow(declared);
    return typeof value === "string" || typeof value === "number" ? value : fallback;
}

/**
 * Reads the configuration, over the built-in defaults. A value out of range is brought back into
 * it; one of the wrong type falls back on its default.
 *
 * @returns The configuration.
 */
export function getPluginConfig(): PluginConfig {
    const raw = coreConfigGet<Partial<Record<keyof PluginConfig, unknown>>>("modules.timeline", {});
    const { step } = raw;
    return {
        enabled: raw.enabled !== false,
        initialDate: written(raw.initialDate, DEFAULTS.initialDate),
        step: typeof step === "string" ? step : DEFAULTS.step,
        start: written(raw.start, DEFAULTS.start),
        end: written(raw.end, DEFAULTS.end),
        showSettings: raw.showSettings === true,
        showNow: raw.showNow !== false,
        stepSeconds: within(raw.stepSeconds, 0.5, 60, DEFAULTS.stepSeconds),
        fadeSeconds: within(raw.fadeSeconds, 0, 5, DEFAULTS.fadeSeconds),
        maxWaitSeconds: within(raw.maxWaitSeconds, 1, 60, DEFAULTS.maxWaitSeconds),
        loop: raw.loop === true,
    };
}
