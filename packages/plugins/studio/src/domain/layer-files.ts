/*!
 * @geoleaf-plugins/studio — a layer's entries in the profile's shared files
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A layer is more than its folder: the layer registry (the core's `layers.json`) lists it, and
 * each theme (the core's `themes.json`) that shows it names it with the style it uses. These
 * pure helpers read and rewrite those two lists, so that adding a layer writes all three places
 * and removing it leaves no entry pointing at a folder that is gone.
 *
 * A list is rewritten WHOLE, as the forms edit a collection: the override replaces the list the
 * file had, and the keys the user had set under it are dropped with it.
 */

import { fileWithValue } from "./commands/override.js";
import { CORE_DIR, layerConfigPath } from "./paths.js";
import { createFile, type DraftFile, type ProfileDraft } from "./draft.js";
import { type JsonObject, type JsonValue, isJsonObject } from "./json.js";
import { formatPointer } from "./json-pointer.js";
import { materialize } from "./materialize.js";

/** The layer registry. */
const LAYERS_FILE = `${CORE_DIR}/layers.json`;

/** The themes file. */
const THEMES_FILE = `${CORE_DIR}/themes.json`;

/** The id of the style a new layer is created with. */
export const DEFAULT_STYLE_ID = "default";

/**
 * The objects of a top-level list of a file, as it will be written.
 *
 * @param file - The file, or `undefined` when the draft has none.
 * @param key - The top-level key (`layers`, `themes`).
 * @returns The objects of the list; an absent list or a non-object element reads as nothing.
 */
function listOf(file: DraftFile | undefined, key: string): JsonObject[] {
    if (!file) return [];
    const list = materialize(file, () => undefined)[key];
    return Array.isArray(list) ? list.filter(isJsonObject) : [];
}

/**
 * A file whose top-level list is replaced whole.
 *
 * @param file - The file.
 * @param key - The top-level key.
 * @param list - The new list.
 * @returns The new file, or `file` itself when the list is unchanged.
 */
function withList(file: DraftFile, key: string, list: JsonValue[]): DraftFile {
    const pointer = formatPointer([key]);
    const under = [...file.overrides.keys()].filter((k) => k.startsWith(`${pointer}/`));
    const base = under.length
        ? { ...file, overrides: new Map([...file.overrides].filter(([k]) => !under.includes(k))) }
        : file;
    return fileWithValue(base, pointer, list);
}

/**
 * The identifiers of the themes the draft declares.
 *
 * @param draft - The draft.
 * @returns The theme ids, in file order.
 */
export function themeIds(draft: ProfileDraft): string[] {
    return listOf(draft.files.get(THEMES_FILE), "themes")
        .map((theme) => theme["id"])
        .filter((id): id is string => typeof id === "string");
}

/**
 * The registry and the themes after a layer is added: one registry entry, and one visible
 * entry, on its default style, in each chosen theme.
 *
 * @param draft - The draft.
 * @param layerId - The layer.
 * @param themes - The ids of the themes that show it; an unknown id is ignored.
 * @returns The files to write: the registry (created when the draft has none), and the themes
 *   file when the draft has one and a theme was chosen.
 */
export function registerLayer(
    draft: ProfileDraft,
    layerId: string,
    themes: readonly string[]
): DraftFile[] {
    const registry = draft.files.get(LAYERS_FILE) ?? createFile(LAYERS_FILE, {});
    const entries = listOf(registry, "layers").filter((e) => e["id"] !== layerId);
    // No `label` here: the registry's is an override of the configuration's, which holds the
    // name — writing both would leave two names to keep equal.
    const entry = { id: layerId, configFile: layerConfigPath(layerId) };
    const out = [withList(registry, "layers", [...entries, entry])];
    const themesFile = draft.files.get(THEMES_FILE);
    if (themesFile && themes.length) {
        const ref = { id: layerId, visible: true, style: DEFAULT_STYLE_ID };
        const next = listOf(themesFile, "themes").map((theme) =>
            typeof theme["id"] === "string" && themes.includes(theme["id"])
                ? {
                      ...theme,
                      layers: [...layersOf(theme).filter((l) => l["id"] !== layerId), ref],
                  }
                : theme
        );
        out.push(withList(themesFile, "themes", next));
    }
    return out;
}

/**
 * The themes file after a layer stops having styles: its entries keep their visibility and drop
 * the style they named — an image has none to draw with.
 *
 * @param draft - The draft.
 * @param layerId - The layer.
 * @returns The themes file, or `null` when no entry of the layer names a style.
 */
export function themesWithoutStyle(draft: ProfileDraft, layerId: string): DraftFile | null {
    const themesFile = draft.files.get(THEMES_FILE);
    const themes = listOf(themesFile, "themes");
    const names = (l: JsonObject): boolean => l["id"] === layerId && "style" in l;
    if (!themesFile || !themes.some((t) => layersOf(t).some(names))) return null;
    const next = themes.map((theme) =>
        layersOf(theme).some(names)
            ? {
                  ...theme,
                  layers: layersOf(theme).map((l) =>
                      names(l)
                          ? Object.fromEntries(Object.entries(l).filter(([k]) => k !== "style"))
                          : l
                  ),
              }
            : theme
    );
    return withList(themesFile, "themes", next);
}

