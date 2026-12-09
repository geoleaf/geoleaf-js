/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Cell conversion of the attribute join — a table cell becomes the declared type ONCE, when the
 * row is kept, and never again.
 *
 * Why the type is declared and converted here: the style rules are translated into typed
 * MapLibre expressions, where the string `"876"` is not equal to the number `876` — a field left
 * as text compares false against every numeric rule, without a word from the engine.
 *
 * The number grammar is strict on purpose. `"1 234,5"`, `"12%"` or `"N/A"` are not guessed into a
 * number: they become `null` and are COUNTED (`invalidValues` of the join report), so the
 * integrator sees how many cells did not read instead of a map that silently lost them. A cell
 * is never evaluated: `=1+1` stays the text `=1+1`.
 */

import type { JoinedFieldDeclaration } from "../../contracts/join.contract.js";

/** A converted cell: its value, and whether it counts as unreadable (`null` from a cell). */
interface ConvertedCell {
    value: number | string | null;
    invalid: boolean;
}

// Flat patterns only — no nested quantifier a crafted cell could make backtrack. `Number()`
// then refuses what the character set lets through (`1.2.3`, `1e2e3`, `+-1`).
const _DOT_CHARS = /^[+-]?[0-9.eE+-]+$/;
const _COMMA_CHARS = /^[+-]?[0-9]*,?[0-9]*$/;
const _DIGIT = /[0-9]/;

const INVALID: ConvertedCell = { value: null, invalid: true };

function _toNumber(raw: unknown, decimal: "." | ","): ConvertedCell {
    if (typeof raw === "number")
        return Number.isFinite(raw) ? { value: raw, invalid: false } : INVALID;
    if (typeof raw !== "string") return INVALID;
    const text = raw.trim();
    if (!_DIGIT.test(text)) return INVALID;
    let normalized: string | null = null;
    if (decimal === "," && _COMMA_CHARS.test(text)) normalized = text.replace(",", ".");
    else if (decimal === "." && _DOT_CHARS.test(text)) normalized = text;
    if (normalized === null) return INVALID;
    const value = Number(normalized);
    return Number.isFinite(value) ? { value, invalid: false } : INVALID;
}

function _toText(raw: unknown): ConvertedCell {
    if (typeof raw === "string") return raw.length ? { value: raw, invalid: false } : INVALID;
    if (typeof raw === "number" && Number.isFinite(raw))
        return { value: String(raw), invalid: false };
    return INVALID;
}

/**
 * Converts one cell to the type its field declares.
 *
 * @param raw - The cell as read: a string from a CSV, any JSON value from a JSON table.
 * @param field - The joined field's declaration (its `type` decides).
 * @param decimal - The table's decimal separator; `","` reads `12,5` as `12.5`. No thousands
 *   separator is ever accepted, in either mode.
 * @returns The value, or `null` with `invalid: true` for an empty or unreadable cell.
 * @example
 * convertCell("12,5", { column: "V", type: "number" }, ",");  // → { value: 12.5, invalid: false }
 * convertCell("N/A", { column: "V", type: "number" }, ".");   // → { value: null, invalid: true }
 * convertCell("=1+1", { column: "V", type: "string" }, ".");  // → { value: "=1+1", invalid: false }
 */
export function convertCell(
    raw: unknown,
    field: JoinedFieldDeclaration,
    decimal: "." | ","
): ConvertedCell {
    return field.type === "number" ? _toNumber(raw, decimal) : _toText(raw);
}
