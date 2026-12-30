/*!
 * GeoLeaf COG Plugin — The two entropy codes of Zstandard: finite state tables and Huffman trees
 *
 * Both turn bits back into symbols, and both are read backwards, from the last bit of their
 * stream to the first. The format is that of RFC 8878, sections 4.1 and 4.2.
 * @internal Not part of the public API.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const MAX_CODE_BITS = 11;

/** The error of data no Zstandard encoder writes. */
export function corrupt(): Error {
    return new Error("[GeoLeaf COG] Corrupt Zstandard block.");
}

/** The position of the highest bit set. `value` is at least 1. */
const highBit = (value: number): number => 31 - Math.clz32(value);

/** `count` bits, 24 at most, from bit `at` of the data, least significant first. */
function bitsAt(data: Uint8Array, at: number, count: number): number {
    const byte = at >> 3;
    const word =
        (data[byte] ?? 0) |
        ((data[byte + 1] ?? 0) << 8) |
        ((data[byte + 2] ?? 0) << 16) |
        ((data[byte + 3] ?? 0) << 24);
    return (word >>> (at & 7)) & ((1 << count) - 1);
}

/** Reads a stream from its last bit to its first. */
export class BackwardBits {
    readonly #data: Uint8Array;
    /** Bits not read yet. Below zero, more was asked than the stream holds: zeros were given. */
    left: number;

    constructor(data: Uint8Array) {
        // The highest bit set of the last byte marks the end: it is not part of the data.
        const last = data[data.length - 1] ?? 0;
        if (last === 0) throw corrupt();
        this.#data = data;
        this.left = (data.length - 1) * 8 + highBit(last);
    }

