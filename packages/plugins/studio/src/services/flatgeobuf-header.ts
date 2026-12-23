/*!
 * @geoleaf-plugins/studio — header check of a dropped FlatGeobuf file
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The studio writes a dropped `.fgb` into the profile as it is: every visitor of the published
 * map then reads it. Its header is therefore judged here, by hand, before the file is accepted.
 *
 * The block below is carried byte for byte by the FlatGeobuf plugin, which judges the same header
 * before reading a remote file. The two packages cannot import each other; a guard keeps the two
 * copies equal.
 */

// <fgb-header-check>
/** Why a FlatGeobuf header is refused. */
export type FgbHeaderRefusal =
    "not-flatgeobuf" | "header-size" | "malformed-header" | "empty-index";

/** Verdict on the first bytes of a FlatGeobuf file. */
export type FgbHeaderCheck =
    | { readonly status: "ok"; readonly headerEnd: number }
    | { readonly status: "need-more"; readonly needed: number }
    | { readonly status: "refused"; readonly reason: FgbHeaderRefusal };

/** `fgb`, a major version left free, `fgb`; the eighth byte is a patch version. */
const FGB_SIGNATURE = [0x66, 0x67, 0x62, -1, 0x66, 0x67, 0x62];
/** Magic bytes, then the length of the header. */
const FGB_PREFIX_BYTES = 12;
/** Largest header accepted. A real one holds a schema and a few strings. */
const FGB_MAX_HEADER_BYTES = 10 * 1024 * 1024;
/** Slots of the two header fields read here, in the order the format declares its fields. */
const FEATURES_COUNT_FIELD = 8;
const INDEX_NODE_SIZE_FIELD = 9;
/** Node size a header that says nothing is read with. */
const DEFAULT_INDEX_NODE_SIZE = 16;

const refused = (reason: FgbHeaderRefusal): FgbHeaderCheck => ({ status: "refused", reason });

/**
 * Reads the two numbers a reader sizes its index from, out of the header's FlatBuffers table: a
 * root offset, a table, and the table of that table's field offsets.
 *
 * @returns The feature count and the index node size, or `null` when an offset leaves the header.
 */
function readIndexSizing(header: DataView): { count: bigint; nodeSize: number } | null {
    const size = header.byteLength;
    const table = header.getUint32(0, true);
    if (table < 4 || table + 4 > size) return null;
    const fields = table - header.getInt32(table, true);
    if (fields < 0 || fields + 4 > size) return null;
    const fieldsSize = header.getUint16(fields, true);
    if (fieldsSize < 4 || fields + fieldsSize > size) return null;
    const offsetOf = (slot: number): number => {
        const at = 4 + 2 * slot;
        return at + 2 > fieldsSize ? 0 : header.getUint16(fields + at, true);
    };

    const countAt = offsetOf(FEATURES_COUNT_FIELD);
    const nodeSizeAt = offsetOf(INDEX_NODE_SIZE_FIELD);
    if (countAt && table + countAt + 8 > size) return null;
    if (nodeSizeAt && table + nodeSizeAt + 2 > size) return null;
    return {
        count: countAt ? header.getBigUint64(table + countAt, true) : 0n,
        nodeSize: nodeSizeAt ? header.getUint16(table + nodeSizeAt, true) : DEFAULT_INDEX_NODE_SIZE,
    };
}

/**
 * Judges the header of a FlatGeobuf file from its first bytes.
 *
 * A header that announces a spatial index over zero features is refused: sizing such an index
 * never ends in a reader that trusts the two numbers.
 *
 * @param bytes The beginning of the file, as much of it as is at hand.
 * @returns `ok` with the offset where the header ends, `need-more` with the number of bytes the
 *   verdict takes, or `refused` with the reason.
 */
export function checkFgbHeader(bytes: Uint8Array): FgbHeaderCheck {
    const known = Math.min(bytes.length, FGB_SIGNATURE.length);
    for (let i = 0; i < known; i++) {
        const expected = FGB_SIGNATURE[i] ?? -1;
        if (expected >= 0 && bytes[i] !== expected) return refused("not-flatgeobuf");
    }
    if (bytes.length < FGB_PREFIX_BYTES) return { status: "need-more", needed: FGB_PREFIX_BYTES };

    const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(8, true);
    if (size < 8 || size > FGB_MAX_HEADER_BYTES) return refused("header-size");
    const headerEnd = FGB_PREFIX_BYTES + size;
    if (bytes.length < headerEnd) return { status: "need-more", needed: headerEnd };

    const sizing = readIndexSizing(
        new DataView(bytes.buffer, bytes.byteOffset + FGB_PREFIX_BYTES, size)
    );
    if (!sizing || sizing.count > BigInt(Number.MAX_SAFE_INTEGER)) {
        return refused("malformed-header");
    }
    if (sizing.nodeSize > 0 && sizing.count === 0n) return refused("empty-index");
    return { status: "ok", headerEnd };
}
// </fgb-header-check>
