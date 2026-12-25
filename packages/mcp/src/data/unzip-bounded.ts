/*!
 * @geoleaf/mcp — a zip archive opened under a ceiling
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The size an archive declares for an entry is the archive's word: an entry of a few megabytes
 * that declares a few bytes opens into gigabytes, and a reader that trusts the declaration walks
 * the whole stream before it cuts the output. Here the entries are inflated as a stream, the
 * archive fed in slices, and the bytes that really come out are counted: the reading stops at the
 * ceiling, whatever the archive declares. The work is bounded by the ceiling plus what one slice
 * can open into.
 */

import { Unzip, UnzipInflate } from "fflate";

import { PrepareError } from "./data-table.js";

/** The archive is fed this many bytes at a time: the most that is inflated between two counts. */
const SLICE = 64 * 1024;

/** More entries taken than this is refused: an archive names what it holds, not thousands of it. */
const MAX_ENTRIES = 256;

/**
 * Opens the wanted entries of a zip archive.
 *
 * @param bytes - The archive.
 * @param wanted - Whether an entry is to be opened, by its name — the archive's text.
 * @param maxBytes - The most bytes the wanted entries may open into, all together.
 * @returns The entries opened, by name, in the archive's order.
 * @throws {PrepareError} `too-large` when the entries open past `maxBytes` or number more than
 *   {@link MAX_ENTRIES}; `unreadable` when the archive cannot be read.
 */
export function unzipBounded(
    bytes: Uint8Array,
    wanted: (name: string) => boolean,
    maxBytes: number
): Map<string, Uint8Array> {
    const out = new Map<string, Uint8Array>();
    let total = 0;
    let refusal: PrepareError | undefined;
    const tooLarge = (): PrepareError =>
        new PrepareError("too-large", "the archive opens larger than the download limit");
    const unzip = new Unzip((file) => {
        if (refusal !== undefined || !wanted(file.name)) return;
        if (out.size >= MAX_ENTRIES) {
            refusal = tooLarge();
            return;
        }
        const chunks: Uint8Array[] = [];
        out.set(file.name, new Uint8Array());
        file.ondata = (err, chunk, isLast) => {
            if (refusal !== undefined) return;
            if (err !== null) {
                refusal = new PrepareError("unreadable", "the zip archive could not be opened");
                return;
            }
            total += chunk.byteLength;
            if (total > maxBytes) {
                refusal = tooLarge();
                file.terminate();
                return;
            }
            chunks.push(chunk);
            if (isLast) out.set(file.name, Buffer.concat(chunks));
        };
        file.start();
    });
    unzip.register(UnzipInflate);
    try {
        for (let at = 0; at < bytes.byteLength && refusal === undefined; at += SLICE) {
            unzip.push(bytes.subarray(at, at + SLICE), at + SLICE >= bytes.byteLength);
        }
    } catch {
        refusal ??= new PrepareError("unreadable", "the zip archive could not be opened");
    }
    if (refusal !== undefined) throw refusal;
    return out;
}
