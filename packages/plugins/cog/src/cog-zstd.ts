/*!
 * GeoLeaf COG Plugin — Zstandard, decoded into a buffer whose size is known
 *
 * The frame format of RFC 8878, in plain JavaScript. The WebAssembly build of the reference
 * decoder cannot run where a page forbids it: `script-src 'self'` alone refuses WebAssembly, and
 * loading its code from a `data:` address needs `connect-src data:`. This one asks for nothing.
 *
 * Every length read from the block is checked against what is left to read and to write, so a
 * hostile block is refused before it costs more than the pixels it stands for. The size a frame
 * announces is never trusted, nor used to allocate. The optional checksum is not verified, and a
 * frame that needs a dictionary is refused.
 * @internal Not part of the public API.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import {
    BackwardBits,
    corrupt,
    readFseTable,
    readHuffmanTree,
    repeatedTable,
    tableOf,
    type FseTable,
    type HuffmanTree,
} from "./cog-zstd-entropy.js";

const FRAME_MAGIC = 0xfd2fb528;
const SKIPPABLE_MAGIC = 0x184d2a50;
/** The most a block may hold, compressed or not. */
const MAX_BLOCK = 1 << 17;

const RAW = 0;
const REPEATED = 1;
const COMPRESSED = 2;

/** One kind of number a sequence is made of: its codes, and the table used when none is given. */
interface CodeKind {
    readonly base: readonly number[];
    readonly extraBits: readonly number[];
    readonly maxSymbol: number;
    readonly maxLog: number;
    readonly preset: FseTable;
}

const range = (length: number, from = 0): number[] => Array.from({ length }, (_, i) => from + i);
const zeros = (length: number): number[] => new Array<number>(length).fill(0);

