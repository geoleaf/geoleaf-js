/*!
 * @geoleaf-plugins/studio — the draft as stored, and back
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A draft written to storage and read back. Reading back is reading untrusted input: the store
 * is shared with every page of the same origin, so a restored snapshot passes the same filters as
 * a file the user dropped — identifiers, paths, JSON — and the slightest doubt drops it whole.
 */

import { type DataAsset, readAsset } from "./assets.js";
import { type DraftFile, type ProfileDraft } from "./draft.js";
import { type JsonObject, type JsonValue, isJsonObject, sanitizeJson } from "./json.js";
import { isKeyPointer } from "./json-pointer.js";
import { isIdentifier, isSafeProfilePath } from "./paths.js";

/**
 * Version of the snapshot format. Version 1 had no data files and is still restored, with none;
 * a snapshot of any other version is not restored.
 */
const SNAPSHOT_VERSION = 2;
const READABLE_VERSIONS: readonly unknown[] = [1, SNAPSHOT_VERSION];

/** A file as stored: plain JSON, the overrides as entries, the keys switched off as a list. */
interface FileSnapshot {
    path: string;
    base: JsonObject;
    overrides: Array<[string, JsonValue]>;
    removed: string[];
}

/** A draft as stored. */
export interface DraftSnapshot {
    version: number;
    id: string;
    files: FileSnapshot[];
    /** The data files' descriptions — never their bytes, which the byte store keeps. */
    assets: DataAsset[];
}

/**
 * Turns a draft into plain, storable JSON.
 *
 * @param draft - The draft.
 * @returns Its snapshot.
 */
export function toSnapshot(draft: ProfileDraft): DraftSnapshot {
    return {
        version: SNAPSHOT_VERSION,
        id: draft.id,
        files: [...draft.files.values()].map((file) => ({
            path: file.path,
            base: file.base as JsonObject,
            overrides: [...file.overrides],
            removed: [...file.removed],
        })),
        assets: [...draft.assets.values()],
    };
}

/**
 * Rebuilds a draft from a stored snapshot.
 *
 * @param value - What the store returned — anything.
 * @returns The draft, or `null` when the snapshot is of another version or fails any check.
 */
export function fromSnapshot(value: unknown): ProfileDraft | null {
    const clean = sanitizeJson(value);
    if (!isJsonObject(clean) || !READABLE_VERSIONS.includes(clean.version)) return null;
    const { id, files, assets = [] } = clean;
    if (typeof id !== "string" || !isIdentifier(id) || !Array.isArray(files)) return null;
    if (!Array.isArray(assets)) return null;
    const out = new Map<string, DraftFile>();
    for (const entry of files) {
        const file = readFile(entry);
        if (!file || out.has(file.path)) return null;
        out.set(file.path, file);
    }
    const data = new Map<string, DataAsset>();
    for (const entry of assets) {
        const asset = readAsset(entry);
        // A data file may not share its path with a JSON file, nor with another data file.
        if (!asset || data.has(asset.path) || out.has(asset.path)) return null;
        data.set(asset.path, asset);
    }
    return { id, files: out, assets: data };
}

function readFile(entry: JsonValue): DraftFile | null {
    if (!isJsonObject(entry)) return null;
    const { path, base, overrides, removed = [] } = entry;
    if (typeof path !== "string" || !isSafeProfilePath(path)) return null;
    if (!isJsonObject(base) || !Array.isArray(overrides) || !Array.isArray(removed)) return null;
    const map = new Map<string, JsonValue>();
    for (const pair of overrides) {
        if (!Array.isArray(pair) || pair.length !== 2 || !isKeyPointer(pair[0])) return null;
        map.set(pair[0], pair[1] as JsonValue);
    }
    const off = new Set<string>();
    for (const pointer of removed) {
        if (!isKeyPointer(pointer)) return null;
        off.add(pointer);
    }
    return { path, base, overrides: map, removed: off };
}
