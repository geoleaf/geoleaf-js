/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The text of a value read from data — the one conversion, for every reader of a property.
 *
 * 🛑 `String(value)` runs what the value carries. `{"toString": 1, "valueOf": 1}` is ordinary JSON,
 * and turning it into text or into a number throws: one such value in one layer stopped the search
 * of every layer. So does a comparison, a template literal, or a write to `textContent`.
 */

/** Longest JSON written for an object: a value is shown, searched or compared, not exported. */
const MAX_JSON_LENGTH = 2000;

/** An object as bounded JSON, or nothing when it has none (a cycle, a nesting too deep). */
function _json(value: object): string {
    try {
        return JSON.stringify(value).slice(0, MAX_JSON_LENGTH);
    } catch {
        return "";
    }
}

/**
 * Whether an object writes itself through its class — a `Date`, a `URL`, a `TrustedHTML` — and not
 * through a member it carries, which data can set to anything.
 */
function _writesItself(value: object): boolean {
    return (
        !Object.hasOwn(value, "toString") &&
        !Object.hasOwn(value, "valueOf") &&
        typeof value.toString === "function" &&
        value.toString !== Object.prototype.toString
    );
}

/**
 * A value that can be converted, compared or calculated with nothing of its own being run: an
 * object as its bounded JSON, a list as its items separated by commas, anything else — a `Date` or
 * a `URL` included — as it is.
 *
 * @param value - Value read from data.
 * @returns The value, or the text that stands for it.
 * @example
 * Number(asPrimitive("12")); // 12
 * Number(asPrimitive({ toString: 1 })); // NaN, where `Number()` alone throws
 */
export function asPrimitive(value: unknown): unknown {
    if (typeof value !== "object" || value === null) return value;
    if (!Array.isArray(value)) return _writesItself(value) ? value : _json(value);
    return value
        .map((item: unknown) =>
            typeof item === "object" && item !== null ? _json(item) : String(item ?? "")
        )
        .join(",");
}

/**
 * The text of a value read from data. Never throws.
 *
 * @param value - Value to write.
 * @returns Its text; `""` for `null` and `undefined`.
 * @example
 * valueText(["a", "b"]); // "a,b"
 * valueText({ unit: "m" }); // '{"unit":"m"}'
 */
export function valueText(value: unknown): string {
    return String(asPrimitive(value) ?? "");
}
