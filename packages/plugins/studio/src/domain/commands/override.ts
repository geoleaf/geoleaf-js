/*!
 * @geoleaf-plugins/studio — commands that set or clear one key of a file
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The per-key switch of the parameter forms. Switching a key on writes a value for it; switching
 * it off removes it — the value the user set, and the value the file had when opened. Neither
 * command decides whether the key ends up in the written file: `materialize` does, by comparing
 * the value with the default the code applies.
 */

import type { DraftFile, ProfileDraft } from "../draft.js";
import { isKeyPointer } from "../json-pointer.js";
import { type JsonValue, sameJson } from "../json.js";
import { type Command, withFiles } from "./command.js";

/**
 * Sets the value of one key, switching it on.
 *
 * @param path - The file, by profile-relative path.
 * @param pointer - The key; a pointer naming an unsafe key is refused before a command exists.
 * @param value - The value — a whole collection, for a key edited element by element.
 * @returns The command; it changes nothing when the file is absent or the key was already set to
 *   that value in the studio.
 * @throws {Error} When `pointer` is malformed or names an unsafe key.
 */
export function setValue(path: string, pointer: string, value: JsonValue): Command {
    if (!isKeyPointer(pointer)) throw unsafePointer(pointer);
    return {
        labelKey: "studio.cmd.setValue",
        labelParams: { key: pointer },
        apply: (draft) => update(draft, path, (file) => fileWithValue(file, pointer, value)),
    };
}

/**
 * Switches one key off: it will not be in the file, nor will any key under it.
 *
 * @param path - The file, by profile-relative path.
 * @param pointer - The key.
 * @returns The command; it changes nothing when the key is already off.
 * @throws {Error} When `pointer` is malformed or names an unsafe key.
 */
export function switchOff(path: string, pointer: string): Command {
    if (!isKeyPointer(pointer)) throw unsafePointer(pointer);
    return {
        labelKey: "studio.cmd.switchOff",
        labelParams: { key: pointer },
        apply: (draft) => update(draft, path, (file) => fileWithout(file, pointer)),
    };
}

/**
 * A file with one key switched on at a value — what {@link setValue} applies, for commands that
 * change several keys of a file at once.
 *
 * @param file - The file.
 * @param pointer - A key pointer, already checked.
 * @param value - The value.
 * @returns The new file, or `file` itself when the key was already set to that value in the
 *   studio — a value equal to the one read from the file is still written as set.
 */
export function fileWithValue(file: DraftFile, pointer: string, value: JsonValue): DraftFile {
    const held = file.overrides.get(pointer);
    if (held !== undefined && sameJson(held, value)) return file;
    const overrides = new Map(file.overrides).set(pointer, value);
    const removed = new Set(file.removed);
    removed.delete(pointer);
    return { ...file, overrides, removed };
}

/**
 * A file with one key switched off, and every key under it — what {@link switchOff} applies.
 *
 * @param file - The file.
 * @param pointer - A key pointer, already checked.
 * @returns The new file, or `file` itself when the key was already off.
 */
export function fileWithout(file: DraftFile, pointer: string): DraftFile {
    const under = (key: string): boolean => key === pointer || key.startsWith(`${pointer}/`);
    const overrides = new Map([...file.overrides].filter(([key]) => !under(key)));
    const removed = new Set([...file.removed].filter((key) => !under(key)));
    removed.add(pointer);
    const same =
        overrides.size === file.overrides.size &&
        file.removed.has(pointer) &&
        removed.size === file.removed.size;
    return same ? file : { ...file, overrides, removed };
}

function update(
    draft: ProfileDraft,
    path: string,
    change: (file: DraftFile) => DraftFile
): ProfileDraft {
    const file = draft.files.get(path);
    if (!file) return draft;
    const next = change(file);
    return next === file ? draft : withFiles(draft, [next]);
}

function unsafePointer(pointer: string): Error {
    return new Error(`Unsafe or empty JSON pointer: ${JSON.stringify(pointer)}`);
}
