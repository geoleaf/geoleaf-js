/**
 * Elevation tiles without a browser: a PNG decoder for the corpus, synthetic tiles for the rest,
 * and a page whose `fetch` and profile are known.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { vi } from "vitest";

import type { Pixels } from "../../dem-decode.js";

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../fixtures");

/** Reads a file of the corpus. */
export function corpus(name: string): Buffer {
    return readFileSync(path.join(FIXTURES, name));
}

/** Decodes an 8-bit RGB PNG, not interlaced — the two forms the corpus holds. */
export function decodePng(file: Uint8Array): Pixels {
    const buffer = Buffer.from(file);
    const size = buffer.readUInt32BE(16);
    if (buffer[24] !== 8 || buffer[25] !== 2 || buffer[28] !== 0) throw new Error("not RGB8");
    const parts: Buffer[] = [];
    for (let at = 8; at < buffer.length;) {
        const length = buffer.readUInt32BE(at);
        if (buffer.toString("ascii", at + 4, at + 8) === "IDAT") {
            parts.push(buffer.subarray(at + 8, at + 8 + length));
        }
        at += length + 12;
    }
    const raw = inflateSync(Buffer.concat(parts));
    const stride = size * 3;
    const rgb = new Uint8Array(size * stride);
    for (let y = 0; y < size; y++) {
        const filter = raw[y * (stride + 1)];
        for (let i = 0; i < stride; i++) {
            const a = i >= 3 ? rgb[y * stride + i - 3]! : 0;
            const b = y > 0 ? rgb[(y - 1) * stride + i]! : 0;
            const c = i >= 3 && y > 0 ? rgb[(y - 1) * stride + i - 3]! : 0;
            const p = a + b - c;
            const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
            const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
            const guess = [0, a, b, (a + b) >> 1, paeth][filter!]!;
            rgb[y * stride + i] = raw[y * (stride + 1) + 1 + i]! + guess;
        }
    }
    return toPixels(size, (i) => [rgb[i * 3]!, rgb[i * 3 + 1]!, rgb[i * 3 + 2]!]);
}

/** A square image, pixel by pixel. */
export function toPixels(
    size: number,
    rgb: (index: number) => readonly [number, number, number]
): Pixels {
    const data = new Uint8ClampedArray(size * size * 4);
    for (let i = 0; i < size * size; i++) data.set([...rgb(i), 255], i * 4);
    return { width: size, height: size, data };
}

/** An altitude, as a terrarium pixel writes it. */
export function terrarium(metres: number): [number, number, number] {
    const v = Math.round((metres + 32768) * 256);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** The same altitude as a mapbox pixel writes it, to the decimetre. */
export function mapbox(metres: number): [number, number, number] {
    const v = Math.round((metres + 10000) * 10);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** A tile of one altitude. */
export const flat = (metres: number, size = 256): Pixels => toPixels(size, () => terrarium(metres));

const host = globalThis as { GeoLeaf?: unknown };

/** Installs a page: the plugin's branch of the profile, and the active basemap. */
export function installPage(
    branch: Record<string, unknown> = {},
    basemap: unknown = null
): { warn: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> } {
    const log = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    host.GeoLeaf = {
        Log: log,
        Config: {
            get: (key: string, fallback: unknown) =>
                key === "modules.elevation-profile" ? branch : fallback,
        },
        Baselayers: { getActiveLayer: () => basemap },
    };
    return log;
}

/** Takes the page away. */
export function removePage(): void {
    delete host.GeoLeaf;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
}

/** Answers every request with `answer`, and keeps the addresses asked. */
export function stubFetch(
    answer: (url: string, init: RequestInit) => Response | Promise<Response>
): string[] {
    const asked: string[] = [];
    vi.stubGlobal("fetch", (url: string, init: RequestInit = {}) => {
        asked.push(url);
        return Promise.resolve().then(() => answer(url, init));
    });
    return asked;
}

/** A request that never comes back, but hears it is given up. */
export function never(init: RequestInit): Promise<Response> {
    return new Promise((_, reject) => {
        const give = (): void => reject(new DOMException("aborted", "AbortError"));
        if (init.signal?.aborted) give();
        init.signal?.addEventListener("abort", give);
    });
}

/**
 * The first bytes of a PNG that announces this size. Its pixels are never needed: where a test
 * replaces the decoder, the size an image announces is all the reader looks at.
 */
export function pngAnnouncing(width: number, height: number = width): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(33);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    bytes.set([0x49, 0x48, 0x44, 0x52], 12);
    const view = new DataView(bytes.buffer);
    view.setUint32(16, width);
    view.setUint32(20, height);
    bytes.set([8, 2, 0, 0, 0], 24);
    return bytes;
}
