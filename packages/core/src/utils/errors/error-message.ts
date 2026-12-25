/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description Reads what was thrown without assuming it is an `Error`.
 *
 * A `catch` clause and a `.catch()` callback receive `unknown`: JavaScript lets anything be
 * thrown — a string, a `DOMException`, `undefined`. Casting it to `Error` to read `.message`
 * makes the compiler believe a shape nobody checked; these two readers check it.
 */

/**
 * The message of whatever was thrown.
 *
 * @param error - What a `catch` received.
 * @returns The `message` of an `Error` (or of any object carrying a text `message`), the
 *   string itself when a string was thrown, and `String(error)` for anything else — so
 *   `undefined` reads `"undefined"`. An object that cannot be turned into text (one without a
 *   prototype) still throws.
 *
 * @example
 * ```ts
 * try {
 *     JSON.parse(text);
 * } catch (error) {
 *     Log.warn("Unreadable configuration:", errorMessage(error));
 * }
 * ```
 */
export function errorMessage(error: unknown): string {
    if (typeof error === "string") return error;
    if (typeof error === "object" && error !== null) {
        const message = (error as { message?: unknown }).message;
        if (typeof message === "string") return message;
    }
    return String(error);
}

/**
 * The `name` of whatever was thrown, when it carries one.
 *
 * Read by shape and not by `instanceof`: an `AbortError` raised by another window's `fetch`
 * is not an instance of this window's `Error`, and it must still be told from a failure.
 *
 * @param error - What a `catch` received.
 * @returns The text `name`, or `undefined` when there is none.
 *
 * @example
 * ```ts
 * fetch(url, { signal }).catch((error: unknown) => {
 *     if (errorName(error) === "AbortError") return; // cancelled, not failed
 *     Log.warn("Request failed:", errorMessage(error));
 * });
 * ```
 */
export function errorName(error: unknown): string | undefined {
    if (typeof error !== "object" || error === null) return undefined;
    const name = (error as { name?: unknown }).name;
    return typeof name === "string" ? name : undefined;
}
