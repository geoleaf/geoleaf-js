/*!
 * Tests — fgb-loader.ts
 * Full-file FlatGeobuf loading, on real bytes: the library is not replaced.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { loadFgb } from "../fgb-loader.js";
import { fgbOf, fileResponse, headerOnly, pointFeature, streamOf } from "./_helpers/fgb-bytes.js";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const URL_OK = "https://example.com/data.fgb";

function serve(bytes: Uint8Array, headers: Record<string, string> = {}): void {
    mockFetch.mockResolvedValue(fileResponse(streamOf(bytes), headers));
}

describe("loadFgb", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (globalThis as { GeoLeaf?: unknown }).GeoLeaf = undefined;
    });

    it("loads the features of a FlatGeobuf file, properties intact", async () => {
        serve(fgbOf([pointFeature(1), pointFeature(2), pointFeature(3)]));

        const result = await loadFgb(URL_OK);

        expect(result.featureCount).toBe(3);
        expect(result.data.type).toBe("FeatureCollection");
        expect(result.data.features[0]?.properties).toEqual({ id: 1, name: "feature-1" });
        expect(result.data.features[2]?.geometry).toEqual({ type: "Point", coordinates: [3, 3] });
    });

    it("respects maxFeatures limit", async () => {
        serve(fgbOf(Array.from({ length: 20 }, (_, i) => pointFeature(i))));

        const result = await loadFgb(URL_OK, { maxFeatures: 5 });

        expect(result.featureCount).toBe(5);
        expect(result.data.features).toHaveLength(5);
    });

    it("propagates AbortSignal to fetch", async () => {
        const controller = new AbortController();
        serve(fgbOf([pointFeature(1)]));

        const answers = loadFgb(URL_OK, { signal: controller.signal });
        controller.abort();
        await answers.catch(() => undefined);

        const handed = mockFetch.mock.calls[0]?.[1] as { signal: AbortSignal };
        expect(handed.signal.aborted).toBe(true);
    });

    /** A server that takes the request; `fetch` fails as the browser's does, when given up on. */
    const untilAborted = (signal: AbortSignal): Promise<never> =>
        new Promise((_, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason as Error));
        });

    it("gives up on a server that answers nothing, and names it", async () => {
        vi.useFakeTimers();
        try {
            mockFetch.mockImplementation((_url: string, init: { signal: AbortSignal }) =>
                untilAborted(init.signal)
            );
            const outcome = loadFgb(URL_OK).catch((e: unknown) => String(e));
            await vi.advanceTimersByTimeAsync(15_000);
            expect(await outcome).toContain(`Nothing received from "${URL_OK}" for 15 s`);
        } finally {
            vi.useRealTimers();
        }
    });

    it("waits for a slow file as long as its bytes come", async () => {
        vi.useFakeTimers();
        try {
            const bytes = fgbOf([pointFeature(1), pointFeature(2)]);
            const third = Math.ceil(bytes.length / 3);
            let sent = 0;
            // As in a browser: giving up on the request fails the body being read.
            const slow = (signal: AbortSignal) =>
                new ReadableStream<Uint8Array>({
                    start(controller) {
                        signal.addEventListener("abort", () => controller.error(signal.reason));
                    },
                    async pull(controller) {
                        await new Promise((resolve) => setTimeout(resolve, 10_000));
                        controller.enqueue(bytes.slice(sent, sent + third));
                        sent += third;
                        if (sent >= bytes.length) controller.close();
                    },
                });
            mockFetch.mockImplementation((_url: string, init: { signal: AbortSignal }) =>
                Promise.resolve(fileResponse(slow(init.signal), {}))
            );
            const outcome = loadFgb(URL_OK);
            await vi.advanceTimersByTimeAsync(40_000);
            expect((await outcome).featureCount).toBe(2);
            expect(vi.getTimerCount()).toBe(0);
        } finally {
            vi.useRealTimers();
        }
    });

    it("rejects invalid URLs", async () => {
        await expect(loadFgb("ftp://bad.com/data.fgb")).rejects.toThrow(
            "Invalid or disallowed URL"
        );
    });

    it("rejects already-aborted signal", async () => {
        const controller = new AbortController();
        controller.abort();

        await expect(loadFgb(URL_OK, { signal: controller.signal })).rejects.toThrow(
            "aborted before start"
        );
    });

    it("throws on HTTP error response", async () => {
        mockFetch.mockResolvedValue({ ok: false, status: 404 });

        await expect(loadFgb("https://example.com/missing.fgb")).rejects.toThrow("HTTP 404");
    });

    it("returns an empty FeatureCollection for a file with no feature and no index", async () => {
        serve(headerOnly(0n, 0));

        const result = await loadFgb("https://example.com/empty.fgb");

        expect(result.featureCount).toBe(0);
        expect(result.data).toEqual({ type: "FeatureCollection", features: [] });
    });

    it("hands onHeader the header the library reports", async () => {
        serve(fgbOf([pointFeature(1), pointFeature(2)]));
        const onHeader = vi.fn();

        await loadFgb(URL_OK, { onHeader });

        expect(onHeader).toHaveBeenCalledTimes(1);
        expect(onHeader).toHaveBeenCalledWith(expect.objectContaining({ featuresCount: 2 }));
    });

    it("keeps what was read when the signal aborts during iteration", async () => {
        const controller = new AbortController();
        serve(fgbOf(Array.from({ length: 100 }, (_, i) => pointFeature(i))));

        const result = await loadFgb(URL_OK, {
            signal: controller.signal,
            onHeader: () => controller.abort(),
        });

        expect(result.featureCount).toBeLessThan(100);
    });

    it("uses core validateUrl when available", async () => {
        const coreValidate = vi.fn().mockReturnValue(URL_OK);
        (globalThis as { GeoLeaf?: unknown }).GeoLeaf = { Utils: { validateUrl: coreValidate } };
        serve(fgbOf([pointFeature(1)]));

        await loadFgb(URL_OK);

        expect(coreValidate).toHaveBeenCalledWith(URL_OK);
    });
});
