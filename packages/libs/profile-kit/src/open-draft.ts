/*!
 * @geoleaf/profile-kit — a draft from the files of a profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Opening a profile — from an archive or from the server that serves it — ends here: a list of
 * files, each with its bytes, becomes a draft. Everything the list holds is untrusted: paths are
 * re-checked, JSON is parsed and sanitised, and a file the profile structure does not name is set
 * aside and reported, never kept on the quiet.
 *
 * The compiled bundle is never read as a source: the draft is the source files, and the bundle is
 * derived from them again when the profile is written out.
 */

import { type DataAsset, MAX_DATA_WEIGHT, MAX_DOCUMENTS_BYTES } from "./assets.js";
import { type DraftFile, type ProfileDraft, createFile } from "./draft.js";
import { type JsonObject, type JsonValue, isJsonObject, sanitizeParsed } from "./json.js";
import { PROFILE_FILE, isIdentifier, isSafeProfilePath } from "./paths.js";
import { type ProfileFileKind, profileFileKind } from "./profile-tree.js";

/** A file read from an archive or a server, before any check. */
export interface ReadEntry {
    /** Its path as the source declared it, relative to the profile folder. */
    readonly path: string;
    /** Its content. */
    readonly bytes: Uint8Array;
}

/** Why a file was not taken into the draft. */
type SetAsideReason =
    /** The path leaves the profile folder, or is absolute. */
    | "unsafe-path"
    /** The profile structure does not name it. */
    | "not-in-profile"
    /** A JSON file that does not parse, or is not an object. */
    | "invalid-json"
    /** The same path twice. */
    | "duplicate"
    /** A compiled bundle: derived again from the sources on write. */
    | "bundle"
    /** The README an export writes again, from the profile as it then is. */
    | "generated"
    /** An icon the sanitiser could not clean, or no sanitiser was available. */
    | "not-sanitized";

/** A file not taken into the draft, and why. */
export interface SetAside {
    readonly path: string;
    readonly reason: SetAsideReason;
}

/** A file kept as bytes — a data file or a companion — before its bytes are stored. */
export interface ByteEntry {
    readonly path: string;
    readonly bytes: Uint8Array;
    readonly kind: Extract<ProfileFileKind, "data" | "companion">;
}

/** The files of a profile, sorted by how the draft holds them. */
interface SortedEntries {
    /** The JSON documents, sanitised, by path. */
    readonly json: ReadonlyMap<string, JsonObject>;
    /** The files kept as bytes, in the order read. */
    readonly bytes: readonly ByteEntry[];
    /** The files not taken, in the order read. */
    readonly setAside: readonly SetAside[];
    /** The compiled bundle, parsed, when the profile carried one — for comparison only. */
    readonly bundle?: JsonValue;
}

const decoder = new TextDecoder("utf-8", { fatal: true });

/** Parses a JSON file into sanitised JSON; `undefined` when it does not parse. */
function parseJson(bytes: Uint8Array): JsonValue | undefined {
    try {
        // A byte-order mark is not JSON; some editors still write one.
        const text = decoder.decode(bytes).replace(/^\uFEFF/, "");
        return sanitizeParsed(JSON.parse(text));
    } catch {
        return undefined;
    }
}

/**
 * Reads a data file as a GeoJSON feature collection, for its summary.
 *
 * @param bytes - The file's bytes.
 * @returns The collection, sanitised; `null` when the file is not JSON or not a collection.
 */
export function readCollection(bytes: Uint8Array): JsonObject | null {
    const value = parseJson(bytes);
    return isJsonObject(value) &&
        value["type"] === "FeatureCollection" &&
        Array.isArray(value["features"])
        ? value
        : null;
}

/** Whether a data file would weigh too much once parsed ({@link MAX_DATA_WEIGHT}). */
function isTooDense(bytes: Uint8Array): boolean {
    let weight = 0;
    for (const byte of bytes) {
        if (byte === 0x7b) weight += 2;
        else if (byte === 0x5b) weight += 1;
    }
    return weight > MAX_DATA_WEIGHT;
}

/**
 * Tells whether reading the files of a profile would take far more memory than they weigh. To be
 * asked before {@link sortEntries}, which parses them, when the files come from someone else.
 *
 * @param entries - The files read, paths relative to the profile folder.
 * @returns `true` when the documents and icons together pass {@link MAX_DOCUMENTS_BYTES}, the
 *   compiled bundle passes it alone, or a data file passes
 *   {@link MAX_DATA_WEIGHT}.
 */
