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
import { rastersToCanvas } from "../cog-renderer.js";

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

    it("hands the `attribution` and `licence` options to the core, beside the image", async () => {
        mountHost(true);
        await addLayer("https://example.com/a.tif", native as never, {
            id: "cog-a",
            attribution: "© Survey",
            licence: "CC BY 4.0",
        });
        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ attribution: "© Survey", licence: "CC BY 4.0" }),
            })
        );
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

const DECLARED = { id: "ortho", plugin: "cog", data: { url: "https://example.com/ortho.tif" } };

/** A valid 256-entry table: a grey ramp, opaque. */
function ramp(): unknown[] {
    return Array.from({ length: 256 }, (_, i) => [i, i, i, 255]);
}

/** A valid table but for one entry. */
function withEntry(index: number, entry: unknown): unknown[] {
    const table = ramp();
    table[index] = entry;
    return table;
}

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

    // Seen on a profile: the layer declared its source and its licence, and the map's credits
    // never showed them — the definition handed to the core carried `data.raster` alone.
    it("hands the declared credit and licence to the core, as the layer's `data` block", async () => {
        mountHost(true);
        await loadDeclaredLayer({
            ...DECLARED,
            data: {
                url: "https://example.com/ortho.tif",
                attribution: "<a href='https://example.com/credits'>Terrain Tiles</a>",
                licence: "Open data",
            },
        });
        const def = create.mock.calls[0]?.[0] as unknown as { data: Record<string, unknown> };
        // As declared: the core cleans a credit before it shows it, the plugin never does.
        expect(def.data["attribution"]).toBe(
            "<a href='https://example.com/credits'>Terrain Tiles</a>"
        );
        expect(def.data["licence"]).toBe("Open data");
        expect(def.data["raster"]).toMatchObject({ kind: "image" });
    });

    it("hands no credit key when the layer declares none, or a blank or non-text one", async () => {
        mountHost(true);
        for (const data of [
            { url: "https://example.com/ortho.tif" },
            { url: "https://example.com/ortho.tif", attribution: "   ", licence: "" },
            { url: "https://example.com/ortho.tif", attribution: 12, licence: { name: "x" } },
        ]) {
            create.mockClear();
            await loadDeclaredLayer({ ...DECLARED, data });
            const def = create.mock.calls[0]?.[0] as unknown as { data: object };
            expect(Object.keys(def.data), JSON.stringify(data)).toEqual(["raster"]);
        }
    });

    it("hands the declared `colorMap` to the renderer", async () => {
        mountHost(true);
        const colorMap = ramp();
        await loadDeclaredLayer({ ...DECLARED, colorMap });
        expect(vi.mocked(rastersToCanvas).mock.calls[0]?.[1]).toMatchObject({ colorMap });
    });

    it("renders without a colour table when the layer declares none", async () => {
        mountHost(true);
        await loadDeclaredLayer({ ...DECLARED });
        expect(vi.mocked(rastersToCanvas).mock.calls[0]?.[1]).not.toHaveProperty("colorMap");
    });

    it.each([
        ["a string", "viridis", /colorMap must be an array of 256/],
        ["a table of 255 entries", ramp().slice(1), /colorMap must be an array of 256/],
        ["an entry of three channels", withEntry(7, [0, 0, 0]), /colorMap\[7\] must be four/],
        ["a channel above 255", withEntry(3, [0, 256, 0, 255]), /colorMap\[3\] must be four/],
        ["a negative channel", withEntry(0, [-1, 0, 0, 255]), /colorMap\[0\] must be four/],
        ["a fractional channel", withEntry(255, [0, 0.5, 0, 255]), /colorMap\[255\] must be/],
        ["a channel given as text", withEntry(9, [0, "12", 0, 255]), /colorMap\[9\] must be four/],
        ["an entry that is no array", withEntry(1, "#ffffff"), /colorMap\[1\] must be four/],
    ])("refuses %s as `colorMap`, naming the layer", async (_name, colorMap, message) => {
        mountHost(true);
        const load = loadDeclaredLayer({ ...DECLARED, colorMap });
        await expect(load).rejects.toThrow(TypeError);
        await expect(load).rejects.toThrow(message);
        await expect(load).rejects.toThrow(/Layer "ortho"/);
        expect(rastersToCanvas).not.toHaveBeenCalled();
    });

    it("rejects when no GeoLeaf map exists", async () => {
        (globalThis as Record<string, unknown>)["GeoLeaf"] = { Core: { getMap: () => null } };
        await expect(
            loadDeclaredLayer({ id: "ortho", data: { url: "https://example.com/ortho.tif" } })
        ).rejects.toThrow(/No map to load layer "ortho"/);
    });
});
