/*!
 * GeoLeaf COG Plugin — Tests: the image as a layer of the GeoLeaf map
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockInjectImageSource, mockRemoveImageSource, mockReleaseImages } = vi.hoisted(() => ({
    mockInjectImageSource: vi.fn(),
    mockRemoveImageSource: vi.fn(),
    mockReleaseImages: vi.fn(),
}));

vi.mock("../cog-loader.js", () => ({
    getCogInfo: vi.fn(async () => ({ nodata: null })),
    selectOverview: vi.fn(() => 0),
    loadViewportRasters: vi.fn(async () => ({ bounds: [1, 43, 3, 45] })),
}));

vi.mock("../cog-renderer.js", () => ({
    rastersToCanvas: vi.fn(() => ({})),
    canvasToImageUrl: vi.fn(async () => "geoleaf-cog://cog-a/1"),
    injectImageSource: mockInjectImageSource,
    removeImageSource: mockRemoveImageSource,
    releaseImages: mockReleaseImages,
}));

import { addLayer } from "../public-api.js";
import { loadDeclaredLayer } from "../cog-api.js";

const native = { addSource: vi.fn(), addLayer: vi.fn() };
const held = new Set<string>();
const create = vi.fn(async (def: { id: string }) => {
    held.add(def.id);
    return { id: def.id };
});
const removeLayer = vi.fn((id: string) => held.delete(id));

function mountHost(withRaster: boolean): void {
    (globalThis as Record<string, unknown>)["GeoLeaf"] = {
        ...(withRaster && { _RasterLayer: {} }),
        Core: { getMap: () => ({ getNativeMap: () => native }) },
        Layers: { create, hasLayer: (id: string) => held.has(id) },
        GeoJSON: { removeLayer },
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    held.clear();
});

afterEach(() => {
    delete (globalThis as Record<string, unknown>)["GeoLeaf"];
});

describe("addLayer on the GeoLeaf map", () => {
    it("creates a raster layer of kind image, ranked and labelled, instead of injecting it", async () => {
        mountHost(true);
        await addLayer("https://example.com/a.tif", native as never, {
            id: "cog-a",
            opacity: 0.6,
            zIndex: 12,
            label: "Orthophoto",
        });
        expect(mockInjectImageSource).not.toHaveBeenCalled();
        expect(create).toHaveBeenCalledWith({
            id: "cog-a",
            label: "Orthophoto",
            zIndex: 12,
            data: {
                raster: {
                    kind: "image",
                    url: "geoleaf-cog://cog-a/1",
                    coordinates: [
                        [1, 45],
                        [3, 45],
                        [3, 43],
                        [1, 43],
                    ],
                    opacity: 0.6,
                },
            },
        });
    });

    it("removes the layer through the core and releases its images", async () => {
        mountHost(true);
        const handle = await addLayer("https://example.com/a.tif", native as never, {
            id: "cog-a",
        });
        handle.remove();
        expect(removeLayer).toHaveBeenCalledWith("cog-a");
        expect(mockReleaseImages).toHaveBeenCalledWith("cog-a");
        expect(mockRemoveImageSource).not.toHaveBeenCalled();
    });

    it("rejects when the core does not create the layer", async () => {
        mountHost(true);
        create.mockResolvedValueOnce(null as never);
        await expect(
            addLayer("https://example.com/a.tif", native as never, { id: "cog-a" })
        ).rejects.toThrow(/did not create layer "cog-a"/);
    });
});

describe("addLayer elsewhere", () => {
    it("injects on the map when the core has no raster-layer capability", async () => {
        mountHost(false);
        await addLayer("https://example.com/a.tif", native as never, { id: "cog-a" });
        expect(create).not.toHaveBeenCalled();
        expect(mockInjectImageSource).toHaveBeenCalledOnce();
    });

    it("injects on a map the core does not drive", async () => {
        mountHost(true);
        const other = { addSource: vi.fn(), addLayer: vi.fn() };
        const handle = await addLayer("https://example.com/a.tif", other as never, { id: "cog-a" });
        expect(create).not.toHaveBeenCalled();
        expect(mockInjectImageSource).toHaveBeenCalledOnce();
        handle.remove();
        expect(mockRemoveImageSource).toHaveBeenCalledWith(other, "cog-a");
        expect(removeLayer).not.toHaveBeenCalled();
    });
});

describe("a layer a profile declares", () => {
    it("loads `data.url` on the GeoLeaf map with the layer's id, label and rank", async () => {
        mountHost(true);
        const id = await loadDeclaredLayer({
            id: "ortho",
            label: "Orthophoto",
            zIndex: 30,
            plugin: "cog",
            data: { url: "https://example.com/ortho.tif" },
        });
        expect(id).toBe("ortho");
        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({ id: "ortho", label: "Orthophoto", zIndex: 30 })
        );
    });

    it("rejects when no GeoLeaf map exists", async () => {
        (globalThis as Record<string, unknown>)["GeoLeaf"] = { Core: { getMap: () => null } };
        await expect(
            loadDeclaredLayer({ id: "ortho", data: { url: "https://example.com/ortho.tif" } })
        ).rejects.toThrow(/No map to load layer "ortho"/);
    });
});
