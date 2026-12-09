/*!
 * @geoleaf-plugins/studio — commands that add or remove a part of the profile tree
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A layer and a module each exist through a file, so adding one adds its file and removing one
 * removes every file under it. Identifiers are checked here, before any path is built from them:
 * the path is what a server will eventually be asked to write.
 */

import { createFile, layerIds, moduleIds, type ProfileDraft } from "../draft.js";
import { LAYERS_DIR, isIdentifier, layerConfigPath, moduleFilePath } from "../paths.js";
import { type Command, withAssets, withFiles } from "./command.js";

/** Why an identifier was refused, as a translation key. */
export type IdentifierProblem = "studio.id.invalid" | "studio.id.taken";

/**
 * Checks a new layer identifier against the draft.
 *
 * @param draft - The current draft.
 * @param id - The identifier the user typed.
 * @returns `null` when it can be used, else the reason.
 */
export function checkNewLayerId(draft: ProfileDraft, id: string): IdentifierProblem | null {
    if (!isIdentifier(id)) return "studio.id.invalid";
    return layerIds(draft).includes(id) ? "studio.id.taken" : null;
}

/**
 * Checks a new module identifier against the draft.
 *
 * @param draft - The current draft.
 * @param id - The identifier the user typed.
 * @returns `null` when it can be used, else the reason.
 */
export function checkNewModuleId(draft: ProfileDraft, id: string): IdentifierProblem | null {
    if (!isIdentifier(id)) return "studio.id.invalid";
    return moduleIds(draft).includes(id) ? "studio.id.taken" : null;
}

/**
 * Adds a layer: its configuration file, holding its identifier.
 *
 * @param id - An identifier accepted by {@link checkNewLayerId}; any other string is refused
 *   with an error, before a command exists.
 * @returns The command.
 */
export function addLayer(id: string): Command {
    const path = layerConfigPath(guard(id));
    return {
        labelKey: "studio.cmd.addLayer",
        labelParams: { id },
        target: ["layers", id],
        apply: (draft) =>
            draft.files.has(path) ? draft : withFiles(draft, [createFile(path, { id })]),
    };
}

/**
 * Removes a layer and every file under its folder — its data files included.
 *
 * @param id - The layer identifier; a string that is not an identifier is refused with an error.
 * @returns The command.
 */
export function removeLayer(id: string): Command {
    const prefix = `${LAYERS_DIR}/${guard(id)}/`;
    return {
        labelKey: "studio.cmd.removeLayer",
        labelParams: { id },
        apply: (draft) => {
            const gone = [...draft.files.keys()].filter((path) => path.startsWith(prefix));
            const data = [...draft.assets.keys()].filter((path) => path.startsWith(prefix));
            if (!gone.length && !data.length) return draft;
            return withAssets(withFiles(draft, [], gone), [], data);
        },
    };
}

/**
 * Adds a module: its file, empty — the module then runs on its defaults.
 *
 * @param id - An identifier accepted by {@link checkNewModuleId}; any other string is refused
 *   with an error, before a command exists.
 * @returns The command.
 */
export function addModule(id: string): Command {
    const path = moduleFilePath(guard(id));
    return {
        labelKey: "studio.cmd.addModule",
        labelParams: { id },
        target: ["plugins", id],
        apply: (draft) =>
            draft.files.has(path) ? draft : withFiles(draft, [createFile(path, {})]),
    };
}

/**
 * Removes a module's file.
 *
 * @param id - The module identifier; a string that is not an identifier is refused with an error.
 * @returns The command.
 */
export function removeModule(id: string): Command {
    const path = moduleFilePath(guard(id));
    return {
        labelKey: "studio.cmd.removeModule",
        labelParams: { id },
        apply: (draft) => (draft.files.has(path) ? withFiles(draft, [], [path]) : draft),
    };
}

/** Refuses an identifier no checked input could have produced. */
function guard(id: string): string {
    if (!isIdentifier(id)) throw new Error(`Invalid identifier: ${JSON.stringify(id)}`);
    return id;
}
