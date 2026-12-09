/*!
 * @geoleaf-plugins/studio — JSON values of a profile draft
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What a profile file can hold, and the one door through which untrusted JSON enters the draft.
 *
 * Every byte the studio reads — a file the user drops, a zip, a profile served by the
 * application, a draft restored from IndexedDB — is someone else's JSON. `JSON.parse` yields
 * `__proto__` as an OWN, enumerable key, so a merge by assignment re-parents the target: the
 * keys are dropped here, at every level, before the value reaches anything that writes by key.
 */

/** A JSON scalar. */
type JsonPrimitive = string | number | boolean | null;

/** Any JSON value. */
export type JsonValue = JsonPrimitive | JsonValue[] | JsonObject;

/** A JSON object — the shape of every profile file. */
export interface JsonObject {
    [key: string]: JsonValue;
}

/**
 * ⚠️ **A deliberate copy of the core's blocklist** (`isUnsafeKey`, in its
 * `utils/general/object-path-guard`): the core does not publish that module, and this layer
 * imports nothing. `json.parity.test.ts` runs both on the same keys — the first divergence
 * reddens, so this copy cannot drift from the source the security contract names.
 */
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Tells whether a key would touch a prototype if used as a write target.
 *
 * @param key - A property name read from untrusted JSON.
 * @returns `true` for `__proto__`, `constructor` and `prototype`.
 * @example
 * isUnsafeKey("__proto__"); // true
 * isUnsafeKey("label");     // false
 */
export function isUnsafeKey(key: string): boolean {
    return UNSAFE_KEYS.has(key);
}

/**
 * Copies an untrusted value into plain JSON: unsafe keys dropped at every level, and anything
 * JSON cannot carry (a function, `undefined`, a non-finite number, a class instance) dropped
 * too — from an object it disappears, in an array it becomes `null`, as `JSON.stringify` does.
 *
 * Properties are DEFINED, never assigned, so even a key this filter let through could not reach
 * a prototype setter.
 *
 * @param value - Anything — typically the output of `JSON.parse`.
 * @returns A fresh JSON value that shares nothing with the input, or `undefined` when the value
 *   itself is not representable.
 * @example
 * sanitizeJson(JSON.parse('{"a":1,"__proto__":{"x":1}}')); // { a: 1 }
 */
export function sanitizeJson(value: unknown): JsonValue | undefined {
    if (value === null || typeof value === "string" || typeof value === "boolean") return value;
    if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
    if (Array.isArray(value)) return value.map((item) => sanitizeJson(item) ?? null);
    if (!isPlainObject(value)) return undefined;
    const out: JsonObject = {};
    for (const [key, item] of Object.entries(value)) {
        if (isUnsafeKey(key)) continue;
        const clean = sanitizeJson(item);
        if (clean === undefined) continue;
        Object.defineProperty(out, key, {
            value: clean,
            enumerable: true,
            writable: true,
            configurable: true,
        });
    }
    return out;
}

/**
 * Tells whether two JSON values are equal — by content, keys in any order.
 *
 * @param a - A JSON value.
 * @param b - Another.
 * @returns `true` when both hold the same data.
 * @example
 * sameJson({ a: 1, b: [2] }, { b: [2], a: 1 }); // true
 */
export function sameJson(a: JsonValue, b: JsonValue): boolean {
    if (a === b) return true;
    if (Array.isArray(a) || Array.isArray(b)) {
        return (
            Array.isArray(a) &&
            Array.isArray(b) &&
            a.length === b.length &&
            a.every((item, i) => sameJson(item, b[i] as JsonValue))
        );
    }
    if (!isJsonObject(a) || !isJsonObject(b)) return false;
    const keys = Object.keys(a);
    return (
        keys.length === Object.keys(b).length &&
        keys.every((k) => Object.hasOwn(b, k) && sameJson(a[k] as JsonValue, b[k] as JsonValue))
    );
}

/**
 * Narrows a sanitised value to a JSON object.
 *
 * @param value - The output of {@link sanitizeJson}.
 * @returns `true` for an object that is neither an array nor `null`.
 */
export function isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * An object literal or a `JSON.parse` result — not a Map, a Date, a class instance.
 *
 * ⚠️ Realm-independent on purpose: an object cloned by IndexedDB, a `postMessage` or another
 * frame carries ANOTHER realm's `Object.prototype`, and an identity test against this realm's
 * refused every draft read back from the browser store. What is checked is the shape of the
 * chain — no prototype, or a root prototype of any realm — and the object's own tag.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (typeof value !== "object" || value === null) return false;
    if (Object.prototype.toString.call(value) !== "[object Object]") return false;
    const proto: unknown = Object.getPrototypeOf(value);
    return proto === null || Object.getPrototypeOf(proto) === null;
}
