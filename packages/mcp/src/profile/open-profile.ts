/*!
 * @geoleaf/mcp — a profile folder, opened as a draft
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Opens a profile of the folder the way the studio opens an archive: the files are sorted by the
 * kit's structure (`sortEntries`), the data files become assets keyed by their SHA-256 and
 * summarised when they are feature collections, and the kit builds the draft. A file the
 * structure does not name is set aside, and said so.
 *
 * The draft is what every tool reads and changes; the bytes stay here, by path, for the export.
 */

import { createHash } from "node:crypto";

import {
    type DataAsset,
    type Descriptor,
    type JsonObject,
    type ProfileDraft,
    type ReadEntry,
    type SetAside,
    type Validators,
    addModule,
    createEmptyDraft,
    PROFILE_FILE,
    draftFromFiles,
    layerConfigPath,
    materialize,
    loadDescriptor,
    loadValidators,
    mediaTypeOf,
    openedProfileId,
    readCollection,
    sortEntries,
    summarize,
    summarizeFlatGeobuf,
} from "@geoleaf/profile-kit";

import { nestedTooDeep } from "../data/data-table.js";
import { RootError, isSetAside, readProfile } from "../profile-root.js";
import { activeSvgFile } from "./svg-check.js";

/** A profile of the folder, opened. */
export interface OpenedProfile {
    /** Its folder name under the root — where it is written back. */
    readonly folder: string;
    readonly draft: ProfileDraft;
    /** The bytes of each data or companion file, by profile-relative path. */
    readonly bytes: ReadonlyMap<string, Uint8Array>;
    /** The files not taken into the draft, and why. */
    readonly setAside: readonly SetAside[];
    /** Every file the folder held, profile-relative. */
    readonly paths: readonly string[];
}

/**
 * The hexadecimal SHA-256 of some bytes — the key the kit stores a data file under.
 *
 * @param bytes - The content.
 * @returns 64 lowercase hexadecimal digits.
 */
function sha256Hex(bytes: Uint8Array): string {
    return createHash("sha256").update(bytes).digest("hex");
}

/**
 * The files of a profile folder. One that is not there but that a stopped write set aside is said
 * so: a tool that only reads does not hold the folder's lock, so it moves nothing.
 */
async function entriesOf(root: string, id: string): Promise<readonly ReadEntry[]> {
    const { entries } = await readProfile(root, id).catch((err: unknown) => {
        if (err instanceof RootError && err.code === "no-profile") return { entries: [] };
        throw err;
    });
    if (entries.length > 0) return entries;
    // A folder that exists and holds nothing is not a profile yet: one may be created there.
    throw new RootError(
        "no-profile",
        (await isSetAside(root, id))
            ? "A write stopped midway set this profile aside, whole: the next change to it (add_layer, set_map…) puts it back, then this tool reads it."
            : "No profile of that name in the folder.",
        id
    );
}

/**
 * Opens a profile of the folder.
 *
 * @param root - The launch root.
 * @param id - The profile identifier — its folder name.
 * @returns The draft, the bytes of its data files, and the files set aside. Rejects with the
 *   `RootError` of the folder: unknown profile — the message says when a stopped write set it
 *   aside —, link, too large.
 */
export async function openProfile(root: string, id: string): Promise<OpenedProfile> {
    const entries = await entriesOf(root, id);
    const sorted = sortEntries(entries);
    // Before anything is read into a draft, and so before any write: a folder that holds files
    // without a `profile.json` that reads as a JSON object is somebody else's.
    if (!sorted.json.has(PROFILE_FILE)) {
        throw new RootError(
            "not-a-profile",
            "The folder holds files but no readable profile.json: it is not a GeoLeaf profile, and the server neither reads nor writes it. Choose another profile name, or an empty folder.",
            id
        );
    }
    const bytes = new Map<string, Uint8Array>();
    const assets: DataAsset[] = sorted.bytes.map((entry) => {
        bytes.set(entry.path, entry.bytes);
        return assetOf(entry.path, entry.bytes);
    });
    const draftId = openedProfileId(sorted.json.get("profile.json"), id);
    return {
        folder: id,
        draft: draftFromFiles(draftId, sorted.json, assets),
        bytes,
        setAside: sorted.setAside,
        paths: entries.map((e) => e.path),
    };
}

