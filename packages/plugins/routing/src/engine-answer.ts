/*!
 * @geoleaf-plugins/routing
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Reads the lists of a routing engine's answer without trusting them.
 *
 * An engine's body is JSON a server wrote: a list may be absent, may not be a list, and may
 * hold `null` where an entry goes. The normalisers' own types describe the answer an engine
 * documents — these readers are what makes them true of the answer it sent.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The entries of a list an engine answered, without the ones that are not objects.
 *
 * @param list The value found where the answer documents a list.
 * @returns Its object entries, in order — none when the value is no list.
 */
export function objectEntries<T extends object>(
    list: readonly (T | null | undefined)[] | null | undefined
): T[] {
    if (!Array.isArray(list)) return [];
    const kept: T[] = [];
    for (const entry of list as readonly (T | null | undefined)[]) {
        if (typeof entry === "object" && entry !== null) kept.push(entry);
    }
    return kept;
}

/**
 * The entries of a list an engine answered, or `null` when one of them is unreadable.
 *
 * For a list whose entries make up a whole — the legs of a route. Leaving one out would give
 * the total distance of the journey with a line that stops halfway.
 *
 * @param list The value found where the answer documents a list.
 * @returns Every entry, in order, or `null` when the list is absent, empty or holds something
 *   that is not an object.
 */
export function wholeList<T extends object>(
    list: readonly (T | null | undefined)[] | null | undefined
): T[] | null {
    const kept = objectEntries(list);
    return kept.length > 0 && kept.length === list?.length ? kept : null;
}

/**
 * An object an engine answered — an empty one when the value is anything else.
 *
 * ⚠️ Not a nicety: a text has a `length`, so `summary.length` read on a summary that came
 * back as a text is a number, and a trip would measure the size of a word.
 *
 * @param value The value found where the answer documents an object.
 * @returns The object, or an empty one.
 */
export function objectOr<T extends object>(value: T | null | undefined): Partial<T> {
    return typeof value === "object" && value !== null ? value : {};
}

/**
 * A text an engine answered — `""` when the value is anything else.
 *
 * @param value The value found where the answer documents a text.
 * @returns The text, or `""`.
 */
export function textOr(value: unknown): string {
    return typeof value === "string" ? value : "";
}

/**
 * A number an engine answered — 0 when the value is anything else.
 *
 * @param value The value found where the answer documents a number.
 * @returns The number, finite.
 */
export function num(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
