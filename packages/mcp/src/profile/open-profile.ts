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
    type SetAside,
    type Validators,
    addModule,
    createEmptyDraft,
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
} from "@geoleaf/profile-kit";

import { RootError, readProfile } from "../profile-root.js";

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
 * Opens a profile of the folder.
 *
 * @param root - The launch root.
 * @param id - The profile identifier — its folder name.
 * @returns The draft, the bytes of its data files, and the files set aside. Rejects with the
 *   `RootError` of the folder: unknown profile, link, too large.
 */
export async function openProfile(root: string, id: string): Promise<OpenedProfile> {
    const { entries } = await readProfile(root, id);
    const sorted = sortEntries(entries);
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
 * @returns The asset, with a summary when the file is a feature collection.
 */
export function assetOf(path: string, bytes: Uint8Array): DataAsset {
    const collection =
        path.endsWith(".geojson") || path.endsWith(".json") ? readCollection(bytes) : null;
    return {
        path,
        key: sha256Hex(bytes),
        size: bytes.byteLength,
        mediaType: mediaTypeOf(path),
        ...(collection !== null ? { summary: summarize(collection) } : {}),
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
