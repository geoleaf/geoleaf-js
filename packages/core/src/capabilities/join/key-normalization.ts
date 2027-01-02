/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Key normalization of the attribute join — how a territory code from the table and the same
 * code on a feature are brought to one form before they are compared.
 *
 * The sources serve one code in many shapes: a spreadsheet drops leading zeros (`1001` for
 * `01001`), a statistics API prefixes a vintage or a level (`2025-COM-01001`), a fixed-width
 * export pads with spaces, a JSON source wraps a code in an array. Only the surrounding spaces
 * are removed implicitly; everything else is DECLARED by the profile, and literal:
 *
 * - no regular expression comes from a profile (a crafted pattern can freeze the tab);
 * - no heuristic guesses a fix from the data (a wrong guess would be invisible on the map).
 *
 * A key stays a STRING from end to end: `01001` never becomes the number `1001`.
 */

import type { KeyNormalization } from "../../contracts/join.contract.js";

/** The outcome for one raw key. */
type NormalizedKey =
    /** A usable key. */
    | { kind: "key"; key: string }
    /** A sentinel listed in `ignore` — never joined, counted apart. */
    | { kind: "ignored"; key: string }
    /** No usable key: absent, empty, or of a shape that is not a code. */
    | { kind: "none" };

const NONE: NormalizedKey = { kind: "none" };

/** Longest key a `padStart` may write, as the schema says: every row and every entity pays it. */
const MAX_PAD = 64;

function _toText(raw: unknown, unwrap: boolean): string | null {
    let value = raw;
    if (Array.isArray(value)) {
        if (!unwrap || value.length !== 1) return null;
        value = value[0];
    }
    if (typeof value === "string") return value;
    // A JSON source may serve a code as a number; it is written back as text, never padded
    // implicitly — `padStart` is the declared way to restore leading zeros.
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    return null;
}

function _stripPrefix(key: string, prefixes: readonly string[] | undefined): string {
    if (!prefixes) return key;
    for (const prefix of prefixes) {
        if (prefix && key.startsWith(prefix)) return key.slice(prefix.length);
    }
    return key;
}

/**
 * Normalizes one raw key, in this order: unwrap, trim, `stripPrefix`, `case`, `padStart`. A
 * sentinel matches `ignore` as the source writes it (after the trim) or once normalized — a
 * `-99` must not escape `ignore` because a `padStart` turned it into `00-99`.
 *
 * @param raw - The key as the feature or the row carries it — string, number, or a
 *   one-element array when `unwrap` is declared.
 * @param rule - The side's declared normalization; absent, only the trim applies.
 * @returns The usable key, an ignored sentinel, or `none` when nothing usable is there.
 * @example
 * normalizeKey(" 1001", { padStart: { length: 5 } });
 * // → { kind: "key", key: "01001" }
 * normalizeKey("2025-DEP-2A", { stripPrefix: ["2025-DEP-"] });
 * // → { kind: "key", key: "2A" }
 * normalizeKey("-99", { ignore: ["-99"] });
 * // → { kind: "ignored", key: "-99" }
 */
export function normalizeKey(raw: unknown, rule?: KeyNormalization): NormalizedKey {
    const text = _toText(raw, rule?.unwrap === true);
    if (text === null) return NONE;
    const trimmed = text.trim();
    if (trimmed && rule?.ignore?.includes(trimmed)) return { kind: "ignored", key: trimmed };
    let key = _stripPrefix(trimmed, rule?.stripPrefix);
    if (rule?.case === "upper") key = key.toUpperCase();
    else if (rule?.case === "lower") key = key.toLowerCase();
    if (rule?.padStart && key.length > 0) {
        key = key.padStart(Math.min(rule.padStart.length, MAX_PAD), rule.padStart.char || "0");
    }
    if (key.length === 0) return NONE;
    if (rule?.ignore?.includes(key)) return { kind: "ignored", key };
    return { kind: "key", key };
}
