/*!
 * @geoleaf/field-renderer — Values that can be turned into text
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/** Most text written in place of an object, and deepest level looked into. */
const MAX_LENGTH = 2000;
const MAX_DEPTH = 8;

/** An object whose own `toString` or `valueOf` is data: converting it throws. */
function hidesItsText(value: object): boolean {
    return (["toString", "valueOf"] as const).some(
        (name) => Object.hasOwn(value, name) && typeof value[name] !== "function"
    );
}

/**
 * A value of a record, as a form can write it.
 *
 * `{"toString": 1, "valueOf": 1}` is ordinary JSON, and nothing can turn it into text or into a
 * number: the input it is assigned to throws, and the whole form with it. Such an object — at any
 * level a field reads — is replaced by its JSON. Anything else comes back as it is, the same
 * reference when nothing in it was replaced.
 *
 * @param value - Value of a field.
 * @returns The value, or the one that can be shown in its place.
 */
export function convertible<T>(value: T): T;
export function convertible(value: unknown): unknown {
    return readable(value, MAX_DEPTH);
}

function readable(value: unknown, depth: number): unknown {
    if (typeof value !== "object" || value === null || depth === 0) return value;
    if (hidesItsText(value)) return jsonOf(value);
    if (Array.isArray(value)) {
        const items = value.map((item: unknown) => readable(item, depth - 1));
        return items.some((item, i) => item !== value[i]) ? items : value;
    }
    if (Object.getPrototypeOf(value) !== Object.prototype) return value;
    const before = Object.entries(value);
    const after = before.map(([key, item]): [string, unknown] => [key, readable(item, depth - 1)]);
    return after.some(([, item], i) => item !== before[i]?.[1]) ? Object.fromEntries(after) : value;
}

function jsonOf(value: object): string {
    try {
        return JSON.stringify(value).slice(0, MAX_LENGTH);
    } catch {
        return "";
    }
}