    /** The next `count` bits, 31 at most. */
    read(count: number): number {
        if (count > 16) {
            const high = this.read(count - 16);
            return high * 65536 + this.read(16);
        }
        this.left -= count;
        if (this.left >= 0) return bitsAt(this.#data, this.left, count);
        const held = count + this.left;
        return held > 0 ? bitsAt(this.#data, 0, held) << -this.left : 0;
    }
}

// ─── Finite state tables ──────────────────────────────────────────────────────

/** A decoding table: each state gives a symbol, and the bits that lead to the next state. */
export class FseTable {
    readonly log: number;
    readonly symbols: Uint8Array;
    readonly #bits: Uint8Array;
    readonly #base: Uint16Array;

    constructor(symbols: Uint8Array, bits: Uint8Array, base: Uint16Array) {
        this.log = highBit(symbols.length);
        this.symbols = symbols;
        this.#bits = bits;
        this.#base = base;
    }

    next(state: number, bits: BackwardBits): number {
        return (this.#base[state] ?? 0) + bits.read(this.#bits[state] ?? 0);
    }
}

/** The table that always gives the same symbol. */
export function repeatedTable(symbol: number): FseTable {
    return new FseTable(Uint8Array.of(symbol), new Uint8Array(1), new Uint16Array(1));
}

/** Gives each state its symbol: the unlikely ones at the end, the others spread by a fixed step. */
function spreadSymbols(counts: ArrayLike<number>, size: number): Uint8Array {
    const symbols = new Uint8Array(size);
    let high = size - 1;
    for (let symbol = 0; symbol < counts.length; symbol++) {
        if (counts[symbol] === -1) symbols[high--] = symbol;
    }
    const step = (size >> 1) + (size >> 3) + 3;
    let at = 0;
    for (let symbol = 0; symbol < counts.length; symbol++) {
        for (let i = counts[symbol] ?? 0; i > 0; i--) {
            symbols[at] = symbol;
            do at = (at + step) & (size - 1);
            while (at > high);
        }
    }
    return symbols;
}

/**
 * Builds the table of a distribution.
 *
 * @param counts States given to each symbol; -1 for one less likely than a single state.
 * @param log The table has `2 ** log` states, which the counts share out.
 */
export function tableOf(counts: ArrayLike<number>, log: number): FseTable {
    const size = 1 << log;
    const symbols = spreadSymbols(counts, size);
    const following = Uint16Array.from(counts, Math.abs);
    const bits = new Uint8Array(size);
    const base = new Uint16Array(size);
    for (let state = 0; state < size; state++) {
        const symbol = symbols[state] ?? 0;
        const rank = following[symbol] ?? 1;
        following[symbol] = rank + 1;
        const width = log - highBit(rank);
        bits[state] = width;
        base[state] = (rank << width) - size;
    }
    return new FseTable(symbols, bits, base);
}

/** The counts of a distribution, read one after the other from its first bit. */
class CountReader {
    readonly #data: Uint8Array;
    /** Bits read. The first four hold the size of the table. */
    at = 4;

    constructor(data: Uint8Array) {
        this.#data = data;
    }

    /** A count, from -1 to what is left. The smallest values take one bit less. */
    count(left: number): number {
        const width = highBit(left + 1) + 1;
        const half = 1 << (width - 1);
        const short = 2 * half - 2 - left;
        const value = bitsAt(this.#data, this.at, width);
        if ((value & (half - 1)) < short) {
            this.at += width - 1;
            return (value & (half - 1)) - 1;
        }
        this.at += width;
        return (value >= half ? value - short : value) - 1;
    }

    /** How many symbols without a state follow one, written three at a time. */
    skipped(): number {
        let total = 0;
        for (let more = 3; more === 3; total += more) {
            more = bitsAt(this.#data, this.at, 2);
            this.at += 2;
        }
        return total;
    }
}

/** Reads a distribution, and builds its table. `length` is the bytes it took. */
export function readFseTable(
    data: Uint8Array,
    maxSymbol: number,
    maxLog: number
): { table: FseTable; length: number } {
    const log = ((data[0] ?? 0) & 15) + 5;
    if (log > maxLog) throw corrupt();
    const counts = new Int16Array(maxSymbol + 1);
    const reader = new CountReader(data);
    let left = 1 << log;
    let symbol = 0;
    while (left > 0 && symbol <= maxSymbol) {
        const count = reader.count(left);
        counts[symbol++] = count;
        left -= Math.abs(count);
        if (count === 0) symbol += reader.skipped();
    }
    const length = (reader.at + 7) >> 3;
    if (left !== 0 || symbol > maxSymbol + 1 || length > data.length) throw corrupt();
    return { table: tableOf(counts, log), length };
}

// ─── Huffman trees ────────────────────────────────────────────────────────────

/** The last of the 256 symbols has its weight deduced from the others. */
const MAX_WEIGHTS = 255;
const WEIGHT_MAX_LOG = 6;

/** A tree, as the table of what each group of bits decodes to. */
export class HuffmanTree {
    readonly #log: number;
    readonly #symbols: Uint8Array;
    readonly #bits: Uint8Array;

    constructor(weights: readonly number[], log: number) {
        this.#log = log;
        this.#symbols = new Uint8Array(1 << log);
        this.#bits = new Uint8Array(1 << log);
        let at = 0;
        for (let weight = 1; weight <= log; weight++) {
            const states = 1 << (weight - 1);
            weights.forEach((given, symbol) => {
                if (given !== weight) return;
                this.#symbols.fill(symbol, at, at + states);
                this.#bits.fill(log + 1 - weight, at, at + states);
                at += states;
            });
        }
    }

    /** Fills `out` from one stream, which must hold exactly that. */
    decode(stream: Uint8Array, out: Uint8Array): void {
        const symbols = this.#symbols;
        const bits = this.#bits;
        const log = this.#log;
        const mask = (1 << log) - 1;
        let left = new BackwardBits(stream).left;
        for (let i = 0; i < out.length; i++) {
            const at = left - log;
            const index =
                at >= 0 ? bitsAt(stream, at, log) : (bitsAt(stream, 0, left) << -at) & mask;
            out[i] = symbols[index] ?? 0;
            left -= bits[index] ?? 0;
            if (left < 0) throw corrupt();
        }
        if (left !== 0) throw corrupt();
    }
}

/** Weights under a finite state code: two states take turns, until the stream runs out. */
function codedWeights(data: Uint8Array): number[] {
    const { table, length } = readFseTable(data, MAX_CODE_BITS + 1, WEIGHT_MAX_LOG);
    const bits = new BackwardBits(data.subarray(length));
    const weights: number[] = [];
    let current = bits.read(table.log);
    let other = bits.read(table.log);
    if (bits.left < 0) throw corrupt();
    while (weights.length < MAX_WEIGHTS) {
        weights.push(table.symbols[current] ?? 0);
        const next = table.next(current, bits);
        if (bits.left < 0) {
            weights.push(table.symbols[other] ?? 0);
            return weights;
        }
        current = other;
        other = next;
    }
    throw corrupt();
}

/** Reads the description of a tree. `length` is the bytes it took. */
export function readHuffmanTree(data: Uint8Array): { tree: HuffmanTree; length: number } {
    const header = data[0] ?? 0;
    const isCoded = header < 128;
    const bytes = isCoded ? header : (header - 126) >> 1;
    if (1 + bytes > data.length) throw corrupt();
    const body = data.subarray(1, 1 + bytes);
    const weights = isCoded
        ? codedWeights(body)
        : Array.from({ length: header - 127 }, (_, i) => {
              const pair = body[i >> 1] ?? 0;
              return i % 2 === 0 ? pair >> 4 : pair & 15;
          });
    if (weights.length > MAX_WEIGHTS || weights.some((weight) => weight > MAX_CODE_BITS)) {
        throw corrupt();
    }
    // The weights fill a power of two, less the share of the last symbol: that gives it.
    const sum = weights.reduce((total, weight) => total + (weight > 0 ? 1 << (weight - 1) : 0), 0);
    if (sum === 0) throw corrupt();
    const log = highBit(sum) + 1;
    const rest = (1 << log) - sum;
    if (log > MAX_CODE_BITS || (rest & (rest - 1)) !== 0) throw corrupt();
    weights.push(highBit(rest) + 1);
    return { tree: new HuffmanTree(weights, log), length: 1 + bytes };
}
