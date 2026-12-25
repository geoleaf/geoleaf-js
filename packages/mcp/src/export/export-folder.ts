/*!
 * @geoleaf/mcp — the folder an export is written in
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * An export folder is the user's to publish: they may have made it a repository, or put a domain
 * file in it. So an export removes only what an earlier export wrote, and says what it removed.
 *
 * Each export leaves a manifest ({@link EXPORT_MANIFEST}) listing its files. The next one reads it:
 * - no folder, or an empty one: the export is written beside its place and takes it in one rename;
 * - every file of the folder is listed: the same, the folder replaced whole;
 * - the folder holds files the manifest does not list: the export is written in place, file by
 *   file, the files of the earlier export that it no longer writes are removed, and the others
 *   are left where they are, named in the answer (`kept`);
 * - the folder holds files and no manifest that reads: the export is refused — nothing says which
 *   files are the server's to remove.
 *
 * An export written in place may be stopped on the way. Before its first file, the manifest is
 * written with what is under way beside what stands: each path (`pending`) and the digest of its
 * bytes. The next export takes a file at such a path for the server's only when its bytes are
 * those: one the user wrote there meanwhile is not.
 *
 * The manifest is a file on disk, so a third party's text: a path it lists is removed only when
 * the profile structure of the kit could have named it.
 */

import { createHash } from "node:crypto";

import { isSafeProfilePath } from "@geoleaf/profile-kit";

import { MAX_ITEMS, MAX_PATH, boundedText } from "../net/sniff.js";
import {
    EXPORT_DIR,
    EXPORT_MANIFEST,
    RootError,
    isLeftTemp,
    listUnder,
    readUnder,
    removeLeftTemp,
    removeUnder,
    replaceFolder,
    restoreFolder,
    writeUnder,
} from "../profile-root.js";
import { saidRestored } from "../profile/restored-note.js";
import { type Outcome, refuse } from "../tool.js";

/** What an export did to the folder it found. */
interface ExportWritten {
    /** Files of the earlier export that this one no longer writes, removed. */
    readonly removed: readonly string[];
    /** Files the server did not write, left in place — the first ones, and how many in all. */
    readonly kept: readonly string[];
    readonly keptCount: number;
}

/** What an export did, and the folder it first put back. */
interface ExportDone extends ExportWritten {
    /**
     * When a stopped export had set the folder aside and this one put it back: the names of the
     * other folders still aside. `null` when nothing was put back.
     */
    readonly restored: readonly string[] | null;
}

const digestOf = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

/**
 * The manifest of an export: the files it wrote, the manifest aside — and, while it is written in
 * place, the ones under way with their digests.
 */
function manifestBytes(
    files: Iterable<string>,
    pending?: ReadonlyMap<string, Uint8Array>
): Uint8Array {
    const manifest = {
        version: 1,
        files: [...files].sort(),
        ...(pending === undefined
            ? {}
            : { pending: Object.fromEntries([...pending].map(([p, b]) => [p, digestOf(b)])) }),
    };
    return new TextEncoder().encode(`${JSON.stringify(manifest, null, 2)}\n`);
}

/**
 * Whether a path a manifest lists is one an export can have written. The manifest is read, never
 * trusted: a hidden file or folder, the Apache recipe of a site aside, is not.
 */
function isExportPath(path: string): boolean {
    if (!isSafeProfilePath(path)) return false;
    return path === ".htaccess" || !path.split("/").some((s) => s.startsWith("."));
}

/** The digest of the file standing at a path of an export folder; `null` when none reads. */
async function standingDigest(root: string, id: string, path: string): Promise<string | null> {
    try {
        return digestOf(await readUnder(root, [EXPORT_DIR, id, ...path.split("/")]));
    } catch (err) {
        if (err instanceof RootError) return null;
        throw err;
    }
}

/** The files under way when an export was stopped that stand with the bytes it was to write. */
async function writtenUnderWay(root: string, id: string, pending: unknown): Promise<string[]> {
    if (typeof pending !== "object" || pending === null) return [];
    const found: string[] = [];
    for (const [path, digest] of Object.entries(pending)) {
        if (!isExportPath(path)) continue;
        if ((await standingDigest(root, id, path)) === digest) found.push(path);
    }
    return found;
}

/**
 * The files an earlier export wrote: those its manifest lists, and, when it was stopped on the
 * way, those of the files under way that stand as it wrote them; `null` when no manifest reads.
 */
