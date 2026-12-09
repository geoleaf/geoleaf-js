/*!
 * @geoleaf-plugins/studio — commands that declare where a layer's data comes from
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Declaring a source is ONE step of the history, whatever it touches: the keys of every other
 * family switched off, the keys of the new one written, and the layer's data files replaced. A
 * layer holds one source; undo gives the previous one back whole.
 */

import { type DataAsset, layerDataDir } from "../assets.js";
import { createFile, type DraftFile, type ProfileDraft } from "../draft.js";
import { formatPointer, getAt, parsePointer } from "../json-pointer.js";
import { type JsonObject, type JsonValue } from "../json.js";
import { CORE_DIR, isIdentifier, layerConfigPath } from "../paths.js";
import { type SourceDecl, SOURCE_POINTERS, readsGeoJson, sourceEntries } from "../source.js";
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
 * @returns The command; it changes nothing when the layer does not exist. A source that names a
 *   `mapping` block also creates the profile's mapping file and the block when they are missing.
 * @throws {Error} When `layerId` or the mapping block's name is not an identifier, or `asset` lies
 *   outside the layer.
 */
export function declareSource(layerId: string, decl: SourceDecl, asset?: DataAsset): Command {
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
    const cleared = SOURCE_POINTERS.filter(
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
            const stale = [...draft.assets.keys()].filter(
                (p) => p.startsWith(dataDir) && p !== asset?.path
            );
            const kept = asset && draft.assets.get(asset.path) === asset;
            const block = mapping === undefined ? null : mappingBlock(draft, mapping);
            if (next === file && !block && !stale.length && (!asset || kept)) return draft;
            const changed = [...(next === file ? [] : [next]), ...(block ? [block] : [])];
            const withConfig = changed.length ? withFiles(draft, changed) : draft;
            return withAssets(withConfig, asset && !kept ? [asset] : [], stale);
        },
    };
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
