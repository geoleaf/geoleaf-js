/**
 * Hostile elevation tiles: an image that announces more than it weighs, a body that never ends.
 * The reader is the real one — nothing replaces the way it reads a response or judges an image.
 */
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createTileReader } from "../dem-tiles.js";
import type { Position } from "../elevation-outcome.js";
import { announcedImageSize } from "../tile-image-size.js";
import { corpus, pngAnnouncing, removePage, stubFetch } from "./_helpers/tiles.js";

const DEM = {
    url: "https://dem.example.com/{z}/{x}/{y}.png",
    encoding: "terrarium",
    maxZoom: 12,
} as const;
const HERE: Position = [6.89, 45.97];
const on = (): AbortSignal => new AbortController().signal;
const HOLE = { ok: true, elevations: Float64Array.of(NaN) };

/** A browser whose decoder is watched: what reaches it is what would be decoded. */
function watchDecoder(): ReturnType<typeof vi.fn> {
    const decode = vi.fn(() => Promise.reject(new Error("no decoder under test")));
    vi.stubGlobal("createImageBitmap", decode);
    return decode;
}

afterEach(removePage);

describe("the size an image announces", () => {
    const pngs = readdirSync(
        path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../fixtures")
    ).filter((name) => name.endsWith(".png"));

    it("is read from every PNG tile of the corpus", () => {
        expect(pngs.length).toBeGreaterThan(0);
        for (const name of pngs) {
            const size = announcedImageSize(new Uint8Array(corpus(name)));
            expect(size?.width, name).toBeGreaterThan(0);
            expect(size?.width, name).toBe(size?.height);
        }
    });

    it("is read from the three forms of WebP and from a JPEG", () => {
        const riff = (chunk: string, body: number[]): Uint8Array => {
            const bytes = new Uint8Array(40);
            bytes.set([...("RIFF\0\0\0\0WEBP" + chunk)].map((c) => c.charCodeAt(0)));
            bytes.set(body, 20);
            return bytes;
        };
        // Extended: 24-bit width and height, each stored minus one.
        expect(
            announcedImageSize(riff("VP8X", [0, 0, 0, 0, 0xff, 0x3f, 0, 0xff, 0x3f, 0]))
        ).toEqual({ width: 16384, height: 16384 });
        // Lossless: a signature byte, then 14 bits of width and 14 of height, minus one.
        expect(announcedImageSize(riff("VP8L", [0x2f, 0xff, 0xff, 0xff, 0x0f]))).toEqual({
            width: 16384,
            height: 16384,
        });
        // Lossy: a frame tag, a start code, then two 14-bit sizes.
        expect(
            announcedImageSize(riff("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, 0x00, 0x02, 0x00, 0x01]))
        ).toEqual({ width: 512, height: 256 });

        const jpeg = new Uint8Array([
            0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0x40, 0x00, 0x20, 0x00, 3,
        ]);
        expect(announcedImageSize(jpeg)).toEqual({ width: 8192, height: 16384 });
    });

    it("is unknown for anything else, and for an image cut before it says", () => {
        expect(announcedImageSize(new TextEncoder().encode("<svg width='99999'/>"))).toBeNull();
        expect(announcedImageSize(pngAnnouncing(256, 256).slice(0, 20))).toBeNull();
        expect(announcedImageSize(new Uint8Array(0))).toBeNull();
    });
});

describe("an image that announces more than a tile holds", () => {
    it("never reaches the decoder, and reads as a hole", async () => {
        // 16 384 pixels a side of one colour weigh a few dozen kilobytes and decode to a gigabyte.
        const decode = watchDecoder();
        stubFetch(() => new Response(pngAnnouncing(16384, 16384)));

        expect(await createTileReader().sample(DEM, [HERE], on())).toEqual(HOLE);
        expect(decode).not.toHaveBeenCalled();
    });

    it("so does a body that is no image the reader can size", async () => {
        const decode = watchDecoder();
        stubFetch(() => new Response("<svg xmlns='http://www.w3.org/2000/svg'/>"));

        expect(await createTileReader().sample(DEM, [HERE], on())).toEqual(HOLE);
        expect(decode).not.toHaveBeenCalled();
    });

    it("a tile of an accepted size does reach the decoder", async () => {
        const decode = watchDecoder();
        stubFetch(() => new Response(pngAnnouncing(512, 512)));

        await createTileReader().sample(DEM, [HERE], on());
        expect(decode).toHaveBeenCalledOnce();
    });
});

describe("a body heavier than any tile", () => {
    it("is cut while it arrives, and named `network`", async () => {
        const cancelled = vi.fn();
        let sent = 0;
        const endless = new ReadableStream<Uint8Array>({
            pull(controller) {
                sent += 1;
                controller.enqueue(new Uint8Array(256 * 1024));
            },
            cancel: cancelled,
        });
        const decode = watchDecoder();
        stubFetch(() => new Response(endless));

        const outcome = await createTileReader().sample(DEM, [HERE], on());
        expect(outcome).toEqual({ ok: false, reason: "network" });
        expect(cancelled).toHaveBeenCalled();
        expect(sent).toBeLessThan(20);
        expect(decode).not.toHaveBeenCalled();
    });

    it("is refused on its announced length, unread", async () => {
        const body = new ReadableStream<Uint8Array>({ pull: vi.fn() });
        const read = vi.spyOn(body, "getReader");
        stubFetch(
            () => new Response(body, { headers: { "content-length": String(64 * 1024 * 1024) } })
        );

        const outcome = await createTileReader().sample(DEM, [HERE], on());
        expect(outcome).toEqual({ ok: false, reason: "network" });
        expect(read).not.toHaveBeenCalled();
    });
});
