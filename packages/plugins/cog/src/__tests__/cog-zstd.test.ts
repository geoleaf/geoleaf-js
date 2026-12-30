// @vitest-environment node
/*!
 * GeoLeaf COG Plugin — Tests: the Zstandard decoder, against the reference encoder of Node.
 */
import { constants, zstdCompressSync, zstdDecompressSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeZstd } from "../cog-zstd.js";

const TOO_LARGE = "too large";
const tooLarge = (): Error => new Error(TOO_LARGE);

/** The same numbers at each run. */
function randomOf(seed: number): () => number {
    let state = seed;
    return () => {
        state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
        return state / 0x80000000;
    };
}

/** Bytes that look like what a raster holds: flat areas, ramps, noise, repeated rows. */
function sampleOf(kind: string, length: number, seed: number): Uint8Array {
    const random = randomOf(seed);
    const row = 1 + Math.floor(random() * 300);
    const out = new Uint8Array(length);
    for (let i = 0; i < length; i++) {
        if (kind === "flat") out[i] = 7;
        else if (kind === "ramp") out[i] = (i * 3) >> 4;
        else if (kind === "noise") out[i] = random() * 256;
        else if (kind === "terrain") out[i] = 120 + 40 * Math.sin(i / 37) + random() * 6;
        else out[i] = i >= row && random() > 0.02 ? (out[i - row] ?? 0) : random() * 32;
    }
    return out;
}

const KINDS = ["flat", "ramp", "noise", "terrain", "rows"];
const LENGTHS = [0, 1, 2, 17, 255, 256, 1023, 4096, 65535, 65536, 131072, 131073, 400_000];
const LEVELS = [-5, 1, 3, 9, 19];

const pack = (data: Uint8Array, params: Record<number, number> = {}): Uint8Array =>
    new Uint8Array(zstdCompressSync(data, { params }));

afterEach(() => vi.unstubAllGlobals());

describe("what the reference encoder writes", () => {
    it.each(KINDS)("%s data comes back byte for byte, at every size and level", (kind) => {
        for (const length of LENGTHS) {
            const data = sampleOf(kind, length, length + 1);
            for (const level of LEVELS) {
                const packed = pack(data, { [constants.ZSTD_c_compressionLevel]: level });
                const out = decodeZstd(packed, length, tooLarge);
                expect(Buffer.compare(out, data), `${length} bytes, level ${level}`).toBe(0);
            }
        }
    });

    it("a checksum is stepped over, and several frames follow one another", () => {
        const data = sampleOf("terrain", 5000, 1);
        const packed = pack(data, { [constants.ZSTD_c_checksumFlag]: 1 });
        const skippable = Uint8Array.of(0x53, 0x2a, 0x4d, 0x18, 2, 0, 0, 0, 9, 9);
        const joined = Uint8Array.from([...packed, ...skippable, ...packed]);
        const out = decodeZstd(joined, 10_000, tooLarge);
        expect(Buffer.compare(out, Buffer.concat([data, data]))).toBe(0);
    });

    it("needs neither WebAssembly nor a request", () => {
        vi.stubGlobal("WebAssembly", undefined);
        vi.stubGlobal("fetch", undefined);
        const data = sampleOf("terrain", 5000, 1);
        expect(Buffer.compare(decodeZstd(pack(data), 5000, tooLarge), data)).toBe(0);
    });
});

describe("what no encoder writes", () => {
    it("one byte more than the limit is refused, whatever the frame announces", () => {
        for (const kind of KINDS) {
            const data = sampleOf(kind, 9000, 5);
            expect(() => decodeZstd(pack(data), 8999, tooLarge)).toThrow(TOO_LARGE);
        }
    });

    it("a frame cut short, empty, or that is something else is refused", () => {
        const packed = pack(sampleOf("terrain", 5000, 1));
        for (let end = 0; end < packed.length; end++) {
            expect(() => decodeZstd(packed.subarray(0, end), 5000, tooLarge)).toThrow("Corrupt");
        }
        expect(() => decodeZstd(new Uint8Array(64).fill(65), 5000, tooLarge)).toThrow("Corrupt");
    });

    it("a damaged block ends in an error or in the reference's own answer, never in between", () => {
        const random = randomOf(11);
        let decoded = 0;
        for (let round = 0; round < 6000; round++) {
            const kind = KINDS[round % KINDS.length] ?? "rows";
            const packed = pack(sampleOf(kind, 600 + (round % 900), round));
            const hits = 1 + Math.floor(random() * 3);
            for (let i = 0; i < hits; i++) {
                packed[Math.floor(random() * packed.length)] = random() * 256;
            }
            let ours: Uint8Array;
            try {
                ours = decodeZstd(packed, 4096, tooLarge);
            } catch (error) {
                expect(String(error)).toMatch(/Corrupt Zstandard block|too large/);
                continue;
            }
            let reference: Uint8Array;
            try {
                reference = zstdDecompressSync(packed, { maxOutputLength: 1 << 20 });
            } catch {
                // The reference also checks the size a frame announces, which is not trusted here.
                continue;
            }
            decoded++;
            expect(Buffer.compare(ours, reference)).toBe(0);
        }
        expect(decoded).toBeGreaterThan(100);
    });
});
