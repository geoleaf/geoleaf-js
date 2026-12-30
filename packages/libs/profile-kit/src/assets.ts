/*!
 * @geoleaf/profile-kit — the data files of a draft
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A data file of the profile — a layer's GeoJSON or FlatGeobuf, the icon sprite — is not JSON
 * the forms edit: it is bytes, possibly tens of megabytes. The draft therefore holds only its
 * description, and the bytes live beside it under a key, in a store the adapters own. Rewriting
 * the draft after each keystroke never rewrites the data.
 *
 * The key names the CONTENT, not the file: the same bytes imported twice share one entry, and a
 * description restored from storage cannot point at bytes it did not describe.
 */

import { type JsonObject } from "./json.js";
import { profileFileKind } from "./profile-tree.js";
import { LAYERS_DIR, isIdentifier, isSafeProfilePath } from "./paths.js";

/** Largest data file accepted, in bytes — checked on its declared size, before any read. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/** Largest total of the data files of one profile, in bytes. */
export const MAX_PROFILE_BYTES = 200 * 1024 * 1024;

/**
 * Largest total of what opening a profile parses whole, in bytes: its JSON documents and its SVG
 * icons. Parsed, a document made for it takes twenty times its size in memory; the documents of a
 * large profile weigh well under one megabyte.
 */
export const MAX_DOCUMENTS_BYTES = 4 * 1024 * 1024;

/**
 * What one data file may weigh once parsed, counted on its brackets before it is: an object counts
 * for two, an array for one. Points without a property, or lines of positions, at four decimals
 * fill a file at {@link MAX_FILE_BYTES} without reaching it; a file of empty objects, which takes
 * gigabytes once parsed, does.
 */
export const MAX_DATA_WEIGHT = 4_000_000;

/** The folder of the icon sprite. */
export const ICONS_DIR = "icons";

/** A byte-store key: the hexadecimal SHA-256 of the bytes. */
const ASSET_KEY = /^[0-9a-f]{64}$/;

/** What a data file is, as the draft knows it. */
export interface DataAsset {
    /** Profile-relative path (`layers/<id>/data/<name>.geojson`, `icons/<name>.svg`). */
    readonly path: string;
    /** Key of its bytes in the byte store — the SHA-256 of the bytes, in hexadecimal. */
    readonly key: string;
    /** Size in bytes. */
    readonly size: number;
    /** Media type the file is served with. */
    readonly mediaType: string;
    /** Format it was converted from (`"gpx"`, `"csv"`…), when it was converted on import. */
    readonly convertedFrom?: string;
    /** What the inspector read in it, for a feature collection. */
    readonly summary?: JsonObject;
}

/**
 * Tells whether a string can be a byte-store key.
 *
 * @param value - The candidate key.
 * @returns `true` for 64 lowercase hexadecimal digits.
 */
function isAssetKey(value: string): boolean {
    return ASSET_KEY.test(value);
}

/**
 * The data folder of a layer.
 *
 * @param layerId - A checked identifier.
 * @returns `layers/<id>/data`.
 */
export function layerDataDir(layerId: string): string {
    return `${LAYERS_DIR}/${layerId}/data`;
}

/**
 * Turns the name of a dropped file into a file name the profile can carry: lowercase letters,
 * digits and hyphens, the extension chosen on import — never the one the file declared.
 *
 * @param original - The name of the dropped file, as the browser gave it.
 * @param extension - The extension of what is written (`"geojson"`, `"fgb"`, `"svg"`).
 * @returns A name such as `stations-velo.geojson`; `data.<ext>` when nothing usable is left.
 * @example
 * assetFileName("Stations Vélo (2026).GPX", "geojson"); // "stations-velo-2026.geojson"
 */
export function assetFileName(original: string, extension: string): string {
    // The name only: a browser gives none, but a name read from an archive may carry folders.
    const name = original.slice(
        Math.max(original.lastIndexOf("/"), original.lastIndexOf("\\")) + 1
    );
    const dot = name.lastIndexOf(".");
    const stem = (dot > 0 ? name.slice(0, dot) : name)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64)
        .replace(/-+$/, "");
    return `${isIdentifier(stem) ? stem : "data"}.${extension}`;
}

/**
 * Total size of the data files of a draft.
 *
 * @param assets - The draft's data files.
 * @param replaced - Tells the paths not to count — the files an import is about to replace.
 * @returns The sum of their sizes, in bytes.
 */
export function totalAssetBytes(
    assets: ReadonlyMap<string, DataAsset>,
    replaced: (path: string) => boolean = () => false
): number {
    let total = 0;
    for (const asset of assets.values()) if (!replaced(asset.path)) total += asset.size;
    return total;
}

/**
 * Checks a data file description read back from storage — untrusted input.
 *
 * @param value - The stored description.
 * @returns The description, or `null` when any field fails its check.
 */
export function readAsset(value: unknown): DataAsset | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const { path, key, size, mediaType, convertedFrom, summary } = value as Record<string, unknown>;
    if (!isStoredPath(path) || typeof key !== "string" || !isAssetKey(key)) return null;
    if (!isStoredSize(size) || typeof mediaType !== "string" || mediaType.length > 100) return null;
    if (convertedFrom !== undefined && typeof convertedFrom !== "string") return null;
    if (summary !== undefined && !isPlainObject(summary)) return null;
    return {
        path,
        key,
        size,
        mediaType,
        ...(typeof convertedFrom === "string" ? { convertedFrom } : {}),
        ...(summary !== undefined ? { summary: summary as JsonObject } : {}),
    };
}

function isStoredPath(path: unknown): path is string {
    return typeof path === "string" && isSafeProfilePath(path) && isAssetPath(path);
}

function isStoredSize(size: unknown): size is number {
    return (
        typeof size === "number" && Number.isInteger(size) && size >= 0 && size <= MAX_FILE_BYTES
    );
}

function isPlainObject(value: unknown): boolean {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Tells whether a path can hold bytes of the store: a layer's data file, the icon sprite, or a
 * companion file kept with the profile — the list `profileFileKind` holds.
 *
 * @param path - A safe profile-relative path.
 * @returns `true` for a data or companion path of a profile.
 */
function isAssetPath(path: string): boolean {
    const kind = profileFileKind(path);
    return kind === "data" || kind === "companion";
}

/**
 * Where the bytes of the data files are kept, by the key the draft records — the SHA-256 of the
 * content. Written once at import, never rewritten: the same key always names the same bytes.
 */
export interface AssetStore {
    /** The bytes under a key, or `undefined` when there are none. Rejects when storage fails. */
    get(key: string): Promise<Blob | undefined>;
    /** Keeps bytes under their key. */
    put(key: string, bytes: Blob): Promise<void>;
    /** Forgets every key not in `keep` — called when no history can refer to them any more. */
    prune(keep: ReadonlySet<string>): Promise<void>;
}
