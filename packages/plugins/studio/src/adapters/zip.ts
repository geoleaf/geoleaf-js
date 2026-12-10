/*!
 * @geoleaf-plugins/studio — zip archives
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Reads and writes the zip archive of a profile, through fflate.
 *
 * 🛑 **An archive is read in a stream, and its limits count the bytes actually produced.** The
 * sizes an archive declares are written by whoever made it: fflate's one-shot reader allocates
 * the declared size and silently truncates anything longer, so a declared size can neither bound
 * the work nor prove the content whole. Here every entry is inflated chunk by chunk, the real
 * count is checked against the limits as it grows — the reading stops at the first byte past one
 * — and an entry whose real size differs from its declared one refuses the whole archive.
 *
 * Synchronous on purpose: fflate's asynchronous variants start a worker from a `blob:` address,
 * which the application's content security policy refuses.
 */

import { Unzip, UnzipInflate, zipSync } from "fflate";

/** What reading an archive may cost. */
interface ZipLimits {
    /** Most entries, folders included. */
    readonly maxEntries: number;
    /** Most bytes one entry may produce. */
    readonly maxEntryBytes: number;
    /** Most bytes all entries together may produce. */
    readonly maxTotalBytes: number;
    /** Highest produced-to-compressed ratio, checked past {@link RATIO_FLOOR} produced bytes. */
    readonly maxRatio: number;
}

/** Below this many produced bytes, no ratio is held against an entry: small files compress well. */
const RATIO_FLOOR = 1024 * 1024;

/** Why an archive was refused. */
type ZipRefusal =
    | "not-a-zip"
    | "too-many-entries"
    | "entry-too-large"
    | "archive-too-large"
    | "ratio"
    | "size-mismatch"
    | "corrupt";

/** Thrown when an archive is refused; nothing it held is returned. */
export class ZipRefusedError extends Error {
    /**
     * @param reason - Why the archive was refused.
     */
    constructor(readonly reason: ZipRefusal) {
        super(`Zip archive refused: ${reason}`);
        this.name = "ZipRefusedError";
    }
}

/** A file of an archive: its name as the archive declares it, and its bytes. */
export interface ZipEntry {
    readonly name: string;
    readonly bytes: Uint8Array;
}

function concat(chunks: readonly Uint8Array[], size: number): Uint8Array {
    if (chunks.length === 1 && chunks[0]) return chunks[0];
    const out = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) {
        out.set(chunk, at);
        at += chunk.length;
    }
    return out;
}

/** The limit an entry crosses with `size` produced bytes, if any. */
function crossed(
    limits: ZipLimits,
    size: number,
    total: number,
    compressed: number | undefined
): ZipRefusal | null {
    if (size > limits.maxEntryBytes) return "entry-too-large";
    if (total > limits.maxTotalBytes) return "archive-too-large";
    const ratioHeld = size > RATIO_FLOOR && compressed !== undefined;
    return ratioHeld && size > limits.maxRatio * Math.max(compressed, 1) ? "ratio" : null;
}

/** Bytes handed to the streaming reader at a time. */
const PUSH_SLICE = 64 * 1024;

/**
 * Reads the files of a zip archive under limits.
 *
 * @param bytes - The archive.
 * @param limits - What reading it may cost.
 * @returns Its files, folders left out, in archive order; names as declared — unchecked.
 * @throws {ZipRefusedError} When the archive crosses a limit, is not a zip, or is corrupt.
 */
export function readZip(bytes: Uint8Array, limits: ZipLimits): ZipEntry[] {
    const out: ZipEntry[] = [];
    let failure: ZipRefusal | null = null;
    let entries = 0;
    let total = 0;
    const unzip = new Unzip((file) => {
        if (failure) return;
        if (++entries > limits.maxEntries) {
            failure = "too-many-entries";
            return;
        }
        const chunks: Uint8Array[] = [];
        let size = 0;
        file.ondata = (err, chunk, final) => {
            if (failure) return;
            if (err) {
                failure = "corrupt";
                return;
            }
            size += chunk.length;
            total += chunk.length;
            failure = crossed(limits, size, total, file.size);
            if (failure) {
                file.terminate();
                return;
            }
            chunks.push(chunk);
            if (!final) return;
            if (file.originalSize !== undefined && file.originalSize !== size) {
                failure = "size-mismatch";
            } else if (!file.name.endsWith("/")) {
                out.push({ name: file.name, bytes: concat(chunks, size) });
            }
        };
        file.start();
    });
    unzip.register(UnzipInflate);
    try {
        // In slices: the streaming reader recurses once per file of the chunk it is given, and a
        // whole archive of a few thousand small files overflows the stack before any limit says so.
        for (let at = 0; at < bytes.length && !failure; at += PUSH_SLICE) {
            const end = Math.min(at + PUSH_SLICE, bytes.length);
            unzip.push(bytes.subarray(at, end), end === bytes.length);
        }
        if (bytes.length === 0) unzip.push(bytes, true);
    } catch {
        failure ??= "corrupt";
    }
    if (failure) throw new ZipRefusedError(failure);
    if (entries === 0 && !isZip(bytes)) throw new ZipRefusedError("not-a-zip");
    return out;
}

/** Tells whether bytes start like a zip archive (a local file or an end-of-archive record). */
function isZip(bytes: Uint8Array): boolean {
    return bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05);
}

/**
 * Writes an archive.
 *
 * @param files - The files, by path inside the archive.
 * @returns The archive.
 */
export function writeZip(files: ReadonlyMap<string, Uint8Array>): Uint8Array<ArrayBuffer> {
    return zipSync(Object.fromEntries(files), { level: 6 }) as Uint8Array<ArrayBuffer>;
}
