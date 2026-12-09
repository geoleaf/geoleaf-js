/**
 * The join capability's installer — what a bundle embarks, and the lazy path to the engine.
 *
 * Proven through the REAL registry and the REAL slot: the installer fills the kernel's layer-data
 * enricher slot, and the enricher reaches the engine only through the declaration's `loader`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { JOIN_INSTALLER } from "../../../src/capabilities/join/install.js";
import {
    JOIN_CAPABILITY,
    loadedJoinEngine,
} from "../../../src/capabilities/join/join-capability.js";
import { Join } from "../../../src/api/geoleaf.join.js";
import { CapabilityRegistry } from "../../../src/kernel/api/index.js";
import {
    layerDataEnricher,
    provideLayerDataEnricher,
} from "../../../src/kernel/shared/layer-data-enricher-slot.js";
import {
    provideStyleClassesResolver,
    styleClassesResolver,
} from "../../../src/kernel/shared/style-classes-slot.js";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
    CapabilityRegistry._reset();
    provideLayerDataEnricher(null);
    provideStyleClassesResolver(null);
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("JOIN_INSTALLER", () => {
    it("declares the `join` capability, with a loader and no profile gate", () => {
        expect(JOIN_INSTALLER.declaration).toBe(JOIN_CAPABILITY);
        expect(JOIN_CAPABILITY.id).toBe("join");
        expect(typeof JOIN_CAPABILITY.loader).toBe("function");
        expect(JOIN_CAPABILITY.gate).toBeUndefined();
        expect(JOIN_INSTALLER.createModule).toBeUndefined();
    });

    it("mounts `GeoLeaf.Join` and fills the kernel's enricher slot", () => {
        const gl: Record<string, unknown> = {};
        JOIN_INSTALLER.registerGlobals?.(gl);
        expect(gl["Join"]).toBe(Join);
        expect(layerDataEnricher()).not.toBeNull();
    });

    it("loads the engine on the first enrichment only, through the declaration's loader", async () => {
        CapabilityRegistry.register(JOIN_CAPABILITY);
        JOIN_INSTALLER.registerGlobals?.({});
        expect(CapabilityRegistry.isLoaded("join")).toBe(false);
        fetchMock.mockResolvedValue(new Response("GEO,VAL\n1,2\n"));
        const data = {
            features: [{ type: "Feature", geometry: null, properties: { code: "1" } }],
        };

        await layerDataEnricher()!.enrich(
            data,
            {
                join: {
                    table: { url: "https://example.test/t.csv", format: "csv" },
                    on: { feature: "code", table: "GEO" },
                    fields: { v: { column: "VAL", type: "number" } },
                },
            },
            "installed-layer",
            "load"
        );

        expect(CapabilityRegistry.isLoaded("join")).toBe(true);
        expect(loadedJoinEngine()).not.toBeNull();
        expect((data.features[0]!.properties as Record<string, unknown>)["v"]).toBe(2);
        expect(Join.getReport("installed-layer")?.status).toBe("complete");
    });

    it("asked by the offline pull to keep a layer WITHOUT a join, keeps nothing and loads nothing", async () => {
        CapabilityRegistry.register(JOIN_CAPABILITY);
        JOIN_INSTALLER.registerGlobals?.({});

        await expect(layerDataEnricher()!.keep!({ id: "plain" }, "plain")).resolves.toBe(false);

        expect(CapabilityRegistry.isLoaded("join")).toBe(false);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("fills the style-classes slot, which resolves without loading the join engine", async () => {
        CapabilityRegistry.register(JOIN_CAPABILITY);
        JOIN_INSTALLER.registerGlobals?.({});
        const resolved = await styleClassesResolver()!.resolve(
            "graded",
            { field: "v", method: "equal", count: 2, colors: ["#fff", "#000"] },
            [{ properties: { v: 0 } }, { properties: { v: 1 } }, { properties: { v: 4 } }],
            {}
        );
        expect(resolved?.rules).toHaveLength(3);
        expect(resolved?.title).toBe("Intervalles égaux, 2 classes");
        expect(CapabilityRegistry.isLoaded("join")).toBe(false);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("answers `GeoLeaf.Join.classify` without loading the join engine", async () => {
        CapabilityRegistry.register(JOIN_CAPABILITY);
        const result = await Join.classify([1, 2, 3, 10, 11, 12], { method: "jenks", count: 2 });
        expect(result?.breaks).toEqual([1, 3, 12]);
        expect(CapabilityRegistry.isLoaded("join")).toBe(false);
        await expect(Join.classify([1, 2], { method: "equal", count: 1 })).rejects.toThrow(
            RangeError
        );
    });
});
