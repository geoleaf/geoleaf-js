/*!
 * @geoleaf-plugins/studio — commands of the style assistants
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A style is drawn either by its rules or by a `classes` block, never both: the schema refuses
 * the pair. An assistant therefore writes one and switches the other off, in a single step of
 * the history — undoing it gives back the style as it was, whichever way it was drawn.
 */

import type { JsonObject } from "../json.js";
import { type Command, withFiles } from "./command.js";
import { fileWithValue, fileWithout } from "./override.js";

/** The two exclusive ways a style is drawn, by their key pointer. */
const RULES = "/styleRules";
const CLASSES = "/classes";

/**
 * Writes a style's rules — a categorized style, or a graduated one frozen into rules — and
 * switches its `classes` block off.
 *
 * @param path - The style file, by profile-relative path.
 * @param rules - The rules, in the order they are tried.
 * @returns The command; it changes nothing when the file is absent.
 */
export function writeStyleRules(path: string, rules: readonly JsonObject[]): Command {
    return exclusive(path, RULES, [...rules], "studio.cmd.styleRules");
}

/**
 * Writes a style's `classes` block — a graduated style the map computes — and switches its
 * rules off.
 *
 * @param path - The style file, by profile-relative path.
 * @param block - The block.
 * @returns The command; it changes nothing when the file is absent.
 */
export function writeClasses(path: string, block: JsonObject): Command {
    return exclusive(path, CLASSES, block, "studio.cmd.classes");
}

function exclusive(
    path: string,
    pointer: string,
    value: JsonObject | JsonObject[],
    labelKey: string
): Command {
    const other = pointer === RULES ? CLASSES : RULES;
    return {
        labelKey,
        labelParams: { path },
        apply: (draft) => {
            const file = draft.files.get(path);
            if (!file) return draft;
            const next = fileWithValue(
                fileWithout(fileWithout(file, other), pointer),
                pointer,
                value
            );
            return withFiles(draft, [next]);
        },
    };
}