const LITERAL_LENGTHS: CodeKind = {
    base: [
        ...range(16),
        ...[16, 18, 20, 22, 24, 28, 32, 40, 48, 64, 128, 256, 512, 1024, 2048, 4096, 8192],
        ...[16384, 32768, 65536],
    ],
    extraBits: [...zeros(16), 1, 1, 1, 1, 2, 2, 3, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
    maxSymbol: 35,
    maxLog: 9,
    preset: tableOf(
        [
            ...[4, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 2],
            ...[1, 1, 1, 1, 1, -1, -1, -1, -1],
        ],
        6
    ),
};

const MATCH_LENGTHS: CodeKind = {
    base: [
        ...range(32, 3),
        ...[35, 37, 39, 41, 43, 47, 51, 59, 67, 83, 99, 131, 259, 515, 1027, 2051, 4099, 8195],
        ...[16387, 32771, 65539],
    ],
    extraBits: [
        ...zeros(32),
        ...[1, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
    ],
    maxSymbol: 52,
    maxLog: 9,
    preset: tableOf(
        [1, 4, 3, 2, 2, 2, 2, 2, 2, ...range(37).map(() => 1), -1, -1, -1, -1, -1, -1, -1],
        6
    ),
};

/** An offset code is the number of its extra bits, and the power of two they are added to. */
const OFFSETS: CodeKind = {
    base: range(32).map((code) => 2 ** code),
    extraBits: range(32),
    maxSymbol: 31,
    maxLog: 8,
    preset: tableOf([1, 1, 1, 1, 1, 1, 2, 2, 2, ...range(15).map(() => 1), -1, -1, -1, -1, -1], 5),
};

/** In the order a block writes them. */
const KINDS = [LITERAL_LENGTHS, OFFSETS, MATCH_LENGTHS] as const;

/** Where the decoded bytes go. A write past the end is refused, never truncated. */
class Output {
    readonly bytes: Uint8Array;
    filled = 0;
    /** Where the frame being decoded starts: no match reaches further back. */
    frameStart = 0;
    readonly #tooLarge: () => Error;

    constructor(limit: number, tooLarge: () => Error) {
        this.bytes = new Uint8Array(limit);
        this.#tooLarge = tooLarge;
    }

    reserve(length: number): void {
        if (this.filled + length > this.bytes.length) throw this.#tooLarge();
    }

    append(part: Uint8Array): void {
        this.reserve(part.length);
        this.bytes.set(part, this.filled);
        this.filled += part.length;
    }

    repeat(byte: number, length: number): void {
        this.reserve(length);
        this.bytes.fill(byte, this.filled, this.filled + length);
        this.filled += length;
    }

    /** Copies bytes of the frame. They may overlap what is being written: the run then repeats. */
    copyBack(distance: number, length: number): void {
        const { bytes, filled } = this;
        const from = filled - distance;
        if (distance < 1 || from < this.frameStart) throw corrupt();
        this.reserve(length);
        if (distance >= length) bytes.copyWithin(filled, from, from + length);
        else for (let i = 0; i < length; i++) bytes[filled + i] = bytes[from + i] ?? 0;
        this.filled += length;
    }
}

/** What one frame keeps from a block to the next. */
interface FrameState {
    readonly offsets: [number, number, number];
    tree: HuffmanTree | null;
    readonly tables: Array<FseTable | null>;
}

/** What the sequences of a block work on. */
interface BlockOutput {
    readonly literals: Uint8Array;
    readonly state: FrameState;
    readonly out: Output;
}

/** Bytes read little-endian, as a number; reading past the end is a corrupt block. */
function numberAt(data: Uint8Array, at: number, length: number): number {
    if (at + length > data.length) throw corrupt();
    let value = 0;
    for (let i = length - 1; i >= 0; i--) value = value * 256 + (data[at + i] ?? 0);
    return value;
}

/** A part of the data, whole. */
function partOf(data: Uint8Array, at: number, length: number): Uint8Array {
    if (length < 0 || at + length > data.length) throw corrupt();
    return data.subarray(at, at + length);
}

// ─── Literals ─────────────────────────────────────────────────────────────────

/** The literals of a block, and where its sequences start. */
interface Literals {
    readonly bytes: Uint8Array;
    readonly next: number;
}

/** Literals written as they are, or one byte repeated. */
function plainLiterals(data: Uint8Array, isRepeated: boolean): Literals {
    const format = ((data[0] ?? 0) >> 2) & 3;
    const headerBytes = format === 1 ? 2 : format === 3 ? 3 : 1;
    const size = numberAt(data, 0, headerBytes) >> (headerBytes === 1 ? 3 : 4);
    if (size > MAX_BLOCK) throw corrupt();
    if (!isRepeated) {
        return { bytes: partOf(data, headerBytes, size), next: headerBytes + size };
    }
    const byte = numberAt(data, headerBytes, 1);
    return { bytes: new Uint8Array(size).fill(byte), next: headerBytes + 1 };
}

/** Three sizes come first, then the four streams: the last one takes what is left. */
function decodeFourStreams(tree: HuffmanTree, streams: Uint8Array, bytes: Uint8Array): void {
    const share = (bytes.length + 3) >> 2;
    if (share * 3 > bytes.length) throw corrupt();
    let at = 6;
    for (let i = 0; i < 4; i++) {
        const length = i < 3 ? numberAt(streams, 2 * i, 2) : streams.length - at;
        const end = i < 3 ? share * (i + 1) : bytes.length;
        tree.decode(partOf(streams, at, length), bytes.subarray(share * i, end));
        at += length;
    }
}

/** Literals under Huffman codes, in one stream or in four. */
function codedLiterals(data: Uint8Array, isTreeGiven: boolean, state: FrameState): Literals {
    const format = ((data[0] ?? 0) >> 2) & 3;
    const headerBytes = format < 2 ? 3 : format + 2;
    const sizeBits = [10, 10, 14, 18][format] ?? 10;
    const sizes = Math.floor(numberAt(data, 0, headerBytes) / 16);
    const size = sizes % 2 ** sizeBits;
    const packed = Math.floor(sizes / 2 ** sizeBits);
    if (size > MAX_BLOCK) throw corrupt();
    let streams = partOf(data, headerBytes, packed);
    if (isTreeGiven) {
        const { tree, length } = readHuffmanTree(streams);
        state.tree = tree;
        streams = streams.subarray(length);
    }
    if (!state.tree) throw corrupt();
    const bytes = new Uint8Array(size);
    if (format === 0) state.tree.decode(streams, bytes);
    else decodeFourStreams(state.tree, streams, bytes);
    return { bytes, next: headerBytes + packed };
}

function readLiterals(data: Uint8Array, state: FrameState): Literals {
    const type = numberAt(data, 0, 1) & 3;
    return type < COMPRESSED
        ? plainLiterals(data, type === REPEATED)
        : codedLiterals(data, type === COMPRESSED, state);
}

// ─── Sequences ────────────────────────────────────────────────────────────────

/** How many sequences a block has, and the bytes the count takes. */
function sequenceCount(data: Uint8Array): [count: number, length: number] {
    const first = numberAt(data, 0, 1);
    if (first < 128) return [first, 1];
    if (first < 255) return [((first - 128) << 8) + numberAt(data, 1, 1), 2];
    return [numberAt(data, 1, 2) + 0x7f00, 3];
}

/** Reads the three tables of a block, which the next blocks may use again. Gives what follows. */
function readTables(data: Uint8Array, state: FrameState): Uint8Array {
    const modes = numberAt(data, 0, 1);
    if ((modes & 3) !== 0) throw corrupt();
    let rest = data.subarray(1);
    KINDS.forEach((kind, i) => {
        const mode = (modes >> (6 - 2 * i)) & 3;
        if (mode === 0) {
            state.tables[i] = kind.preset;
        } else if (mode === 1) {
            const symbol = numberAt(rest, 0, 1);
            if (symbol > kind.maxSymbol) throw corrupt();
            state.tables[i] = repeatedTable(symbol);
            rest = rest.subarray(1);
        } else if (mode === 2) {
            const { table, length } = readFseTable(rest, kind.maxSymbol, kind.maxLog);
            state.tables[i] = table;
            rest = rest.subarray(length);
        } else if (!state.tables[i]) {
            throw corrupt();
        }
    });
    return rest;
}

/** The distance a sequence copies from: a new one, or one of the last three. */
function distanceOf(value: number, hasLiterals: boolean, last: FrameState["offsets"]): number {
    if (value > 3) {
        last[2] = last[1];
        last[1] = last[0];
        last[0] = value - 3;
        return last[0];
    }
    const index = value - (hasLiterals ? 1 : 0);
    if (index === 0) return last[0];
    const distance = index === 3 ? last[0] - 1 : (last[index] ?? 0);
    if (index > 1) last[2] = last[1];
    last[1] = last[0];
    last[0] = distance;
    return distance;
}

/** The numbers of a block's sequences, read one sequence at a time. */
class SequenceReader {
    readonly bits: BackwardBits;
    readonly #tables: readonly [FseTable, FseTable, FseTable];
    readonly #states: [number, number, number];
    offset = 0;
    matchLength = 0;
    /** Literals written before the match. */
    length = 0;

    constructor(data: Uint8Array, tables: FrameState["tables"]) {
        const [lengths, offsets, matches] = tables;
        if (!lengths || !offsets || !matches) throw corrupt();
        this.bits = new BackwardBits(data);
        this.#tables = [lengths, offsets, matches];
        this.#states = [
            this.bits.read(lengths.log),
            this.bits.read(offsets.log),
            this.bits.read(matches.log),
        ];
    }

    #value(kind: CodeKind, table: FseTable, state: number): number {
        const code = table.symbols[state] ?? 0;
        return (kind.base[code] ?? 0) + this.bits.read(kind.extraBits[code] ?? 0);
    }

    /** Reads one sequence. The order is the one they are written in, whatever their use. */
    read(isLast: boolean): void {
        const [lengths, offsets, matches] = this.#tables;
        const states = this.#states;
        this.offset = this.#value(OFFSETS, offsets, states[1]);
        this.matchLength = this.#value(MATCH_LENGTHS, matches, states[2]);
        this.length = this.#value(LITERAL_LENGTHS, lengths, states[0]);
        if (!isLast) {
            states[0] = lengths.next(states[0], this.bits);
            states[2] = matches.next(states[2], this.bits);
            states[1] = offsets.next(states[1], this.bits);
        }
        if (this.bits.left < 0) throw corrupt();
    }
}

