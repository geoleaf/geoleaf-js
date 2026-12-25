/*!
 * @geoleaf/profile-kit — commands that declare where a layer's data comes from
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Declaring a source is ONE step of the history, whatever it touches: the keys of every other
 * family switched off, the keys of the new one written, and the layer's data files replaced. A
 * layer holds one source; undo gives the previous one back whole.
 *
 * A raster source turns the layer into an image: the same step also switches off every key that
 * acts on features, removes the layer's style files and the style its theme entries name — the
 * profile schema refuses all of them beside `data.raster`. Leaving the raster family for another
 * one writes no style back: the map draws a layer without styles with its own defaults.
 */

import { type DataAsset, layerDataDir } from "../assets.js";
import { createFile, type DraftFile, type ProfileDraft } from "../draft.js";
import { type DrawnKind, defaultRank } from "../draw-rank.js";
import { formatPointer, getAt, parsePointer } from "../json-pointer.js";
import { type JsonObject, type JsonValue } from "../json.js";
import { themesWithoutStyle } from "../layer-files.js";
import { materialize } from "../materialize.js";
import { CORE_DIR, LAYERS_DIR, isIdentifier, layerConfigPath, moduleFilePath } from "../paths.js";
import {
    FEATURE_POINTERS,
    type SourceDecl,
    SOURCE_POINTERS,
    readsGeoJson,
    sourceEntries,
} from "../source.js";
import { type Command, withAssets, withFiles } from "./command.js";
import { fileWithValue, fileWithout } from "./override.js";

/** The file that holds the `mapping` blocks — created by the first source that names one. */
const MAPPING_FILE = `${CORE_DIR}/mapping.json`;

/** The `realtime` complement of a GeoJSON source, as the form sets it. */
export interface RealtimeDecl {
    readonly source: "polling" | "websocket" | "sse";
    readonly url: string;
    /** Polling interval, for `polling` only. */
    readonly intervalMs?: number;
}

/**
 * Declares the source of a layer.
 *
 * @param layerId - The layer; a string that is not an identifier is refused with an error.
 * @param decl - The source.
 * @param asset - The data file the source reads, when it was imported — it replaces every other
 *   data file of the layer.
 * @param drawn - What the source draws, when the caller read it: it ranks a layer that has no
 *   `zIndex`. Read from the asset's summary otherwise.
 * @returns The command; it changes nothing when the layer does not exist. A layer without a
 *   `zIndex` gets one, by {@link defaultRank}; a rank already given stays. A source that names a
 *   `mapping` block also creates the profile's mapping file and the block when they are missing.
 *   A raster source also removes what {@link rasterDrops} lists: the keys acting on features,
 *   the style files, and the style the layer's theme entries name.
 * @throws {Error} When `layerId` or the mapping block's name is not an identifier, or `asset` lies
 *   outside the layer.
 */
export function declareSource(
    layerId: string,
    decl: SourceDecl,
    asset?: DataAsset,
    drawn?: DrawnKind
): Command {
    if (!isIdentifier(layerId)) throw new Error(`Invalid identifier: ${JSON.stringify(layerId)}`);
    const mapping = "mapping" in decl ? decl.mapping?.name : undefined;
    if (mapping !== undefined && !isIdentifier(mapping)) {
        throw new Error(`Invalid identifier: ${JSON.stringify(mapping)}`);
    }
    const dataDir = `${layerDataDir(layerId)}/`;
    if (asset && !asset.path.startsWith(dataDir)) {
        throw new Error(`Data file outside its layer: ${JSON.stringify(asset.path)}`);
    }
    const path = layerConfigPath(layerId);
    const entries = sourceEntries(layerId, decl);
    // A new GeoJSON source keeps its realtime complement; any other family drops it. A key the
    // new source writes is not cleared first: declared again as it is, the layer stays as it is.
    const written = new Set(entries.map(([pointer]) => pointer));
    const image = decl.kind === "raster";
    const cleared = [...SOURCE_POINTERS, ...(image ? FEATURE_POINTERS : [])].filter(
        (p) => !written.has(p) && !(readsGeoJson(decl.kind) && p === "/data/realtime")
    );
    return {
        labelKey: "studio.cmd.declareSource",
        labelParams: { id: layerId },
        apply: (draft) => {
            const file = draft.files.get(path);
            if (!file) return draft;
            let next = file;
            for (const pointer of cleared) next = clearIfPresent(next, pointer);
            for (const [pointer, value] of entries) next = fileWithValue(next, pointer, value);
            if (next !== file && materialize(next, () => undefined)["zIndex"] === undefined) {
                const rank = defaultRank(draft, layerId, { decl, asset, drawn });
                next = fileWithValue(next, "/zIndex", rank);
            }
            const stale = [...draft.assets.keys()].filter(
                (p) => p.startsWith(dataDir) && p !== asset?.path
            );
            const kept = asset && draft.assets.get(asset.path) === asset;
            const block = mapping === undefined ? null : mappingBlock(draft, mapping);
            const { set, gone } = image ? imageEffects(draft, layerId) : { set: [], gone: [] };
            const changed = [...(next === file ? [] : [next]), ...(block ? [block] : []), ...set];
            if (!changed.length && !gone.length && !stale.length && (!asset || kept)) return draft;
            const withConfig =
                changed.length || gone.length ? withFiles(draft, changed, gone) : draft;
            return withAssets(withConfig, asset && !kept ? [asset] : [], stale);
        },
    };
}