export function isTooCostlyToRead(entries: readonly ReadEntry[]): boolean {
    let documents = 0;
    for (const { path, bytes } of entries) {
        const kind = profileFileKind(path);
        const size = bytes.byteLength;
        if (kind === "json" || (kind !== null && path.endsWith(".svg"))) documents += size;
        if (kind === "bundle" && size > MAX_DOCUMENTS_BYTES) return true;
        if (documents > MAX_DOCUMENTS_BYTES) return true;
        if (kind === "data" && isTooDense(bytes)) return true;
    }
    return false;
}

/**
 * Sorts the files of a profile by how the draft holds them, setting aside every file it cannot.
 *
 * @param entries - The files read, paths relative to the profile folder.
 * @returns JSON documents, byte files, and the files set aside with their reason.
 */
export function sortEntries(entries: readonly ReadEntry[]): SortedEntries {
    const json = new Map<string, JsonObject>();
    const bytes: ByteEntry[] = [];
    const setAside: SetAside[] = [];
    const seen = new Set<string>();
    let bundle: JsonValue | undefined;
    for (const entry of entries) {
        const { path } = entry;
        if (!isSafeProfilePath(path)) {
            setAside.push({ path, reason: "unsafe-path" });
            continue;
        }
        if (seen.has(path)) {
            setAside.push({ path, reason: "duplicate" });
            continue;
        }
        seen.add(path);
        const kind = profileFileKind(path);
        if (kind === null) {
            setAside.push({ path, reason: "not-in-profile" });
        } else if (kind === "generated") {
            setAside.push({ path, reason: "generated" });
        } else if (kind === "bundle") {
            bundle ??= parseJson(entry.bytes);
            setAside.push({ path, reason: "bundle" });
        } else if (kind === "json") {
            const value = parseJson(entry.bytes);
            if (isJsonObject(value)) json.set(path, value);
            else setAside.push({ path, reason: "invalid-json" });
        } else {
            bytes.push({ path, bytes: entry.bytes, kind });
        }
    }
    return { json, bytes, setAside, ...(bundle !== undefined ? { bundle } : {}) };
}

/**
 * The identifier the opened profile takes: the one `profile.json` declares when it is a valid
 * identifier, otherwise the fallback.
 *
 * @param profile - The parsed `profile.json`, when there is one.
 * @param fallback - A valid identifier — the archive or folder name, made safe by the caller.
 * @returns A valid identifier.
 */
export function openedProfileId(profile: JsonObject | undefined, fallback: string): string {
    const declared = profile?.["id"];
    return typeof declared === "string" && isIdentifier(declared) ? declared : fallback;
}

/**
 * Builds the draft of an opened profile.
 *
 * @param id - The profile identifier ({@link openedProfileId}).
 * @param json - The JSON documents, sanitised, by path — `profile.json` among them.
 * @param assets - The byte files, already in the byte store.
 * @returns The draft: `profile.json` first, then the files in the order given. When the declared
 *   identifier was not usable, `profile.json` carries the one taken as a change, so it is written
 *   out with the profile.
 * @throws {Error} When `id` is not an identifier.
 */
export function draftFromFiles(
    id: string,
    json: ReadonlyMap<string, JsonObject>,
    assets: readonly DataAsset[]
): ProfileDraft {
    if (!isIdentifier(id)) throw new Error(`Invalid profile id: ${JSON.stringify(id)}`);
    const profile = json.get(PROFILE_FILE) ?? { id, label: id };
    const root = createFile(PROFILE_FILE, profile);
    const files = new Map<string, DraftFile>([
        [
            PROFILE_FILE,
            profile["id"] === id ? root : { ...root, overrides: new Map([["/id", id]]) },
        ],
    ]);
    for (const [path, base] of json)
        if (path !== PROFILE_FILE) files.set(path, createFile(path, base));
    const data = new Map<string, DataAsset>();
    for (const asset of assets) if (!files.has(asset.path)) data.set(asset.path, asset);
    return { id, files, assets: data };
}

/** Media types of the byte files, by extension. */
const MEDIA_TYPES: Readonly<Record<string, string>> = {
    geojson: "application/geo+json",
    json: "application/json",
    fgb: "application/flatgeobuf",
    csv: "text/csv",
    svg: "image/svg+xml",
    md: "text/markdown",
    txt: "text/plain",
    qml: "application/xml",
};

/**
 * The media type a byte file is served with.
 *
 * @param path - A path {@link profileFileKind} recognises as data or companion.
 * @returns Its media type; `application/octet-stream` for an extension the table lacks.
 */
export function mediaTypeOf(path: string): string {
    const ext = path.slice(path.lastIndexOf(".") + 1);
    return (Object.hasOwn(MEDIA_TYPES, ext) && MEDIA_TYPES[ext]) || "application/octet-stream";
}