async function earlierFiles(root: string, id: string): Promise<Set<string> | null> {
    let bytes: Uint8Array;
    try {
        bytes = await readUnder(root, [EXPORT_DIR, id, EXPORT_MANIFEST]);
    } catch (err) {
        if (err instanceof RootError) return null;
        throw err;
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
        return null;
    }
    const { files, pending } = (parsed ?? {}) as { files?: unknown; pending?: unknown };
    if (!Array.isArray(files)) return null;
    const listed = files.filter((f): f is string => typeof f === "string" && isExportPath(f));
    return new Set([...listed, ...(await writtenUnderWay(root, id, pending))]);
}

/** What stands in an export folder, once the temporary files of a stopped write are gone. */
async function standingFiles(root: string, id: string): Promise<string[]> {
    const kept: string[] = [];
    for (const path of (await listUnder(root, [EXPORT_DIR, id])) ?? []) {
        if (isLeftTemp(path) && (await removeLeftTemp(root, [EXPORT_DIR, id], path))) continue;
        kept.push(path);
    }
    return kept;
}

/**
 * Writes an export under `_export/<id>/`. A folder that a stopped export had set aside is put back
 * first, and judged like any other: what the user had put in it stays.
 *
 * @param root - The launch root.
 * @param id - The profile identifier.
 * @param files - The files of the export, by path.
 * @returns What was put back, removed and left in place; a refusal (`unknown-files`) when the
 *   folder holds files and no manifest of an earlier export, or a file the server did not write
 *   at a path this export writes — then nothing is written, and the refusal says when the folder
 *   was put back. Rejects with the `RootError` of the folder.
 */
export async function writeExport(
    root: string,
    id: string,
    files: ReadonlyMap<string, Uint8Array>
): Promise<ExportDone | Outcome> {
    const restored = await restoreFolder(root, [EXPORT_DIR], id);
    const written = await writeOver({ root, id, isRestored: restored !== null }, files);
    if (!("ok" in written)) return { ...written, restored };
    return restored === null ? written : saidRestored(written, `${EXPORT_DIR}/${id}`, restored);
}

/** Writes an export over what stands in its folder, as the head of this module says. */
async function writeOver(
    { root, id, isRestored }: { root: string; id: string; isRestored: boolean },
    files: ReadonlyMap<string, Uint8Array>
): Promise<ExportWritten | Outcome> {
    const all = new Map(files);
    all.set(EXPORT_MANIFEST, manifestBytes(files.keys()));
    const standing = await standingFiles(root, id);
    if (standing.length === 0) {
        await replaceFolder(root, [EXPORT_DIR], id, all, isRestored);
        return { removed: [], kept: [], keptCount: 0 };
    }
    const earlier = await earlierFiles(root, id);
    if (earlier === null) {
        return refuse(
            "unknown-files",
            "the export folder holds files this server has no record of writing (see details.files): move or remove that folder, then export again — the server removes only what an earlier export listed",
            {
                folder: `${EXPORT_DIR}/${id}`,
                files: standing.slice(0, MAX_ITEMS).map((f) => boundedText(f, MAX_PATH)),
                fileCount: standing.length,
            }
        );
    }
    const removed = [...earlier].filter((f) => !files.has(f) && standing.includes(f)).sort();
    const foreign = standing.filter((f) => f !== EXPORT_MANIFEST && !earlier.has(f));
    if (foreign.length === 0) {
        await replaceFolder(root, [EXPORT_DIR], id, all, isRestored);
        return { removed, kept: [], keptCount: 0 };
    }
    // A file the server did not write, where this export writes one: the user's, not replaced.
    const clash = foreign.filter((f) => files.has(f));
    if (clash.length > 0) {
        return refuse(
            "unknown-files",
            "the export folder holds files this server did not write where this export writes its own (see details.files): move or remove them, then export again",
            {
                folder: `${EXPORT_DIR}/${id}`,
                files: clash.slice(0, MAX_ITEMS).map((f) => boundedText(f, MAX_PATH)),
                fileCount: clash.length,
            }
        );
    }
    // First what stands and what is under way, last what was written: stopped between the two, the
    // next export still knows which files are the server's.
    const manifest = [EXPORT_DIR, id, EXPORT_MANIFEST];
    await writeUnder(root, manifest, manifestBytes(earlier, files));
    for (const [path, bytes] of files) {
        await writeUnder(root, [EXPORT_DIR, id, ...path.split("/")], bytes);
    }
    for (const path of removed) await removeUnder(root, [EXPORT_DIR, id, ...path.split("/")]);
    await writeUnder(root, manifest, manifestBytes(files.keys()));
    return {
        removed,
        kept: foreign.slice(0, MAX_ITEMS).map((f) => boundedText(f, MAX_PATH)),
        keptCount: foreign.length,
    };
}
