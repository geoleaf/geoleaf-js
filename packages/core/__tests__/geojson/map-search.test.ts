/**
 * Unit tests — `GeoLeaf.Layers.searchAll` and `GeoLeaf.Layers.reveal`: an object of a map never
 * opened is found by its name, and choosing it opens that map on it.
 *
 * The index is served by a stubbed `fetch` at the address the profile loader would give, so what
 * is played is the real reader: one request, at the first search, and asked again after a failure.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FeatureMatch, LayerDataApi } from "../../src/contracts/layer-data.contract.js";

const { buildLayersPublicApi } = await import("../../src/kernel/geojson/layers-public-api.ts");
const { GeoJSONShared } = await import("../../src/kernel/geojson/shared.ts");
const { setSearchIndexSource } = await import("../../src/kernel/config/search-index-source.ts");

interface Theme {
    id: string;
    label: string;
    layers: Array<{ id: string; visible?: boolean }>;
}

const THEMES: Theme[] = [
    { id: "energy", label: "Énergie", layers: [{ id: "plants" }] },
    { id: "spare", label: "Réserve", layers: [{ id: "stations", visible: false }] },
    { id: "travel", label: "Voyager", layers: [{ id: "stations" }, { id: "trails" }] },
];

const INDEX = {
    version: 1,
    layers: {
        stations: {
            label: "Gares de voyageurs",
            rows: [
                [["Rennes"], null, -1.67, 48.1],
                [["Lyon Part-Dieu"], "s2", 4.86, 45.76],
            ],
        },
        trails: {
            label: "Sentiers",
            rows: [[["Tour du lac"], "t1", 6, 46, [5.9, 45.9, 6.1, 46.1]]],
        },
        plants: { label: "Centrales", rows: [[["Centrale de Rennes"], "p9", 0, 0]] },
        orphan: { label: "Sans carte", rows: [[["Rennes"], "o", 0, 0]] },
    },
};

let api: LayerDataApi;
let fetchMock: ReturnType<typeof vi.fn>;
let adapter: Record<"fitBounds" | "flyTo" | "setFeatureState", ReturnType<typeof vi.fn>>;
let setTheme: ReturnType<typeof vi.fn<(id: string, opts?: unknown) => Promise<void>>>;
let current: string;
let loaded: Record<string, boolean>;
const host = globalThis as unknown as { GeoLeaf?: Record<string, unknown> };

function feature(id: string | undefined, name: string): GeoJSON.Feature {
    return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [1, 1] },
        properties: { ...(id && { id }), name },
    };
}

/** Puts a layer on the map, through the production write path. */
function seed(id: string, label: string, features: GeoJSON.Feature[], isOn = true): void {
    GeoJSONShared.state.layers.set(id, {
        id,
        label,
        config: { searchable: { fields: ["name"] } } as never,
        geometryType: "point",
    });
    api.setData(id, features);
    loaded[id] = isOn;
}

const answer = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });

beforeEach(() => {
    GeoJSONShared.reset();
    adapter = { fitBounds: vi.fn(), flyTo: vi.fn(), setFeatureState: vi.fn() };
    GeoJSONShared.state.adapter = { ...adapter, updateLayerData: vi.fn() } as never;
    api = buildLayersPublicApi();
    current = "energy";
    loaded = {};
    setTheme = vi.fn(async (id: string) => {
        await Promise.resolve();
        current = id;
    });
    host.GeoLeaf = {
        ThemeSelector: {
            getOfferedThemes: () => THEMES,
            getCurrentTheme: () => current,
            setTheme,
        },
        _LayerVisibilityManager: {
            getVisibilityState: (id: string) => ({ logicalState: loaded[id] }),
        },
    };
    fetchMock = vi.fn(async () => Promise.resolve(answer(INDEX)));
    vi.stubGlobal("fetch", fetchMock);
    setSearchIndexSource("http://localhost/profiles/demo/search-index.json?t=1");
});

