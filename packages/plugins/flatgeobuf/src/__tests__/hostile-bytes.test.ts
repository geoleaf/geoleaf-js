/*!
 * Tests — hostile bytes, through the real library.
 *
 * Nothing here replaces the FlatGeobuf library: each case hands the loaders the bytes a hostile
 * file or host would serve, and asks for a typed refusal within the test's time.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { loadFgb } from "../fgb-loader.js";
import { loadFgbBbox } from "../fgb-bbox-filter.js";
import { checkFgbHeader } from "../fgb-header-check.js";
import { FgbRefusedError, GuardedRangeClient } from "../fgb-guards.js";
import {
    fgbOf,
    fileResponse,
    headerOnly,
    pointFeature,
    rangeFetch,
    streamOf,
} from "./_helpers/fgb-bytes.js";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const URL_OK = "https://example.com/data.fgb";
const WORLD = { minX: -180, minY: -90, maxX: 180, maxY: 90 };

/** The refusal code of a rejected load, or what came instead. */
async function refusalOf(load: Promise<unknown>): Promise<unknown> {
    try {
        return await load;
    } catch (error) {
        return error instanceof FgbRefusedError ? error.code : error;
    }
}

beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as { GeoLeaf?: unknown }).GeoLeaf = undefined;
});

describe("a header that announces an index over zero features", () => {
    // A reader that sizes the index from these two numbers never returns.
    const hostile = headerOnly(0n, 16);

    it("is a file of a few dozen bytes", () => {
        expect(hostile.length).toBeLessThan(64);
        expect(checkFgbHeader(hostile)).toEqual({ status: "refused", reason: "empty-index" });
    });

    it("is refused by the whole-file loader before the library reads it", async () => {
        mockFetch.mockResolvedValue(fileResponse(streamOf(hostile)));
        expect(await refusalOf(loadFgb(URL_OK))).toBe("empty-index");
    });

    it("is refused by the bbox loader, on the bytes the library was about to parse", async () => {
        mockFetch.mockImplementation(rangeFetch(hostile));
        expect(await refusalOf(loadFgbBbox(URL_OK, WORLD))).toBe("empty-index");
    });
});

describe("bytes that are not a FlatGeobuf header", () => {
    it.each([
        ["another signature", new TextEncoder().encode("PK\u0003\u0004 not a flatgeobuf at all")],
        ["a header length no file has", headerWithLength(0xffffffff)],
        ["a table that points outside the header", brokenTable()],
    ])("%s is refused with a typed error", async (_name, bytes) => {
        mockFetch.mockResolvedValue(fileResponse(streamOf(bytes)));
        const code = await refusalOf(loadFgb(URL_OK));
        expect(["not-flatgeobuf", "header-size", "malformed-header"]).toContain(code);
    });

    it("a file cut inside its header is refused, not waited for", async () => {
        mockFetch.mockResolvedValue(fileResponse(streamOf(fgbOf([pointFeature(1)]).slice(0, 20))));
        expect(await refusalOf(loadFgb(URL_OK))).toBe("malformed-header");
    });
});

describe("the ceiling on the bytes read", () => {
    it("cuts a host that never stops sending", async () => {
        const head = fgbOf([pointFeature(1)]);
        let sent = 0;
        const cancelled = vi.fn();
        const endless = new ReadableStream<Uint8Array>({
            pull(controller) {
                controller.enqueue(sent === 0 ? head : new Uint8Array(4096));
                sent += 1;
            },
            cancel: cancelled,
        });
        mockFetch.mockResolvedValue(fileResponse(endless));

        expect(await refusalOf(loadFgb(URL_OK, { maxBytes: 64 * 1024 }))).toBe("too-large");
        expect(cancelled).toHaveBeenCalled();
        expect(sent).toBeLessThan(40);
    });

    it("refuses a file announced larger than the ceiling without reading it", async () => {
        const body = streamOf(fgbOf([pointFeature(1)]));
        const read = vi.spyOn(body, "getReader");
        mockFetch.mockResolvedValue(fileResponse(body, { "content-length": "2000000" }));

        expect(await refusalOf(loadFgb(URL_OK, { maxBytes: 1_000_000 }))).toBe("too-large");
        expect(read).not.toHaveBeenCalled();
    });

    it("counts every range of a bbox load against one budget", async () => {
        mockFetch.mockImplementation(rangeFetch(new Uint8Array(10_000)));
        const client = new GuardedRangeClient(URL_OK, 1000);

        await client.getRange(100, 600, "test");
        await expect(client.getRange(700, 600, "test")).rejects.toMatchObject({
            code: "too-large",
        });
        // The read-ahead is given up before the load is: 400 bytes still fit.
        expect((await client.getRange(700, 600, "test", 400)).byteLength).toBe(400);
    });

    it("refuses a host that answers a range with the whole file", async () => {
        mockFetch.mockResolvedValue(fileResponse(streamOf(new Uint8Array(5000), 512)));
        const client = new GuardedRangeClient(URL_OK, 100_000);

        await expect(client.getRange(2048, 100, "test")).rejects.toMatchObject({
            code: "range-ignored",
        });
    });
});

function headerWithLength(length: number): Uint8Array {
    const bytes = headerOnly(1n, 0);
    new DataView(bytes.buffer).setUint32(8, length, true);
    return bytes;
}

function brokenTable(): Uint8Array {
    const bytes = headerOnly(1n, 0);
    new DataView(bytes.buffer).setUint32(12, 4000, true);
    return bytes;
}
