/*!
 * @geoleaf-plugins/studio — opening a profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Opens a profile from the files of an archive or of a server: sorts them by the profile
 * structure, keeps the bytes of the data and companion files in the byte store, and builds the
 * draft. Where the files come from is the caller's business; what may come in is decided here and
 * in `domain/open-draft.ts`.
 */

import type { DataAsset } from "../domain/assets.js";
import { MAX_FILE_BYTES, MAX_PROFILE_BYTES } from "../domain/assets.js";
import type { ProfileDraft } from "../domain/draft.js";
import type { JsonValue } from "../domain/json.js";
import {
    type ByteEntry,
    type ReadEntry,
    type SetAside,
    draftFromFiles,
    mediaTypeOf,
    openedProfileId,
    readCollection,
    sortEntries,
} from "../domain/open-draft.js";
import { summarize } from "../domain/inspect.js";
import { PROFILE_FILE } from "../domain/paths.js";
import type { AssetStore } from "./persistence.js";

/** What reading an archive of a profile may cost — the byte limits of a draft, plus its JSON. */
export const PROFILE_ZIP_LIMITS = {
    maxEntries: 4000,
    maxEntryBytes: MAX_FILE_BYTES,
    maxTotalBytes: MAX_PROFILE_BYTES + 16 * 1024 * 1024,
    maxRatio: 200,
} as const;

/** What opening needs from outside the domain. */
export interface OpenDeps {
    /** The byte-store key of some bytes (their SHA-256). */
    digest(bytes: Uint8Array<ArrayBuffer>): Promise<string>;
    /** Where the bytes of the data and companion files are kept. */
    readonly store: AssetStore;
    /** Sanitises an SVG document; `null` when it cannot — then the icon is set aside. */
    sanitizeSvg(text: string): string | null;
}

/** What opening produced. */
export type OpenResult =
    | {
          readonly kind: "opened";
          readonly draft: ProfileDraft;
          /** Files not taken, with their reason, in the order read. */
          readonly setAside: readonly SetAside[];
          /** The compiled bundle the profile carried, for comparison with the sources. */
          readonly bundle?: JsonValue;
      }
    | { readonly kind: "refused"; readonly reason: "no-profile" | "too-large" };

/**
 * Drops the one folder an archive may wrap a profile in: `<id>/profile.json` reads as
 * `profile.json` when every entry sits under `<id>/`.
 *
 * @param entries - Entries named as the archive declares them.
 * @returns The entries with paths relative to the profile folder, and that folder's name when
 *   there was one.
 */
export function unwrapFolder(entries: readonly { name: string; bytes: Uint8Array }[]): {
    entries: ReadEntry[];
    folder?: string;
} {
    const plain = entries.map((e) => ({ path: e.name, bytes: e.bytes }));
    if (plain.some((e) => e.path === PROFILE_FILE)) return { entries: plain };
    const wrapped = plain.find((e) => /^[^/]+\/profile\.json$/.test(e.path));
    if (!wrapped) return { entries: plain };
    const folder = wrapped.path.slice(0, wrapped.path.indexOf("/"));
    const prefix = `${folder}/`;
    if (!plain.every((e) => e.path.startsWith(prefix))) return { entries: plain };
    return { entries: plain.map((e) => ({ ...e, path: e.path.slice(prefix.length) })), folder };
}

async function storeBytes(entry: ByteEntry, deps: OpenDeps): Promise<DataAsset | null> {
    let bytes = entry.bytes;
    const mediaType = mediaTypeOf(entry.path);
    if (mediaType === "image/svg+xml") {
        const text = new TextDecoder().decode(bytes);
        const clean = deps.sanitizeSvg(text);
        if (clean === null) return null;
        bytes = new TextEncoder().encode(clean);
    }
    const owned = new Uint8Array(bytes);
    const key = await deps.digest(owned);
    await deps.store.put(key, new Blob([owned], { type: mediaType }));
    // A GeoJSON data file gets the summary an import gives it: the inspector, the style
    // assistants and the preview's framing read it.
    const collection = entry.kind === "data" ? readCollection(owned) : null;
    return {
        path: entry.path,
        key,
        size: owned.byteLength,
        mediaType,
        ...(collection ? { summary: summarize(collection) } : {}),
    };
}

/**
 * Opens a profile from its files.
 *
 * @param entries - The files, paths relative to the profile folder.
 * @param fallbackId - The identifier taken when `profile.json` declares none usable — a valid
 *   identifier.
 * @param deps - Digest, byte store, SVG sanitiser.
 * @returns The draft with the files set aside, or why the files are not a profile.
 */
export async function openProfile(
    entries: readonly ReadEntry[],
    fallbackId: string,
    deps: OpenDeps
): Promise<OpenResult> {
    const sorted = sortEntries(entries);
    const profile = sorted.json.get(PROFILE_FILE);
    if (!profile) return { kind: "refused", reason: "no-profile" };
    const bytesTotal = sorted.bytes.reduce((sum, e) => sum + e.bytes.byteLength, 0);
    const oversized = sorted.bytes.some((e) => e.bytes.byteLength > MAX_FILE_BYTES);
    if (oversized || bytesTotal > MAX_PROFILE_BYTES)
        return { kind: "refused", reason: "too-large" };
    const setAside: SetAside[] = [...sorted.setAside];
    const assets: DataAsset[] = [];
    for (const entry of sorted.bytes) {
        const asset = await storeBytes(entry, deps);
        if (asset) assets.push(asset);
        else setAside.push({ path: entry.path, reason: "not-sanitized" });
    }
    const draft = draftFromFiles(openedProfileId(profile, fallbackId), sorted.json, assets);
    return {
        kind: "opened",
        draft,
        setAside,
        ...(sorted.bundle !== undefined ? { bundle: sorted.bundle } : {}),
    };
}