afterEach(() => {
    GeoJSONShared.reset();
    setSearchIndexSource(null);
    delete host.GeoLeaf;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe("searchAll — what is found", () => {
    it("an object of a map never opened, with the map to open and where it is, in words", async () => {
        expect(await api.searchAll("part-dieu")).toEqual([
            {
                label: "Lyon Part-Dieu",
                lat: 45.76,
                lng: 4.86,
                layerId: "stations",
                layerLabel: "Gares de voyageurs",
                featureId: "s2",
                themeId: "travel",
                detail: "Gares de voyageurs · Voyager",
            },
        ]);
    });

    it("« gare de Rennes »: the kind comes from the layer, the name from the object", async () => {
        const hits = await api.searchAll("gare de Rennes");
        expect(hits.map((h) => [h.label, h.layerId])).toEqual([["Rennes", "stations"]]);
        expect(await api.searchAll("gares de voyageurs")).toEqual([]);
    });

    it("from another map, a word of the name begins with what is typed", async () => {
        const rows = [
            [["Rivarennes"], null, 0, 0],
            [["Vern-Rennes"], null, 1, 1],
        ];
        fetchMock.mockResolvedValueOnce(
            answer({ version: 1, layers: { stations: { label: "Gares", rows } } })
        );
        seed("plants", "Centrales", [feature("p1", "Varennes")]);
        const hits = await api.searchAll("rennes");
        expect(hits.map((h) => h.label).sort()).toEqual(["Varennes", "Vern-Rennes"]);
    });

    it("the bounds of what is not a point", async () => {
        const [hit] = await api.searchAll("tour du lac");
        expect(hit?.bounds).toEqual({ west: 5.9, south: 45.9, east: 6.1, north: 46.1 });
    });

    it("nothing that no offered map can show", async () => {
        const hits = await api.searchAll("rennes", { limit: 50 });
        expect(hits.map((h) => h.layerId)).not.toContain("orphan");
    });

    it("an object of the map shown is not sent elsewhere, and is not told twice", async () => {
        seed("plants", "Centrales", [feature("p9", "Centrale de Rennes")]);
        const hits = await api.searchAll("centrale de rennes");
        expect(hits).toHaveLength(1);
        expect(hits[0]).not.toHaveProperty("themeId");
    });

    it("an object held since a map left behind names that map again", async () => {
        seed("stations", "Gares de voyageurs", [feature("s1", "Vitré")], false);
        const [hit] = await api.searchAll("vitré");
        expect(hit).toMatchObject({ featureId: "s1", themeId: "travel" });
    });

    it("one of the map shown, switched off by its reader, stays one of that map", async () => {
        seed("plants", "Centrales", [feature("p1", "Flamanville")], false);
        const [hit] = await api.searchAll("flamanville");
        expect(hit).toMatchObject({ featureId: "p1" });
        expect(hit).not.toHaveProperty("themeId");
    });

    it("other maps take half of the answer at most, the map shown takes what is left", async () => {
        const rows = Array.from({ length: 20 }, (_, i) => [[`Borne ${i}`], `b${i}`, 0, 0]);
        fetchMock.mockResolvedValueOnce(
            answer({ version: 1, layers: { stations: { label: "Bornes", rows } } })
        );
        seed(
            "plants",
            "Centrales",
            Array.from({ length: 20 }, (_, i) => feature(`c${i}`, `voir borne ${i}`))
        );
        const hits = await api.searchAll("borne", { limit: 5 });
        expect(hits.map((h) => h.themeId)).toEqual([
            "travel",
            "travel",
            "travel",
            undefined,
            undefined,
        ]);
    });

    it("honours `layerIds`, a blank query and a limit of zero", async () => {
        expect(await api.searchAll("rennes", { layerIds: ["trails"] })).toEqual([]);
        expect(await api.searchAll("  ")).toEqual([]);
        expect(await api.searchAll("rennes", { limit: 0 })).toEqual([]);
    });
});

describe("searchAll — the index", () => {
    it("is asked for once, at the first search", async () => {
        expect(fetchMock).not.toHaveBeenCalled();
        await api.searchAll("rennes");
        await api.searchAll("lyon");
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("a profile without one answers as `search` does, and asks for nothing", async () => {
        setSearchIndexSource(null);
        seed("plants", "Centrales", [feature("p1", "Flamanville")]);
        expect(await api.searchAll("flamanville")).toEqual(api.search("flamanville"));
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("unreadable, it leaves the map's own layers, and is asked for again", async () => {
        seed("plants", "Centrales", [feature("p1", "Flamanville")]);
        fetchMock.mockResolvedValueOnce(answer({}, 404));
        expect(await api.searchAll("flamanville")).toHaveLength(1);
        expect(await api.searchAll("part-dieu")).toHaveLength(1);
    });

    it("of another format, it is ignored", async () => {
        fetchMock.mockResolvedValueOnce(answer({ ...INDEX, version: 2 }));
        expect(await api.searchAll("part-dieu")).toEqual([]);
    });

    it("too slow, it does not hold the answer back", async () => {
        vi.useFakeTimers();
        seed("plants", "Centrales", [feature("p1", "Flamanville")]);
        fetchMock.mockReturnValueOnce(new Promise(() => undefined));
        const pending = api.searchAll("flamanville");
        await vi.advanceTimersByTimeAsync(2000);
        expect(await pending).toHaveLength(1);
    });

    it("is not used without a network: no other map could be opened", async () => {
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
        expect(await api.searchAll("part-dieu")).toEqual([]);
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe("reveal", () => {
    const station: FeatureMatch = {
        label: "Lyon Part-Dieu",
        lat: 45.76,
        lng: 4.86,
        layerId: "stations",
        layerLabel: "Gares de voyageurs",
        featureId: "s2",
        themeId: "travel",
    };

    it("frames the place, opens its map without moving the camera, then selects it", async () => {
        setTheme.mockImplementationOnce(async (id) => {
            expect(adapter.flyTo).toHaveBeenCalledWith({ lat: 45.76, lng: 4.86 }, 17);
            await Promise.resolve();
            current = id;
            seed("stations", "Gares", [feature("s2", "Lyon Part-Dieu")]);
        });
        expect(await api.reveal(station)).toBe(true);
        expect(setTheme).toHaveBeenCalledWith("travel", { keepView: true });
        expect(adapter.flyTo).toHaveBeenCalledTimes(1);
        expect(adapter.setFeatureState).toHaveBeenCalledWith("stations", "s2", { selected: true });
    });

    it("fits what is not a point, and shows an object without an id all the same", async () => {
        const bounds = { west: 1, south: 2, east: 3, north: 4 };
        expect(await api.reveal({ ...station, featureId: null, bounds })).toBe(true);
        expect(adapter.fitBounds).toHaveBeenCalledWith(bounds, expect.anything());
        expect(adapter.setFeatureState).not.toHaveBeenCalled();
    });

    it("on the map shown, focuses the object and opens nothing", async () => {
        seed("plants", "Centrales", [feature("p1", "Flamanville")]);
        const [hit] = api.search("flamanville");
        expect(hit && (await api.reveal(hit))).toBe(true);
        expect(setTheme).not.toHaveBeenCalled();
        expect(adapter.setFeatureState).toHaveBeenCalledWith("plants", "p1", { selected: true });
    });

    it("says no when the map cannot be opened, and does not throw", async () => {
        setTheme.mockRejectedValueOnce(new Error("no such theme"));
        expect(await api.reveal(station)).toBe(false);
    });

    it("lets go of a first choice still loading when another is made", async () => {
        seed("stations", "Gares", [feature("s2", "Lyon Part-Dieu"), feature("s3", "Vitré")]);
        const first = api.reveal(station);
        const second = api.reveal({ ...station, label: "Vitré", featureId: "s3" });
        expect(await Promise.all([first, second])).toEqual([false, true]);
        expect(adapter.setFeatureState).toHaveBeenCalledTimes(1);
        expect(adapter.setFeatureState).toHaveBeenCalledWith("stations", "s3", { selected: true });
    });

    it("says no when there is no map", async () => {
        GeoJSONShared.state.adapter = null;
        expect(await api.reveal(station)).toBe(false);
        expect(setTheme).not.toHaveBeenCalled();
    });
});
