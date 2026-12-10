/*!
 * @geoleaf-plugins/studio — commands that add or remove a part of the profile tree
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A module exists through its file; a layer through its folder, and through the entries that
 * name it in the layer registry and the themes. Adding one writes all of them; removing one
 * removes them all. Identifiers are checked here, before any path is built from them:
 * the path is what a server will eventually be asked to write.
 */

import { createFile, layerIds, moduleIds, type ProfileDraft } from "../draft.js";
import { DEFAULT_STYLE_ID, registerLayer, unregisterLayer } from "../layer-files.js";
import {
    LAYERS_DIR,
    STYLES_DIR,
    isIdentifier,
    layerConfigPath,
    layerStylePath,
    moduleFilePath,
} from "../paths.js";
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

/** What a new layer is created with, besides its identifier. */
export interface NewLayer {
    /** The name shown in the layer manager; the identifier when absent or blank. */
    readonly label?: string;
    /** The name of its default style, shown by the style selector. */
    readonly styleLabel?: string;
    /** The themes that show it, by id. */
    readonly themes?: readonly string[];
}

/** The first style of a new layer: one blue, filled, outlined darker, readable on any basemap. */
const FIRST_STYLE = {
    fillColor: "#2b6cb0",
    fillOpacity: 0.7,
    color: "#1a365d",
    weight: 2,
    radius: 6,
} as const;

/**
 * Adds a layer where the map looks for it: its configuration file, which declares its styles
 * folder and its default style; that style, with a fill, a stroke and a radius that read on any
 * basemap and for any geometry — the map's own defaults draw small pale points;
 * its entry in the layer registry; and an entry in each chosen theme.
 *
 * @param id - An identifier accepted by {@link checkNewLayerId}; any other string is refused
 *   with an error, before a command exists.
 * @param options - Its name, its default style's name, the themes that show it.
 * @returns The command; it changes nothing when the layer exists.
 * @example
 * addLayer("sites", { label: "Sites", themes: ["base"] }).apply(draft);
 */
export function addLayer(id: string, options: NewLayer = {}): Command {
    const path = layerConfigPath(guard(id));
    const label = options.label?.trim() || id;
    const styleFile = `${DEFAULT_STYLE_ID}.json`;
    const style = { id: DEFAULT_STYLE_ID, label: options.styleLabel?.trim() || DEFAULT_STYLE_ID };
    const config = {
        id,
        label,
        styles: {
            directory: STYLES_DIR,
            default: styleFile,
            available: [{ ...style, file: styleFile }],
        },
    };
    return {
        labelKey: "studio.cmd.addLayer",
        labelParams: { id },
        target: ["layers", id],
        apply: (draft) =>
            draft.files.has(path)
                ? draft
                : withFiles(draft, [
                      createFile(path, config),
                      // No `label` in the style file: as a string it is the style's name, which
                      // `styles.available` already holds, and it would bar the label block.
                      createFile(layerStylePath(id, DEFAULT_STYLE_ID), {
                          id: DEFAULT_STYLE_ID,
                          style: { ...FIRST_STYLE },
                      }),
                      ...registerLayer(draft, id, options.themes ?? []),
                  ]),
    };
}

/**
 * Removes a layer: every file under its folder — its data files included — and every entry
 * that names it, in the layer registry and in the themes.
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
            const entries = unregisterLayer(draft, id);
            if (!gone.length && !data.length && !entries.length) return draft;
            return withAssets(withFiles(draft, entries, gone), [], data);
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