/** Writes a block of `count` sequences over its literals. */
function runSequences(reader: SequenceReader, count: number, block: BlockOutput): void {
    const { literals, state, out } = block;
    const blockStart = out.filled;
    let used = 0;
    for (let left = count; left > 0; left--) {
        reader.read(left === 1);
        const { offset, matchLength, length } = reader;
        if (used + length > literals.length) throw corrupt();
        out.reserve(length + matchLength);
        if (out.filled + length + matchLength - blockStart > MAX_BLOCK) throw corrupt();
        out.append(literals.subarray(used, used + length));
        used += length;
        out.copyBack(distanceOf(offset, length > 0, state.offsets), matchLength);
    }
    if (reader.bits.left !== 0) throw corrupt();
    out.append(literals.subarray(used));
}

function decodeBlock(data: Uint8Array, state: FrameState, out: Output): void {
    const literals = readLiterals(data, state);
    const rest = data.subarray(literals.next);
    const [count, length] = sequenceCount(rest);
    if (count === 0) {
        out.append(literals.bytes);
        return;
    }
    const reader = new SequenceReader(readTables(rest.subarray(length), state), state.tables);
    runSequences(reader, count, { literals: literals.bytes, state, out });
}

// ─── Frames ───────────────────────────────────────────────────────────────────

