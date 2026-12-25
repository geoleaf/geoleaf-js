/*!
 * @geoleaf/profile-kit — the styles of a layer
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A layer's styles exist three times: as files in its `styles` folder, as entries of
 * `styles.available` in its configuration, and as the `style` a theme names for it. These
 * commands keep the three equal: adding a style writes its file and its entry; removing one
 * removes both and moves the themes that named it to the default style; the default style
 * itself cannot be removed — a layer always has a style to draw with.
 */

import { createFile, type DraftFile, type ProfileDraft } from "../draft.js";
import { type JsonObject, isJsonObject } from "../json.js";
import { restyleThemes } from "../layer-files.js";
import { materialize } from "../materialize.js";
import { LAYERS_DIR, STYLES_DIR, isIdentifier, layerConfigPath, layerStylePath } from "../paths.js";
import { type Command, withFiles } from "./command.js";
import { fileWithValue, fileWithout } from "./override.js";
import type { IdentifierProblem } from "./structure.js";

/** One style of a layer, as its configuration declares it. */
export interface StyleEntry {
    readonly id: string;
    /** Its name; the id when the entry has none. */
    readonly label: string;
    /** Its file, relative to the styles folder. */
    readonly file: string;
    /** Whether `styles.available` declares it — a file of an opened profile may not be. */
    readonly declared: boolean;
}

/** A layer's styles and the one it draws with by default. */
interface StyleSet {
    readonly styles: StyleEntry[];
    /** The id of the default style, or `null` when the configuration names none it declares. */
    readonly defaultId: string | null;
}

/**
 * The styles of a layer: those its configuration declares, then the files of its styles folder
 * it does not declare.
 *
 * @param draft - The draft.
 * @param layerId - The layer.
 * @returns The styles and the default one.
 */
export function layerStyles(draft: ProfileDraft, layerId: string): StyleSet {
    const file = draft.files.get(layerConfigPath(layerId));
    const styles = file ? materialize(file, () => undefined)["styles"] : undefined;
    const declared = isJsonObject(styles) ? available(draft, layerId) : [];
    const entries = declared.flatMap((e): StyleEntry[] => {
        const { id, label, file: name } = e;
        if (typeof id !== "string" || typeof name !== "string") return [];
        const shown = typeof label === "string" && label ? label : id;
        return [{ id, label: shown, file: name, declared: true }];
    });
    const dir = `${LAYERS_DIR}/${layerId}/${STYLES_DIR}/`;
    for (const path of draft.files.keys()) {
        const name = path.startsWith(dir) ? path.slice(dir.length) : "";
        if (!name.endsWith(".json") || name.includes("/")) continue;
        const id = name.slice(0, -5);
        if (entries.some((e) => e.file === name)) continue;
        entries.push({ id, label: id, file: name, declared: false });
    }
    const defaultFile = isJsonObject(styles) ? styles["default"] : undefined;
    const fallback = entries.find((e) => e.declared && e.file === defaultFile);
    return { styles: entries, defaultId: fallback?.id ?? null };
}

/**
 * Checks a new style identifier against a layer's styles.
 *
 * @param draft - The draft.
 * @param layerId - The layer.
 * @param id - The identifier the user typed.
 * @returns `null` when it can be used, else the reason.
 */
export function checkNewStyleId(
    draft: ProfileDraft,
    layerId: string,
    id: string
): IdentifierProblem | null {
    if (!isIdentifier(id)) return "studio.id.invalid";
    const taken =
        draft.files.has(layerStylePath(layerId, id)) ||
        layerStyles(draft, layerId).styles.some((s) => s.id === id);
    return taken ? "studio.id.taken" : null;
}

/**
 * Adds a style to a layer: its file, empty, and its entry in `styles.available`.
 *
 * @param layerId - The layer.
 * @param id - An identifier accepted by {@link checkNewStyleId}; any other string is refused with
 *   an error, before a command exists.
 * @param label - Its name; the id when empty.
 * @returns The command; it leads to the new style's tab, and changes nothing when the style
 *   exists or the layer has no configuration.
 */
export function addStyle(layerId: string, id: string, label = ""): Command {
    return {
        ...writeStyle(layerId, { id, label, content: {} }),
        labelKey: "studio.cmd.addStyle",
        target: ["layers", layerId, "styles", id],
    };
}

/**
 * Adds a style that arrives written — an imported one: its file with that content, and its entry
 * in `styles.available`. It does not lead away: the tab that imported it shows what was lost.
 *
 * @param layerId - The layer.
 * @param id - An identifier accepted by {@link checkNewStyleId}; any other string is refused with
 *   an error, before a command exists.
 * @param label - Its name; the id when empty.
 * @param content - The style file's keys; its `id` is written from `id`, whatever it holds.
 * @returns The command; it changes nothing when the style exists or the layer has no
 *   configuration.
 */
