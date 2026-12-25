/**
 * @tests kernel/themes/theme-applier/deferred — a declared read, then the layer's display
 *
 * The reader, the resolver of declared layers and the theme cache are the real ones: only the
 * profile, the network, the device's store and the drawing of the layer are played here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const profile = vi.hoisted((): { current: unknown } => ({ current: null }));
vi.mock("../../src/kernel/config/config-primitives.js", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    Config: { getActiveProfile: () => profile.current, get: () => undefined },
}));

import { readThroughDeclaredSeam } from "../../src/kernel/geojson/declared-layer-seam.js";
import { LoaderSingleLayer } from "../../src/kernel/geojson/loader/single-layer.js";
import { ThemeApplierDeferred as TA } from "../../src/kernel/themes/theme-applier/deferred.js";

const HOUR = 60 * 60_000;
const collection = (n: number): object => ({
    type: "FeatureCollection",
    features: [
        { type: "Feature", properties: { n }, geometry: { type: "Point", coordinates: [1, 2] } },
    ],
});

const host = globalThis as { GeoLeaf?: unknown };
const previousHost = host.GeoLeaf;
const loader = LoaderSingleLayer as { _loadSingleLayer: unknown };
const realLoad = loader._loadSingleLayer;

/** The definitions handed to the drawing of the layer, one per display. */
let shown: { _cachedData?: unknown }[];
let stored: Map<string, { data: unknown; profileId: string | null; timestamp: number }>;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    shown = [];
    stored = new Map();
    loader._loadSingleLayer = async (
        _id: string,
        _label: string,
        def: { _cachedData?: unknown }
    ) => {
        shown.push(def);
        return { id: "layer" };
    };
    host.GeoLeaf = {
        Storage: {
            DB: {
                getLayer: async (id: string) => stored.get(id) ?? null,
                cacheLayer: async (id: string, data: unknown, profileId: string | null) => {
                    stored.set(id, { data, profileId, timestamp: Date.now() });
                },
                removeLayer: async (id: string) => void stored.delete(id),
            },
        },
    };
    profile.current = {
        id: "p",
        layers: [
            { id: "sites", data: { dataUrl: "https://data.example/sites.geojson" } },
            { id: "walked", data: { ogcApi: { url: "https://data.example/c" } } },
            { id: "sourceless" },
        ],
    };
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    host.GeoLeaf = previousHost;
    loader._loadSingleLayer = realLoad;
});

describe("a declared read, then the layer's display", () => {
    it("🛑 the answer read serves the first display only, and never enters the theme cache", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => new Response(JSON.stringify(collection(1))))
        );
        await readThroughDeclaredSeam("sites", {});
        await TA._loadLayerFromProfile("sites");
        expect(shown[0]?._cachedData).toEqual(collection(1));
        expect(stored.size).toBe(0);
        // A later display, in this page or another, finds nothing kept: it asks the source.
        vi.setSystemTime(Date.now() + 24 * HOUR);
        await TA._loadLayerFromProfile("sites");
        expect(shown[1]?._cachedData).toBeUndefined();
    });

    it("what the theme cache really holds is still served, and stored again", async () => {
        stored.set("sites", { data: collection(7), profileId: "p", timestamp: Date.now() - HOUR });
        await TA._loadLayerFromProfile("sites");
        expect(shown[0]?._cachedData).toEqual(collection(7));
        expect(stored.get("sites")?.timestamp).toBe(Date.now());
    });
});

describe("why a declared layer cannot be read, judged on its declaration", () => {
    it("🛑 a layer walked from an OGC API says so, though it has no address of its own", async () => {
        await expect(readThroughDeclaredSeam("walked", {})).rejects.toMatchObject({
            reason: "ogcApi",
        });
    });

    it.each(["sourceless", "ghost"])("%s: there is nothing to read", async (layerId) => {
        await expect(readThroughDeclaredSeam(layerId, {})).rejects.toMatchObject({
            reason: "undeclared",
        });
    });
});
