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

        await loadFgb(URL_OK, { signal: controller.signal });

        expect(mockFetch).toHaveBeenCalledWith(
            URL_OK,
            expect.objectContaining({ signal: controller.signal })
        );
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