/** Where the first block of a frame starts, and whether a checksum follows the last one. */
function readFrameHeader(data: Uint8Array, at: number): { next: number; hasChecksum: boolean } {
    const flags = numberAt(data, at, 1);
    const isSingleSegment = (flags & 32) !== 0;
    const sizeFlag = flags >> 6;
    const dictionaryBytes = [0, 1, 2, 4][flags & 3] ?? 0;
    const dictionaryAt = at + (isSingleSegment ? 1 : 2);
    if ((flags & 8) !== 0 || numberAt(data, dictionaryAt, dictionaryBytes) !== 0) throw corrupt();
    const sizeBytes = sizeFlag === 0 ? (isSingleSegment ? 1 : 0) : 1 << sizeFlag;
    return {
        next: dictionaryAt + dictionaryBytes + sizeBytes,
        hasChecksum: (flags & 4) !== 0,
    };
}

/** Decodes the frame whose header starts at `at`, and gives the offset that follows it. */
function decodeFrame(data: Uint8Array, at: number, out: Output): number {
    const header = readFrameHeader(data, at);
    const state: FrameState = {
        offsets: [1, 4, 8],
        tree: null,
        tables: [null, null, null],
    };
    out.frameStart = out.filled;
    let next = header.next;
    for (let isLast = false; !isLast;) {
        const block = numberAt(data, next, 3);
        const type = (block >> 1) & 3;
        const size = block >> 3;
        isLast = (block & 1) === 1;
        next += 3;
        if (size > MAX_BLOCK || type > COMPRESSED) throw corrupt();
        if (type === REPEATED) {
            out.repeat(numberAt(data, next, 1), size);
            next += 1;
            continue;
        }
        const body = partOf(data, next, size);
        if (type === RAW) out.append(body);
        else decodeBlock(body, state, out);
        next += size;
    }
    return next + (header.hasChecksum ? 4 : 0);
}

/**
 * Decodes Zstandard data into at most `limit` bytes.
 *
 * @param data One frame or several, one after the other.
 * @param limit The most bytes the data may decode to: the only size that is ever allocated.
 * @param tooLarge Makes the error thrown when the data asks for more.
 * @throws {Error} When the data is not well-formed, or needs a dictionary.
 */
export function decodeZstd(data: Uint8Array, limit: number, tooLarge: () => Error): Uint8Array {
    const out = new Output(limit, tooLarge);
    if (data.length === 0) throw corrupt();
    for (let at = 0; at < data.length;) {
        const magic = numberAt(data, at, 4);
        if (magic === FRAME_MAGIC) at = decodeFrame(data, at + 4, out);
        else if (magic - (magic % 16) === SKIPPABLE_MAGIC) at += 8 + numberAt(data, at + 4, 4);
        else throw corrupt();
    }
    return out.bytes.subarray(0, out.filled);
}
