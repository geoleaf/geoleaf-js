/*!
 * @geoleaf/mcp — a changed draft, validated, then written
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The one way a tool changes a profile on disk. The changed draft is compiled by the kit, which
 * validates it first: a draft the schemas or the checks refuse writes nothing, and the tool hands
 * the findings back. Only a compiled profile is written — its documents, its bundle, its data
 * files — and what it no longer names is removed: an earlier bundle, a data file a layer dropped.
 *
 * A file the opening set aside is left where it is: the server did not make it, so it neither
 * removes it nor writes over it. The kit starts a document it could not read afresh — a
 * `layers.json` with one comma too many becomes an empty list — and writing that over the file
 * would lose every layer it held without a word. A save that would write a set-aside path is
 * refused whole, before any write, naming the file as data; only a compiled bundle, which the
 * opening sets aside because it is derived again, may be replaced.
 */

import {
    type CompiledProfile,
    type ProfileDraft,
    compileProfile,
    sourceText,
} from "@geoleaf/profile-kit";

import { RootError, removeProfileFile, writeProfileFile } from "../profile-root.js";
import type { ToolJson } from "../tool.js";
import { validationJson } from "./findings.js";
import { type OpenedProfile, compileDeps } from "./open-profile.js";

/** What a save did, or the validation that stopped it. */
type SaveOutcome =
    | {
          readonly kind: "saved";
          /** The bundle written, next to `profile.json`. */
          readonly bundleFile: string;
          /** Every file written, then every file removed, profile-relative. */
          readonly written: readonly string[];
          readonly removed: readonly string[];
          /** The warnings validation left, as the client reads them. */
          readonly warnings: ToolJson;
          /** The profile as compiled — what a preview showing it boots. */
          readonly compiled: CompiledProfile;
      }
    | { readonly kind: "blocked"; readonly validation: ToolJson };

/** The name the kit gives a compiled bundle. */
const BUNDLE_NAME = /^profile-bundle\.[0-9a-f]{16}\.json$/;

/**
 * Every file of a compiled profile, as it is written: its documents, its bundle, and the bytes of
 * each data file it names.
 *
 * @param profile - The compiled profile.
 * @param added - The bytes of data files a change brings, by profile-relative path.
 * @param kept - The bytes the profile already had, by profile-relative path.
 * @returns The files, by profile-relative path.
 * @throws {Error} When a data file the profile names has no bytes in either map — a defect of the
 *   tool that changed the draft, not of the profile.
 */
export function compiledFiles(
    profile: CompiledProfile,
    added: ReadonlyMap<string, Uint8Array>,
    kept: ReadonlyMap<string, Uint8Array>
): Map<string, Uint8Array> {
    const encoder = new TextEncoder();
    const files = new Map<string, Uint8Array>();
    for (const [path, json] of profile.sources) files.set(path, encoder.encode(sourceText(json)));
    files.set(profile.bundleFile, encoder.encode(profile.bundleText));
    for (const asset of profile.assets) {
        const bytes = added.get(asset.path) ?? kept.get(asset.path);
        if (bytes === undefined) throw new Error(`No bytes for the data file "${asset.path}"`);
        files.set(asset.path, bytes);
    }
    return files;
}

/**
 * Validates a changed draft and, when it passes, writes it over the profile it was opened from.
 *
 * @param root - The launch root.
 * @param opened - The profile as it was opened, for its bytes and the files it had.
 * @param next - The changed draft.
 * @param added - The bytes of data files the change brings, by profile-relative path.
 * @returns What was written and removed, or the validation that blocked the change — then nothing
 *   is written. Rejects with a `RootError` `set-aside` when the change would write over a file the
 *   opening set aside (a JSON document that does not parse, a file the structure does not name…)
 *   — then nothing is written —, and with the folder's own refusals otherwise.
 */
export async function saveProfile(
    root: string,
    opened: OpenedProfile,
    next: ProfileDraft,
    added: ReadonlyMap<string, Uint8Array> = new Map()
): Promise<SaveOutcome> {
    const compiled = await compileProfile(next, await compileDeps());
    if (compiled.kind === "blocked") {
        return { kind: "blocked", validation: validationJson(compiled.validation) };
    }
    const profile = compiled.profile;
    const files = compiledFiles(profile, added, opened.bytes);
    refuseSetAside(opened, files);
    // The folder it was opened from: `profile.json` may name another id, and a copied folder keeps
    // its source's — writing under that id would change the source.
    for (const [path, bytes] of files) await writeProfileFile(root, opened.folder, path, bytes);
    const removed = opened.paths.filter((path) => !files.has(path) && ownedByDraft(opened, path));
    for (const path of removed) await removeProfileFile(root, opened.folder, path);
    const validation = validationJson(profile.validation);
    return {
        kind: "saved",
        bundleFile: profile.bundleFile,
        written: [...files.keys()],
        removed,
        warnings: validation["warnings"] ?? [],
        compiled: profile,
    };
}

/**
 * Refuses a save that would write over a file the opening set aside, before anything is written.
 * A bundle is the one exception: it is set aside because it is derived again, and it is.
 */
function refuseSetAside(opened: OpenedProfile, files: ReadonlyMap<string, Uint8Array>): void {
    for (const { path, reason } of opened.setAside) {
        if (reason === "bundle" || !files.has(path)) continue;
        throw new RootError(
            "set-aside",
            "The change would write over a file set aside when the profile was opened: correct or move that file, then try again.",
            `${opened.folder}/${path}`,
            reason
        );
    }
}

/** A file the server may remove: one the draft held, or an earlier bundle. */
function ownedByDraft(opened: OpenedProfile, path: string): boolean {
    return opened.draft.files.has(path) || opened.bytes.has(path) || BUNDLE_NAME.test(path);
}
