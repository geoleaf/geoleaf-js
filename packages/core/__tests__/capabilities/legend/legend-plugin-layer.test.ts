/**
 * The legend of a layer a plugin draws, declared without a style.
 *
 * A layer a profile hands to a plugin (`"plugin": "cog"`, a GeoTIFF) declares no `styles` block:
 * the plugin draws it, no style file exists. The legend is asked for every configured layer
 * once the app is ready, and warned « Style configuration missing » for that one on each load
 * — a warning about a file nobody was to write. Such a layer has no entry, like a raster layer
 * that names no legend image, and says nothing. A layer of the core without a style still warns.
 */

import { vi, describe, it, expect, beforeEach, afterEach, beforeAll } from "vitest";
import type * as PublicApi from "../../../src/capabilities/legend/public-api.js";

const G = globalThis as typeof globalThis & { GeoLeaf?: Record<string, unknown> };
const logMock = vi.hoisted(() => ({
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
}));
vi.mock("../../../src/utils/log/index.js", () => ({ Log: logMock }));
vi.mock("../../../src/utils/loaders/profile-sprite-loader.js", () => ({
    ensureProfileSpriteInjectedSync: vi.fn(() => Promise.resolve()),
    isProfileSpriteReady: () => false,
    registerSpriteIcons: vi.fn(() => Promise.resolve()),
    hasProfileSprite: vi.fn(() => false),
}));

describe("legend of a plugin-drawn layer without a style", () => {
    let Legend: typeof PublicApi.Legend;
    const fetchMock = vi.fn((_url: string, _init?: unknown) =>
        Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
    );

    beforeAll(async () => {
        G.GeoLeaf = G.GeoLeaf || {};
        G.GeoLeaf.Config = {
            get: (key: string) => (key === "data" ? { profilesBasePath: "profiles" } : null),
            getActiveProfile: () => ({
                id: "p",
                layers: [
                    { id: "relief", configFile: "relief.json" },
                    { id: "parks", configFile: "parks.json" },
                    // A bundled profile carries each layer's whole definition.
                    { id: "relief_bundled", label: "Relief", plugin: "cog" },
                    {
                        id: "stations",
                        attributes: {
                            fields: [{ field: "properties.points", label: "Charging points" }],
                        },
                    },
                ],
            }),
            getAll: vi.fn(() => ({})),
        };
        G.GeoLeaf._LegendControl = {
            create: vi.fn(() => ({
                _container: document.createElement("div"),
                hide: vi.fn(),
                addTo: vi.fn(),
                remove: vi.fn(),
                updateMultiLayerContent: vi.fn(),
            })),
        };
        G.GeoLeaf._LegendGenerator = null;
        G.GeoLeaf._LayerVisibilityManager = null;
        globalThis.fetch = fetchMock as never;
        ({ Legend } = await import("../../../src/capabilities/legend/public-api.js"));
    });

    beforeEach(() => {
        vi.clearAllMocks();
        Legend._reset();
        Legend.init({ addControl: vi.fn(), removeControl: vi.fn() });
        logMock.warn.mockClear();
    });

    afterEach(() => {
        Legend._reset();
    });

    it("says nothing and builds no entry for a layer a plugin draws", () => {
        Legend.loadLayerLegend("relief", "default", {
            id: "relief",
            label: "Relief (GeoTIFF)",
            plugin: "cog",
            data: { url: "https://example.org/relief.tif" },
        } as never);

        expect(logMock.warn).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
        const info = Legend.getAllLayers().get("relief");
        expect(info?.legendData ?? null).toBeNull();
        // The label is still the layer's: what any later entry would be titled with.
        expect(info?.label).toBe("Relief (GeoTIFF)");
    });

    it("still warns for a layer of the core that declares no style", () => {
        Legend.loadLayerLegend("parks", "default", { id: "parks", label: "Parks" } as never);
        expect(logMock.warn).toHaveBeenCalledWith("[Legend] Style configuration missing for parks");
    });

    it("reads the style of a plugin-drawn layer that declares one", () => {
        Legend.loadLayerLegend("relief", "default", {
            id: "relief",
            plugin: "flatgeobuf",
            styles: { directory: "styles", default: "default.json" },
        } as never);
        expect(logMock.warn).not.toHaveBeenCalled();
        expect(fetchMock.mock.calls[0]?.[0]).toBe("profiles/p/layers/relief/styles/default.json");
    });

    // At boot the legend is asked with the projection the layer manager lists its rows from,
    // which carries neither `plugin` nor `attributes`: the profile's own declaration does.
    it("knows a plugin-drawn layer by the profile's declaration when the caller's config omits it", () => {
        Legend.loadLayerLegend("relief_bundled", "default", {
            id: "relief_bundled",
            label: "Relief",
            styles: null,
        } as never);
        expect(logMock.warn).not.toHaveBeenCalled();
    });

    it("🔴 reads the field labels from the profile's declaration when the caller's config has none", () => {
        Legend.loadLayerLegend("stations", "default", {
            id: "stations",
            styles: { directory: "styles", default: "default.json" },
        } as never);
        expect(Legend.getAllLayers().get("stations")?.fieldLabels).toEqual({
            points: "Charging points",
        });
    });

    it("keeps the field labels of the caller's config when it carries some", () => {
        Legend.loadLayerLegend("stations", "default", {
            id: "stations",
            styles: { directory: "styles", default: "default.json" },
            attributes: { fields: [{ field: "properties.points", label: "Bornes" }] },
        } as never);
        expect(Legend.getAllLayers().get("stations")?.fieldLabels).toEqual({ points: "Bornes" });
    });
});
