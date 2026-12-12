/**
 * A raster layer has no data address: the three paths that decide whether a profile layer has a
 * source — the boot loader, the theme loader, and the projection the legend reads at boot — must
 * see its `data.raster` block, or the layer is skipped, or its legend is looked for in a style it
 * does not have.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { rasterSourceAddress } from "../../src/utils/general/layer-data-path.js";
import { LoaderProfile, setupProfileDeps } from "../../src/kernel/geojson/loader/profile.js";
import { ThemeApplierCore } from "../../src/kernel/themes/theme-applier/core.js";
import "../../src/kernel/themes/theme-applier/deferred.js";

vi.mock("../../src/utils/general/di-accessors.js", () => ({
    getLog: () => ({ warn: vi.fn(), info: vi.fn(), debug: vi.fn(), error: vi.fn() }),
}));

const WMS = { kind: "wms", url: "https://wms.example.org/wms", layers: "relief" };

describe("rasterSourceAddress", () => {
    it("names the address a raster source is drawn from", () => {
        expect(rasterSourceAddress(WMS)).toBe("https://wms.example.org/wms");
        expect(
            rasterSourceAddress({ kind: "wmts", getCapabilitiesUrl: "https://w.example.org/caps" })
        ).toBe("https://w.example.org/caps");
        expect(
            rasterSourceAddress({ kind: "xyz", tiles: ["https://t.example.org/{z}/{x}/{y}"] })
        ).toBe("https://t.example.org/{z}/{x}/{y}");
    });

    it("names none for an absent block, or one without an address", () => {
        expect(rasterSourceAddress(undefined)).toBeNull();
        expect(rasterSourceAddress({ kind: "xyz" })).toBeNull();
    });
});

describe("a theme shows a raster layer", () => {
    it("the theme loader finds its source, instead of refusing it", () => {
        const resolve = (
            ThemeApplierCore as unknown as {
                _resolveDataFilePath: (c: unknown) => string | null;
            }
        )._resolveDataFilePath;
        expect(resolve({ id: "relief", data: { raster: WMS } })).toBe(
            "https://wms.example.org/wms"
        );
    });
});

describe("the layer configs the legend reads at boot", () => {
    beforeEach(() => {
        setupProfileDeps({
            setAllLayerConfigs: () => {},
        } as unknown as Parameters<typeof setupProfileDeps>[0]);
    });

    it("carry a raster layer's source block, and nothing more for the others", async () => {
        const configs = (await LoaderProfile.loadAllLayersConfigsForLayerManager({
            id: "p",
            layers: [
                { id: "relief", label: "Relief", data: { raster: WMS } },
                { id: "parcs", label: "Parcs", data: { file: "parcs.geojson" } },
            ],
        } as never)) as { id: string; data?: unknown }[];
        expect(configs.find((c) => c.id === "relief")?.data).toEqual({ raster: WMS });
        expect(configs.find((c) => c.id === "parcs")).not.toHaveProperty("data");
    });
});