/**
 * What declaring a raster source takes away from a layer, for the author to read before or after:
 * the keys acting on features it carries, its style files, and the style its theme entries name.
 *
 * @param draft - The draft.
 * @param layerId - The layer.
 * @returns The configuration keys (as `/pointer`), then the files, then `themes.json` when one
 *   of its entries names a style for the layer; empty for a layer that has none of them.
 */
export function rasterDrops(draft: ProfileDraft, layerId: string): string[] {
    const file = draft.files.get(layerConfigPath(layerId));
    if (!file) return [];
    const config = materialize(file, () => undefined);
    const keys = FEATURE_POINTERS.filter((p) => getAt(config, parsePointer(p) ?? []) !== undefined);
    const themes = themesWithoutStyle(draft, layerId);
    return [...keys, ...layerStyleFiles(draft, layerId), ...(themes ? [themes.path] : [])];
}

/**
 * What turning a layer into an image changes outside its configuration: the themes file without
 * the style its entries name, and the style files to remove.
 */
function imageEffects(draft: ProfileDraft, layerId: string): { set: DraftFile[]; gone: string[] } {
    const themes = themesWithoutStyle(draft, layerId);
    return { set: themes ? [themes] : [], gone: layerStyleFiles(draft, layerId) };
}

/** The files of a layer's styles folder, as its configuration names the folder. */
function layerStyleFiles(draft: ProfileDraft, layerId: string): string[] {
    const file = draft.files.get(layerConfigPath(layerId));
    const styles = file ? materialize(file, () => undefined)["styles"] : undefined;
    const named =
        styles && typeof styles === "object" && !Array.isArray(styles) ? styles["directory"] : null;
    const dir = typeof named === "string" && named ? named : "styles";
    const prefix = `${LAYERS_DIR}/${layerId}/${dir}/`;
    return [...draft.files.keys()].filter((p) => p.startsWith(prefix));
}

/**
 * The mapping file with a block of this name, or `null` when it already has one. A new block is
 * empty: its fields are filled in the `core/mapping` tab.
 */
function mappingBlock(draft: ProfileDraft, name: string): DraftFile | null {
    const pointer = formatPointer([name]);
    const existing = draft.files.get(MAPPING_FILE);
    if (existing) {
        const inBase = getAt(existing.base as JsonValue, [name]) !== undefined;
        if ((inBase && !existing.removed.has(pointer)) || existing.overrides.has(pointer)) {
            return null;
        }
    }
    return fileWithValue(existing ?? createFile(MAPPING_FILE, {}), pointer, { mapping: {} });
}

/**
 * Sets or removes the `realtime` complement of a layer's GeoJSON source.
 *
 * @param layerId - The layer; a string that is not an identifier is refused with an error.
 * @param realtime - The complement, or `null` to remove it.
 * @returns The command.
 * @throws {Error} When `layerId` is not an identifier.
 */
export function setRealtime(layerId: string, realtime: RealtimeDecl | null): Command {
    if (!isIdentifier(layerId)) throw new Error(`Invalid identifier: ${JSON.stringify(layerId)}`);
    const path = layerConfigPath(layerId);
    const value: JsonObject | null = realtime
        ? {
              enabled: true,
              source: realtime.source,
              url: realtime.url,
              ...(realtime.source === "polling" && realtime.intervalMs !== undefined
                  ? { intervalMs: realtime.intervalMs }
                  : {}),
          }
        : null;
    return {
        labelKey: realtime ? "studio.cmd.setRealtime" : "studio.cmd.removeRealtime",
        labelParams: { id: layerId },
        apply: (draft) => {
            const file = draft.files.get(path);
            if (!file) return draft;
            const next = value
                ? fileWithValue(file, "/data/realtime", value)
                : clearIfPresent(file, "/data/realtime");
            return next === file ? draft : withFiles(draft, [next]);
        },
    };
}

/**
 * Adds or replaces a data file that belongs to no layer source — the icon sprite.
 *
 * @param asset - The data file.
 * @param replacing - A folder whose other data files it replaces (`"icons"`: one sprite).
 * @returns The command; it changes nothing when the draft already holds this very description
 *   and nothing else to replace.
 */
