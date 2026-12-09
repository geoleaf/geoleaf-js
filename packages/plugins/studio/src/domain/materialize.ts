/*!
 * @geoleaf-plugins/studio — a draft file as it will be written
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Turns a draft file — what it was when opened, plus the keys the user switched on or off — into
 * the JSON the profile will carry, and tells the forms what each key currently is.
 *
 * The profile stays MINIMAL by one rule: a key the user switched on is written only when its
 * value differs from the default the code applies; switched off, it is not written at all. Keys
 * the studio does not know are kept exactly as opened, so a file opened and written back without
 * a gesture is the file that was opened.
 */

import type { DraftFile } from "./draft.js";
import { formatPointer, getAt, parsePointer, removeAt, setAt } from "./json-pointer.js";
import { type JsonObject, type JsonValue, sameJson } from "./json.js";

/** The default the code applies at a pointer, or `undefined` when it applies none. */
export type DefaultLookup = (pointer: string) => { readonly value: JsonValue } | undefined;

/** What one key of a file currently is. */
interface KeyState {
    /** Whether the key will be in the file: switched on, or present as opened and not off. */
    readonly on: boolean;
    /** Its value when on, `undefined` when off. */
    readonly value: JsonValue | undefined;
    /** Whether the user changed it since the file was opened. */
    readonly touched: boolean;
}

/**
 * The JSON a file will be written as.
 *
 * @param file - The draft file.
 * @param defaultAt - The defaults the code applies, by pointer.
 * @returns The minimal content: the file as opened, keys switched off removed (with the
 *   containers they leave empty), keys switched on written unless equal to their default.
 * @example
 * const file = { ...createFile("config/core/ui.json", {}), overrides: new Map([["/ui/theme", "auto"]]) };
 * materialize(file, () => ({ value: "auto" })); // {} — at its default, the key is not written
 */
export function materialize(file: DraftFile, defaultAt: DefaultLookup): JsonObject {
    let out = file.base as JsonObject;
    for (const pointer of file.removed) {
        const keys = parsePointer(pointer);
        if (keys?.length) out = removeAt(out, keys);
    }
    for (const [pointer, value] of file.overrides) {
        const keys = parsePointer(pointer);
        if (!keys?.length) continue;
        const def = defaultAt(pointer);
        out = def && sameJson(def.value, value) ? removeAt(out, keys) : setAt(out, keys, value);
    }
    return out;
}

/**
 * What a key of a file currently is. A key under a value the user set as a whole (a collection
 * edited element by element is set whole) is read inside that value.
 *
 * @param file - The draft file.
 * @param pointer - The key.
 * @returns Its state; a key whose ancestor was switched off is off.
 */
export function keyState(file: DraftFile, pointer: string): KeyState {
    const keys = parsePointer(pointer);
    if (!keys?.length) return { on: false, value: undefined, touched: false };
    for (let depth = keys.length; depth > 0; depth--) {
        const at = formatPointer(keys.slice(0, depth));
        if (!file.overrides.has(at)) continue;
        const value = getAt(file.overrides.get(at) as JsonValue, keys.slice(depth));
        return { on: value !== undefined, value, touched: true };
    }
    const removed = [...file.removed].some((r) => pointer === r || pointer.startsWith(`${r}/`));
    if (removed) return { on: false, value: undefined, touched: true };
    const value = getAt(file.base as JsonObject, keys);
    return { on: value !== undefined, value, touched: false };
}
