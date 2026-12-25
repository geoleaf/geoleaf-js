/*!
 * @geoleaf/host-runtime — guards for a value whose type is not known yet
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Tells whether a value of unknown type is an array, without typing its entries.
 *
 * `Array.isArray` narrows an `unknown` to `any[]`: every entry read after it is an `any`
 * that no keyword names, and the compiler stops checking what is done with it. This guard
 * narrows to `unknown[]` instead, so each entry still has to be checked before it is used.
 *
 * @param value Anything: a parsed response, a profile block, a stored record.
 * @returns `true` when `value` is an array; its entries are still `unknown`.
 *
 * @example
 * ```ts
 * import { isUnknownArray } from "@geoleaf/host-runtime";
 *
 * function readNames(raw: unknown): string[] {
 *     if (!isUnknownArray(raw)) return [];
 *     return raw.filter((entry): entry is string => typeof entry === "string");
 * }
 * ```
 */
export function isUnknownArray(value: unknown): value is unknown[] {
    return Array.isArray(value);
}

/**
 * Tells whether a value of unknown type is a plain keyed object: not `null`, not an array.
 *
 * `typeof null === "object"`, and an array is an object too: a bare `typeof` check lets
 * both through where a record of named members is expected.
 *
 * @param value Anything.
 * @returns `true` when members can be read off `value` by name; each is still `unknown`.
 *
 * @example
 * ```ts
 * import { isUnknownRecord } from "@geoleaf/host-runtime";
 *
 * function readLabel(raw: unknown): string | null {
 *     if (!isUnknownRecord(raw)) return null;
 *     return typeof raw.label === "string" ? raw.label : null;
 * }
 * ```
 */
export function isUnknownRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The message of whatever was thrown, read without assuming it is an `Error`.
 *
 * A `catch` receives `unknown`: a string, a `DOMException` or `undefined` can be thrown.
 * Same reading as the core's own `errorMessage` — the plugins' copy, held equal by a test.
 *
 * @param error What a `catch` received.
 * @returns The `message` of an `Error` (or of any object carrying a text `message`), the
 *   string itself when a string was thrown, and `String(error)` for anything else.
 *
 * @example
 * ```ts
 * import { errorMessage, Log } from "@geoleaf/host-runtime";
 *
 * try {
 *     JSON.parse("{");
 * } catch (error) {
 *     Log.warn("Unreadable file:", errorMessage(error));
 * }
 * ```
 */
export function errorMessage(error: unknown): string {
    if (typeof error === "string") return error;
    if (typeof error === "object" && error !== null && "message" in error) {
        const message: unknown = error.message;
        if (typeof message === "string") return message;
    }
    return String(error);
}
