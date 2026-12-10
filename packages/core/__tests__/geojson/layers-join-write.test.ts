/**
 * `GeoLeaf.Layers` writes on a layer that declares a `join` — the joined fields survive them.
 *
 * 🛑 THE DEFECT: the join ran on the loader's three paths only (load, re-read, OGC refresh). A
 * collection replaced by `setData`, or completed by `mergeFeatures` or `addFeature`, reached the
 * store and the map without its joined fields, and a style by classes on one of them drew every
 * feature with its default rule.
 *
 * The table read at the layer's load is kept in memory, so the write joins before it reaches the
 * map: one write, members still synchronous. A table not read yet is read after the write, and
 * the layer is written again once joined.
 *
 * Proven through the REAL installer, registry and engine; `fetch` serves a synthetic table and
 * the adapter is a stub.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { JoinDeclaration, JoinReport } from "../../src/contracts/join.contract.js";
import type { LayerDataApi } from "../../src/contracts/layer-data.contract.js";
import { JOIN_INSTALLER } from "../../src/capabilities/join/install.js";
import { JOIN_CAPABILITY } from "../../src/capabilities/join/join-capability.js";
import { CapabilityRegistry } from "../../src/kernel/api/index.js";
import { provideLayerDataEnricher } from "../../src/kernel/shared/layer-data-enricher-slot.js";
import { enrichLayerData } from "../../src/kernel/geojson/loader/layer-enrichment.js";
import { buildLayersPublicApi } from "../../src/kernel/geojson/layers-public-api.js";
import { GeoJSONShared } from "../../src/kernel/geojson/shared.js";

const DECL: JoinDeclaration = {
    table: { url: "https://example.test/rates.csv", format: "csv" },
    on: { feature: "code", table: "GEO" },
    fields: { rate: { column: "VAL", type: "number" } },
};
const CSV = "GEO,VAL\n01001,12.5\n01002,3\n01003,7\n";

const fetchMock = vi.fn<typeof fetch>();
const reports: JoinReport[] = [];
const onReport = (e: Event) => reports.push((e as CustomEvent<JoinReport>).detail);

const pt = (code: string): GeoJSON.Feature => ({
    type: "Feature",
    id: code,
    geometry: { type: "Point", coordinates: [0, 0] },
    properties: { id: code, code },
});
const rate = (f: { properties?: Record<string, unknown> | null } | undefined) =>
    f?.properties?.["rate"];

let api: LayerDataApi;
let adapter: { updateLayerData: ReturnType<typeof vi.fn>; applyDataDiff: ReturnType<typeof vi.fn> };
let layer = 0;
let id = "";

const stored = () => GeoJSONShared.getLayerById(id)?.features ?? [];

/** A layer as the loader leaves it: declared with its join, loaded once, its table read. */
async function loadedLayer(): Promise<void> {
    GeoJSONShared.state.layers.set(id, {
        id,
        config: { id, join: DECL } as never,
        geometryType: "point",
    });
    const data = { type: "FeatureCollection", features: [pt("01001")] };
    await enrichLayerData(data, { id, join: DECL }, id, "load");
    GeoJSONShared.setLayerCollection(id, data);
}

beforeEach(() => {
    id = `joined-${++layer}`;
    CapabilityRegistry._reset();
    CapabilityRegistry.register(JOIN_CAPABILITY);
    JOIN_INSTALLER.registerGlobals?.({});
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => new Response(CSV));
    vi.stubGlobal("fetch", fetchMock);
    GeoJSONShared.reset();
    adapter = { updateLayerData: vi.fn(), applyDataDiff: vi.fn(() => true) };
    GeoJSONShared.state.adapter = adapter as never;
    api = buildLayersPublicApi();
    reports.length = 0;
    document.addEventListener("geoleaf:join:report", onReport);
});

afterEach(() => {
    document.removeEventListener("geoleaf:join:report", onReport);
    GeoJSONShared.reset();
    provideLayerDataEnricher(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("a layer whose table is already read", () => {
    it("🛑 setData joins the new collection before it reaches the map, in one write", async () => {
        await loadedLayer();
        reports.length = 0;

        api.setData(id, [pt("01002"), pt("01003")]);

        expect(stored().map(rate)).toEqual([3, 7]);
        expect(adapter.updateLayerData).toHaveBeenCalledTimes(1);
        const sent = adapter.updateLayerData.mock.calls[0]![1] as GeoJSON.FeatureCollection;
        expect(sent.features.map(rate)).toEqual([3, 7]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(reports).toHaveLength(1);
        expect(reports[0]).toMatchObject({ layerId: id, joined: 2 });
    });

    it("🛑 mergeFeatures joins the incoming features, and keeps the layer's report", async () => {
        await loadedLayer();
        reports.length = 0;

        api.mergeFeatures(id, [pt("01002")]);

        expect(stored().map(rate)).toEqual([12.5, 3]);
        const diff = adapter.applyDataDiff.mock.calls[0]![1] as { add: GeoJSON.Feature[] };
        expect(diff.add.map(rate)).toEqual([3]);
        expect(reports).toHaveLength(0);
    });

    it("🛑 addFeature joins the added feature", async () => {
        await loadedLayer();

        api.addFeature(id, pt("01003"));

        expect(rate(stored()[1] as GeoJSON.Feature)).toBe(7);
    });

    it("a feature without a row receives null, as at the load", async () => {
        await loadedLayer();

        api.setData(id, [pt("99999")]);

        expect(stored().map(rate)).toEqual([null]);
    });
});

describe("a layer whose table is not read yet", () => {
    it("🛑 writes at once, then writes the layer again once joined", async () => {
        GeoJSONShared.state.layers.set(id, {
            id,
            config: { id, join: DECL } as never,
            geometryType: "point",
        });

        api.setData(id, [pt("01001")]);
        expect(adapter.updateLayerData).toHaveBeenCalledTimes(1);

        await vi.waitFor(() => expect(adapter.updateLayerData).toHaveBeenCalledTimes(2));
        expect(stored().map(rate)).toEqual([12.5]);
        const sent = adapter.updateLayerData.mock.calls[1]![1] as GeoJSON.FeatureCollection;
        expect(sent.features.map(rate)).toEqual([12.5]);
    });

    it("does not write again when a later call replaced the collection meanwhile", async () => {
        GeoJSONShared.state.layers.set(id, {
            id,
            config: { id, join: DECL } as never,
            geometryType: "point",
        });
        let release!: () => void;
        fetchMock.mockImplementationOnce(
            () => new Promise((resolve) => (release = () => resolve(new Response(CSV))))
        );

        api.setData(id, [pt("01001")]);
        GeoJSONShared.setLayerCollection(id, { type: "FeatureCollection", features: [] });
        // The engine is a lazy chunk: the table is asked for once it is loaded.
        await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        release();
        await new Promise((r) => setTimeout(r, 20));

        expect(adapter.updateLayerData).toHaveBeenCalledTimes(1);
        expect(stored()).toEqual([]);
    });
});

describe("a layer without a join", () => {
    it("is written as before — no table read", () => {
        GeoJSONShared.state.layers.set(id, { id, config: { id } as never, geometryType: "point" });

        api.setData(id, [pt("01001")]);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(rate(stored()[0] as GeoJSON.Feature)).toBeUndefined();
    });
});