/**
 * The registry and the themes after a layer is removed: no entry names it any more.
 *
 * @param draft - The draft.
 * @param layerId - The layer.
 * @returns The files that changed.
 */
export function unregisterLayer(draft: ProfileDraft, layerId: string): DraftFile[] {
    const out: DraftFile[] = [];
    const registry = draft.files.get(LAYERS_FILE);
    const entries = listOf(registry, "layers");
    const kept = entries.filter((e) => e["id"] !== layerId);
    if (registry && kept.length !== entries.length) out.push(withList(registry, "layers", kept));
    const themesFile = draft.files.get(THEMES_FILE);
    const themes = listOf(themesFile, "themes");
    if (themesFile && themes.some((t) => layersOf(t).some((l) => l["id"] === layerId))) {
        const next = themes.map((theme) =>
            layersOf(theme).some((l) => l["id"] === layerId)
                ? { ...theme, layers: layersOf(theme).filter((l) => l["id"] !== layerId) }
                : theme
        );
        out.push(withList(themesFile, "themes", next));
    }
    return out;
}

/**
 * The style each theme that shows a layer draws it with.
 *
 * @param draft - The draft.
 * @param layerId - The layer.
 * @returns One entry per theme showing the layer, in file order; `style` is `null` when the
 *   theme's entry names none (the layer's default style then applies).
 */
export function themeStyles(
    draft: ProfileDraft,
    layerId: string
): Array<{ theme: string; style: string | null }> {
    const out: Array<{ theme: string; style: string | null }> = [];
    for (const theme of listOf(draft.files.get(THEMES_FILE), "themes")) {
        const entry = layersOf(theme).find((l) => l["id"] === layerId);
        if (typeof theme["id"] !== "string" || !entry) continue;
        out.push({
            theme: theme["id"],
            style: typeof entry["style"] === "string" ? entry["style"] : null,
        });
    }
    return out;
}

/**
 * The themes file after the style a layer is drawn with changes in some themes.
 *
 * @param draft - The draft.
 * @param layerId - The layer.
 * @param pick - For a theme showing the layer and the style it names, the style it should name.
 * @returns The themes file when an entry changed; nothing otherwise.
 */
export function restyleThemes(
    draft: ProfileDraft,
    layerId: string,
    pick: (theme: string, style: string | null) => string | null
): DraftFile[] {
    const themesFile = draft.files.get(THEMES_FILE);
    if (!themesFile) return [];
    let changed = false;
    const next = listOf(themesFile, "themes").map((theme) => {
        const id = theme["id"];
        if (typeof id !== "string" || !layersOf(theme).some((l) => l["id"] === layerId)) {
            return theme;
        }
        const layers = layersOf(theme).map((entry) => {
            if (entry["id"] !== layerId) return entry;
            const held = typeof entry["style"] === "string" ? entry["style"] : null;
            const wanted = pick(id, held);
            if (wanted === held || wanted === null) return entry;
            changed = true;
            return { ...entry, style: wanted };
        });
        return { ...theme, layers };
    });
    return changed ? [withList(themesFile, "themes", next)] : [];
}

/** One layer of the profile, where the map draws it. */
export interface LayerRank {
    readonly id: string;
    /** The name its configuration gives, the identifier when it gives none. */
    readonly label: string;
    /** Its `zIndex`; 0 when it declares none, as the map reads it. */
    readonly zIndex: number;
    /** Whether it is an image (`data.raster`) rather than features. */
    readonly image: boolean;
    /** The themes that list it, and whether they show it. */
    readonly themes: ReadonlyArray<{ readonly theme: string; readonly visible: boolean }>;
}

/**
 * The layers in the order the map draws them, the topmost first: by `zIndex`, highest first, and
 * in registry order between equals — an order the map does not promise, since among equals the
 * one loaded last is drawn on top.
 *
 * @param draft - The draft.
 * @param layerIds - The layers of the draft.
 * @returns One rank per layer that has a configuration.
 */
export function drawOrder(draft: ProfileDraft, layerIds: readonly string[]): LayerRank[] {
    const registry = listOf(draft.files.get(LAYERS_FILE), "layers").map((e) => e["id"]);
    const position = (id: string): number => {
        const at = registry.indexOf(id);
        return at === -1 ? registry.length + layerIds.indexOf(id) : at;
    };
    const themes = listOf(draft.files.get(THEMES_FILE), "themes");
    const ranks: LayerRank[] = [];
    for (const id of layerIds) {
        const file = draft.files.get(layerConfigPath(id));
        if (!file) continue;
        const config = materialize(file, () => undefined);
        const data = config["data"];
        ranks.push({
            id,
            label: typeof config["label"] === "string" && config["label"] ? config["label"] : id,
            zIndex: typeof config["zIndex"] === "number" ? config["zIndex"] : 0,
            image: isJsonObject(data) && isJsonObject(data["raster"]),
            themes: themes.flatMap((theme) => {
                const entry = layersOf(theme).find((l) => l["id"] === id);
                return typeof theme["id"] === "string" && entry
                    ? [{ theme: theme["id"], visible: entry["visible"] !== false }]
                    : [];
            }),
        });
    }
    return ranks.sort((a, b) => b.zIndex - a.zIndex || position(a.id) - position(b.id));
}

function layersOf(theme: JsonObject): JsonObject[] {
    const layers = theme["layers"];
    return Array.isArray(layers) ? layers.filter(isJsonObject) : [];
}