export function importStyle(
    layerId: string,
    id: string,
    label: string,
    content: JsonObject
): Command {
    return { ...writeStyle(layerId, { id, label, content }), labelKey: "studio.cmd.importStyle" };
}

/** A style to write: its id, its name — the id when empty — and its file's keys. */
interface NewStyle {
    readonly id: string;
    readonly label: string;
    readonly content: JsonObject;
}

function writeStyle(layerId: string, style: NewStyle): Omit<Command, "labelKey"> {
    const { id, label, content } = style;
    guard(layerId);
    guard(id);
    const path = layerStylePath(layerId, id);
    return {
        labelParams: { id, layer: layerId },
        apply: (draft) => {
            const config = draft.files.get(layerConfigPath(layerId));
            if (!config || draft.files.has(path)) return draft;
            const entry = { id, label: label.trim() || id, file: `${id}.json` };
            const list = [...available(draft, layerId), entry];
            return withFiles(draft, [
                createFile(path, styleBody(id, content)),
                replaced(config, "/styles/available", list),
            ]);
        },
    };
}

/**
 * Removes a style that is not the default: its file, its entry, and the themes that named it
 * draw the layer with the default style instead.
 *
 * @param layerId - The layer.
 * @param id - The style.
 * @returns The command; it changes nothing for the default style or an unknown one.
 */
export function removeStyle(layerId: string, id: string): Command {
    guard(layerId);
    guard(id);
    return {
        labelKey: "studio.cmd.removeStyle",
        labelParams: { id, layer: layerId },
        apply: (draft) => {
            const config = draft.files.get(layerConfigPath(layerId));
            const { styles, defaultId } = layerStyles(draft, layerId);
            const known = styles.some((s) => s.id === id);
            if (!config || defaultId === null || id === defaultId || !known) return draft;
            const list = available(draft, layerId).filter((e) => e["id"] !== id);
            const themes = restyleThemes(draft, layerId, (_, style) =>
                style === id ? defaultId : null
            );
            const path = layerStylePath(layerId, id);
            return withFiles(
                draft,
                [replaced(config, "/styles/available", list), ...themes],
                [path]
            );
        },
    };
}

/**
 * Makes one of the layer's styles its default — a declared one, or a style file of the layer
 * that the configuration does not list yet.
 *
 * @param layerId - The layer.
 * @param id - The style.
 * @returns The command; it changes nothing for an id with neither an entry nor a style file.
 */
export function setDefaultStyle(layerId: string, id: string): Command {
    guard(layerId);
    return {
        labelKey: "studio.cmd.setDefaultStyle",
        labelParams: { id, layer: layerId },
        apply: (draft) => {
            const config = draft.files.get(layerConfigPath(layerId));
            const entry = layerStyles(draft, layerId).styles.find((s) => s.id === id);
            if (!config || !entry) return draft;
            return withFiles(draft, [replaced(config, "/styles/default", entry.file)]);
        },
    };
}

/**
 * Chooses the style a theme draws a layer with.
 *
 * @param layerId - The layer.
 * @param theme - The theme, which must already show the layer.
 * @param id - One of the layer's styles, declared or a style file of the layer.
 * @returns The command; it changes nothing for an id with neither an entry nor a style file, or a
 *   theme without the layer.
 */
export function setThemeStyle(layerId: string, theme: string, id: string): Command {
    guard(layerId);
    return {
        labelKey: "studio.cmd.setThemeStyle",
        labelParams: { id, layer: layerId, theme },
        apply: (draft) => {
            if (!layerStyles(draft, layerId).styles.some((s) => s.id === id)) return draft;
            const files = restyleThemes(draft, layerId, (t) => (t === theme ? id : null));
            return files.length ? withFiles(draft, files) : draft;
        },
    };
}

/** A style file: its id first, then a style — empty until the content gives one — then the rest. */
function styleBody(id: string, content: JsonObject): JsonObject {
    const rest = Object.fromEntries(Object.entries(content).filter(([key]) => key !== "id"));
    return { id, style: {}, ...rest };
}

/** The `styles.available` list as it will be written, entries the kit does not read kept. */
function available(draft: ProfileDraft, layerId: string): JsonObject[] {
    const file = draft.files.get(layerConfigPath(layerId));
    const styles = file ? materialize(file, () => undefined)["styles"] : undefined;
    const list = isJsonObject(styles) ? styles["available"] : undefined;
    return Array.isArray(list) ? list.filter(isJsonObject) : [];
}

/** A file with one key replaced whole, the keys set under it dropped with it. */
function replaced(file: DraftFile, pointer: string, value: JsonObject[] | string): DraftFile {
    return fileWithValue(fileWithout(file, pointer), pointer, value);
}

function guard(id: string): void {
    if (!isIdentifier(id)) throw new Error(`Invalid identifier: ${JSON.stringify(id)}`);
}