export function putAsset(asset: DataAsset, replacing?: string): Command {
    return {
        labelKey: "studio.cmd.putAsset",
        labelParams: { path: asset.path },
        apply: (draft) => {
            const stale = replacing
                ? [...draft.assets.keys()].filter(
                      (p) => p.startsWith(`${replacing}/`) && p !== asset.path
                  )
                : [];
            if (draft.assets.get(asset.path) === asset && !stale.length) return draft;
            return withAssets(draft, [asset], stale);
        },
    };
}

/**
 * Puts the profile's icon sprite, and points the taxonomy module at it — one step of the history,
 * so undo takes both back. The module's file is created when the profile has none.
 *
 * @param asset - The sprite, under the icons folder.
 * @param profilesBase - Where the application reads profiles from, relative to its page (the
 *   host's profiles base path): the sprite's address is read by the page, not by the profile.
 * @returns The command; it changes nothing when the sprite and the address are already there.
 */
export function useSprite(asset: DataAsset, profilesBase: string): Command {
    const put = putAsset(asset, asset.path.slice(0, asset.path.indexOf("/")));
    const path = moduleFilePath("taxonomy");
    return {
        labelKey: "studio.cmd.putAsset",
        labelParams: { path: asset.path },
        target: ["icons"],
        apply: (draft) => {
            const next = put.apply(draft);
            const file = next.files.get(path) ?? createFile(path, {});
            const url = `${profilesBase}/${next.id}/${asset.path}`;
            const written = fileWithValue(file, "/icons/spriteUrl", url);
            if (written === file && next.files.has(path)) return next;
            return withFiles(next, [written]);
        },
    };
}

/**
 * Removes a data file.
 *
 * @param path - Its profile-relative path.
 * @returns The command; it changes nothing when the draft holds no such file.
 */
export function removeAsset(path: string): Command {
    return {
        labelKey: "studio.cmd.removeAsset",
        labelParams: { path },
        apply: (draft) => (draft.assets.has(path) ? withAssets(draft, [], [path]) : draft),
    };
}

/**
 * Takes a layer's data away: every source key of its configuration switched off, and the files of
 * its data folder removed — one step of the history, so undo gives both back.
 *
 * @param layerId - The layer.
 * @returns The command; it changes nothing when the layer has neither a source nor a data file.
 */
export function removeLayerData(layerId: string): Command {
    const path = layerConfigPath(layerId);
    const dataDir = `${layerDataDir(layerId)}/`;
    return {
        labelKey: "studio.cmd.removeLayerData",
        labelParams: { id: layerId },
        apply: (draft) => {
            const file = draft.files.get(path);
            if (!file) return draft;
            let next = file;
            for (const pointer of SOURCE_POINTERS) next = clearIfPresent(next, pointer);
            const stale = [...draft.assets.keys()].filter((p) => p.startsWith(dataDir));
            if (next === file && !stale.length) return draft;
            const withConfig = next === file ? draft : withFiles(draft, [next]);
            return stale.length ? withAssets(withConfig, [], stale) : withConfig;
        },
    };
}

/**
 * Takes the icon sprite away, and the taxonomy module's address of it — the inverse of
 * {@link useSprite}, in one step of the history.
 *
 * @param path - The sprite, under the icons folder.
 * @returns The command; it changes nothing when the draft holds no such file.
 */
export function removeSprite(path: string): Command {
    const taxonomy = moduleFilePath("taxonomy");
    return {
        labelKey: "studio.cmd.removeAsset",
        labelParams: { path },
        apply: (draft) => {
            if (!draft.assets.has(path)) return draft;
            const withoutFile = withAssets(draft, [], [path]);
            const file = draft.files.get(taxonomy);
            const next = file ? clearIfPresent(file, "/icons/spriteUrl") : undefined;
            return file && next && next !== file ? withFiles(withoutFile, [next]) : withoutFile;
        },
    };
}

/**
 * Switches a key off only when the file would carry it — as opened or as set — so that clearing
 * the families a layer does not use leaves no trace in the draft.
 */
function clearIfPresent(file: DraftFile, pointer: string): DraftFile {
    const keys = parsePointer(pointer);
    const inBase = keys !== null && getAt(file.base as JsonValue, keys) !== undefined;
    const set = [...file.overrides.keys()].some(
        (key) => key === pointer || key.startsWith(`${pointer}/`)
    );
    return inBase || set ? fileWithout(file, pointer) : file;
}

/** The data files of a draft that a layer's source may read: those of its data folder. */
export function layerAssets(draft: ProfileDraft, layerId: string): DataAsset[] {
    const dataDir = `${layerDataDir(layerId)}/`;
    return [...draft.assets.values()].filter((a) => a.path.startsWith(dataDir));
}