/**
 * The module every new profile starts with: the button that downloads the map as a PDF or an
 * image. `set_map` takes it away, or adds it to a profile made before.
 */
export const EXPORT_MODULE = "print";

/**
 * Opens a profile of the folder, or starts it when it does not exist yet — a profile is created
 * by its first layer, with the map's export button.
 *
 * @param root - The launch root.
 * @param id - The profile identifier.
 * @returns The opened profile, or the kit's empty draft under that identifier with the export
 *   module. Rejects with the `RootError` of the folder for anything but a missing profile.
 */
export async function openOrCreate(root: string, id: string): Promise<OpenedProfile> {
    try {
        return await openProfile(root, id);
    } catch (err) {
        if (!(err instanceof RootError) || err.code !== "no-profile") throw err;
        return {
            folder: id,
            draft: addModule(EXPORT_MODULE).apply(createEmptyDraft(id)),
            bytes: new Map(),
            setAside: [],
            paths: [],
        };
    }
}

/**
 * Describes a data file as the draft records it.
 *
 * @param path - Its profile-relative path.
 * @param bytes - Its content.
 * @returns The asset, with a summary when the file is a feature collection, and where it lies when it is a
 *   FlatGeobuf. Throws a `RootError`:
 *   `too-deep` for a JSON file nested deeper than a map's data, `active-svg` for an SVG that
 *   holds a script, an event handler, an embedded document or a link outside the file, or that is
 *   not plain UTF-8.
 */
export function assetOf(path: string, bytes: Uint8Array): DataAsset {
    const isJson = path.endsWith(".geojson") || path.endsWith(".json");
    // Before it is parsed: the kit's reader has no bound of its own.
    if (isJson && nestedTooDeep(new TextDecoder().decode(bytes))) {
        throw new RootError(
            "too-deep",
            "A data file nests arrays and objects deeper than a map's data does.",
            path
        );
    }
    // Before it is recorded: an SVG is served again from the origin that publishes the profile.
    const active = path.endsWith(".svg") ? activeSvgFile(bytes) : null;
    if (active !== null) {
        throw new RootError(
            "active-svg",
            `An SVG file holds ${active}: active content is not part of a profile. Remove the file, or clean it (the studio does when it imports one).`,
            path
        );
    }
    const collection = isJson ? readCollection(bytes) : null;
    const summary = collection !== null ? summarize(collection) : summarizeFlatGeobuf(bytes);
    return {
        path,
        key: sha256Hex(bytes),
        size: bytes.byteLength,
        mediaType: mediaTypeOf(path),
        ...(summary !== null ? { summary } : {}),
    };
}

/**
 * What the kit needs to validate and compile: the descriptor, the compiled schemas, a digest.
 *
 * @returns The dependencies of `compileProfile`.
 */
export async function compileDeps(): Promise<{
    descriptor: Descriptor;
    validators: Validators;
    digest(bytes: Uint8Array): Promise<string>;
}> {
    const [descriptor, validators] = await Promise.all([loadDescriptor(), loadValidators()]);
    return { descriptor, validators, digest: (bytes) => Promise.resolve(sha256Hex(bytes)) };
}

/**
 * The configuration of a layer as it stands in the draft — the file as opened with every change
 * applied, defaults kept.
 *
 * @param draft - The draft.
 * @param layer - The layer identifier.
 * @returns Its `<id>_config.json`, or an empty object when the layer has none.
 */
export function layerConfig(draft: ProfileDraft, layer: string): JsonObject {
    const file = draft.files.get(layerConfigPath(layer));
    return file ? materialize(file, () => undefined) : {};
}
