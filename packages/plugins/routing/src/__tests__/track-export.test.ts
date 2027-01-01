/**
 * @geoleaf-plugins/routing — a track saved as a GPX file
 *
 * The file is read back by the reader of `file-import`, the one an integrator of both would use:
 * what is written here and lost there would be lost for them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gpxConverter } from "../../../file-import/src/converters/gpx-converter.js";
import { encodePolyline } from "../polyline.js";
import type { RouteResult } from "../model.js";

type Pos = [number, number] | [number, number, number];

const saved: { blob: Blob; name: string }[] = [];
const info = vi.fn();
const warning = vi.fn();
let features: unknown[] = [];
let layer: unknown;
let compute: ((line: Pos[], options: { signal: AbortSignal }) => Promise<unknown>) | undefined;
let sheet = false;

vi.mock("@geoleaf/host-runtime", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@geoleaf/host-runtime")>()),
    coreConfigGet: (_path: string, fallback: unknown) => fallback,
    downloadBlob: (blob: Blob, name: string) => {
        saved.push({ blob, name });
        return Promise.resolve();
    },
    savesThroughShareSheet: () => sheet,
    getUINotifications: () => ({ info, warning, error: vi.fn() }),
    tLabel: (key: string) => key,
}));

Object.defineProperty(globalThis, "GeoLeaf", {
    configurable: true,
    get: () => ({
        ElevationProfile: compute && { compute },
        GeoJSON: { getLayerById: () => layer },
        Layers: {
            getFeatures: () => features,
            getFeatureById: (_l: string, id: unknown) =>
                features.find((f) => (f as { id?: unknown }).id === id) ?? null,
        },
    }),
});

const { exportCircuit, exportItinerary, readyOnCard } = await import("../track-export.js");

/** An elevation profile along a meridian: 100 m at the start, one more metre every metre walked. */
const uphill =
    (credits: string[] = []) =>
    (line: Pos[]) => {
        const metres =
            (Math.abs((line[line.length - 1] as Pos)[1] - line[0]![1]) * Math.PI * 6371008.8) / 180;
        const distances = Float64Array.from({ length: 11 }, (_, i) => (metres * i) / 10);
        return Promise.resolve({
            ok: true,
            profile: { distances, elevations: distances.map((d) => 100 + d), credits },
        });
    };

const LINE: Pos[] = [
    [6, 45],
    [6, 45.001],
    [6, 45.004],
    [6, 45.01],
];
const route = (attribution = "© Moteur"): RouteResult => ({
    distance: 1112,
    duration: 800,
    legs: [],
    geometry: encodePolyline(LINE as [number, number][], 5),
    waypoints: [{ coordinates: [6, 45] }, { coordinates: [6, 45.01] }],
    provider: "ign",
    attribution,
});
const STOPS = [
    { coordinates: [6.0001, 45] as const, name: "Gîte & Lac" },
    { coordinates: [6, 45.004] as const },
    { coordinates: [6, 45.01] as const, name: "Col" },
];

interface ReadFeature {
    geometry: { type: string; coordinates: Pos[] };
    properties: Record<string, unknown>;
}

/** The last file handed over, as written and as `file-import` reads it. */
const lastFile = async () => {
    await vi.waitFor(() => expect(saved.length).toBeGreaterThan(0));
    const { blob, name } = saved[saved.length - 1]!;
    const text = await blob.text();
    const data = (await gpxConverter.convert(text)).data as unknown as {
        features: ReadFeature[];
        metadata: { name: string; description?: string };
    };
    return { ...data, name, mime: blob.type, text };
};
const tracks = (all: ReadFeature[]) => all.filter((f) => f.geometry.type !== "Point");

beforeEach(() => {
    saved.length = 0;
    features = [];
    layer = undefined;
    compute = undefined;
    sheet = false;
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
});

describe("an itinerary", () => {
    it("is read back with the same vertices, the same stops, in the same order", async () => {
        compute = uphill();
        exportItinerary(route(), STOPS);
        const file = await lastFile();
        const points = file.features.filter((f) => f.geometry.type === "Point");
        expect(points.map((f) => f.properties["title"])).toEqual([
            "Gîte & Lac",
            "routing.step.via",
            "Col",
        ]);
        expect(points.map((f) => f.geometry.coordinates.slice(0, 2))).toEqual(
            STOPS.map((stop) => [...stop.coordinates])
        );
        const [track] = tracks(file.features);
        expect(track?.geometry.coordinates.map((c) => c.slice(0, 2))).toEqual(LINE);
        expect(file.mime).toBe("application/gpx+xml");
        expect(file.name).toBe("Gîte & Lac – Col.gpx");
        // The format wants the waypoints before the track.
        expect(file.text.lastIndexOf("<wpt")).toBeLessThan(file.text.indexOf("<trk>"));
    });

    it("carries at each vertex the altitude at ITS distance, not that of its rank", async () => {
        compute = uphill();
        exportItinerary(route(), STOPS);
        const [track] = tracks((await lastFile()).features);
        const altitudes = track!.geometry.coordinates.map((c) => c[2]!);
        [100, 211.2, 544.8, 1212].forEach((expected, i) =>
            expect(Math.abs(altitudes[i]! - expected)).toBeLessThan(1)
        );
        expect(info).not.toHaveBeenCalled();
    });

    it("credits the engine and the altitudes in plain text", async () => {
        compute = uphill(['<a href="https://x.test">© Relief</a>']);
        exportItinerary(route("© <b>Moteur</b>"), STOPS);
        const { metadata, text } = await lastFile();
        expect(metadata.description).toBe("© Moteur — © Relief");
        expect(text).not.toMatch(/&lt;|<a /);
    });

    it.each([
        ["without the plugin", undefined],
        ["when the profile cannot be had", () => Promise.resolve({ ok: false, reason: "network" })],
        ["when the computation throws", () => Promise.reject(new Error("x"))],
    ])("leaves all the same %s, and says so", async (_why, answer) => {
        compute = answer;
        exportItinerary(route(), STOPS);
        const { text, features: read } = await lastFile();
        expect(text).not.toContain("<ele>");
        expect(tracks(read)[0]?.geometry.coordinates).toHaveLength(LINE.length);
        expect(info).toHaveBeenCalledWith("routing.gpx.noAltitude");
    });

    it("does not wait for ever", async () => {
        const patience = new AbortController();
        vi.spyOn(AbortSignal, "timeout").mockReturnValue(patience.signal);
        compute = (_line, { signal }) =>
            new Promise((resolve) =>
                signal.addEventListener("abort", () => resolve({ ok: false, reason: "aborted" }))
            );
        exportItinerary(route(), STOPS);
        exportItinerary(route(), STOPS);
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(saved).toHaveLength(0);
        patience.abort();
        expect((await lastFile()).text).not.toContain("<ele>");
        // The second press waited for the first: one file.
        expect(saved).toHaveLength(1);
    });
});

describe("a circuit", () => {
    const circuit = (geometry: unknown, properties: Record<string, unknown> = { id: 1 }) => {
        features = [{ id: 1, geometry, properties }];
        return { layerId: "trails", featureId: 1, properties };
    };

    it("in pieces keeps its holes: one segment each, no line drawn between them", async () => {
        const parts = [LINE.slice(0, 2), LINE.slice(2)];
        exportCircuit(circuit({ type: "MultiLineString", coordinates: parts }));
        const { text } = await lastFile();
        expect(text.match(/<trkseg>/g)).toHaveLength(2);
        expect(text.match(/<trkpt/g)).toHaveLength(4);
    });

    it("keeps the altitudes of its data, and asks for the missing ones with the data's line", async () => {
        const asked: Pos[][] = [];
        const answer = uphill();
        compute = (line) => {
            asked.push(line);
            return answer(line);
        };
        const mixed: Pos[] = [
            [6, 45, 900],
            [6, 45.001],
            [6, 45.004, 950.25],
            [6, 45.01],
        ];
        exportCircuit(circuit({ type: "LineString", coordinates: mixed }));
        const [track] = tracks((await lastFile()).features);
        const altitudes = track!.geometry.coordinates.map((c) => c[2]!);
        expect([altitudes[0], altitudes[2]]).toEqual([900, 950.25]);
        expect(Math.round(altitudes[1]!)).toBe(211);
        expect(asked[0]).toEqual(mixed);
    });

    it("asks nothing when the data has every altitude", async () => {
        const spy = vi.fn();
        compute = spy;
        const full = LINE.map((c, i) => [...c, 10 + i]);
        exportCircuit(circuit({ type: "LineString", coordinates: full }));
        await lastFile();
        expect(spy).not.toHaveBeenCalled();
    });

    it("takes a line all at zero for a line without altitudes", async () => {
        exportCircuit(circuit({ type: "LineString", coordinates: LINE.map((c) => [...c, 0]) }));
        expect((await lastFile()).text).not.toContain("<ele>");
    });

    it("is named after itself, and credits its layer", async () => {
        layer = { label: "Sentiers", config: { data: { attribution: "IGN", licence: "LO 2.0" } } };
        const name = 'Tour : "A/B"  <x>.';
        exportCircuit(circuit({ type: "LineString", coordinates: LINE }, { id: 1, name }));
        const file = await lastFile();
        expect(file.name).toBe("Tour A B x.gpx");
        expect(file.metadata.description).toBe("IGN — LO 2.0");
    });

    it("without a name takes its layer's", async () => {
        layer = { label: "Sentiers" };
        exportCircuit(circuit({ type: "LineString", coordinates: LINE }));
        expect((await lastFile()).name).toBe("Sentiers.gpx");
    });

    it("that cannot be found again is said", () => {
        exportCircuit({ layerId: "trails", featureId: 9 });
        expect(warning).toHaveBeenCalledWith("routing.gpx.notFound");
        expect(saved).toHaveLength(0);
    });
});

describe("where a file goes through the share sheet", () => {
    beforeEach(() => {
        sheet = true;
    });
    const TRAIL = { layerId: "trails", featureId: 1, properties: { name: "Boucle" } };
    const open = () =>
        document.dispatchEvent(new CustomEvent("geoleaf:feature:click", { detail: TRAIL }));
    const withButton = (actionId: string) => {
        layer = { config: { attributes: { fields: [{ options: { actionId } }] } } };
        features = [{ id: 1, geometry: { type: "LineString", coordinates: LINE } }];
    };

    it("is ready when the card opens: the press opens the sheet at once, altitudes included", async () => {
        const answer = vi.fn(uphill());
        compute = answer;
        withButton("routing.gpx");
        readyOnCard("routing.gpx");
        open();
        await vi.waitFor(() => expect(answer).toHaveBeenCalled());
        await new Promise((resolve) => setTimeout(resolve, 0));
        exportCircuit(TRAIL);
        // No wait between the press and the file: after one, the sheet would be refused.
        expect(saved).toHaveLength(1);
        expect((await lastFile()).text).toContain("<ele>");
        expect(answer).toHaveBeenCalledTimes(1);
    });

    it("leaves without altitudes rather than after a wait", async () => {
        compute = () => new Promise(() => {});
        const geometry = encodePolyline(
            [
                [7, 45],
                [7, 46],
            ],
            5
        );
        exportItinerary({ ...route(), geometry }, STOPS, true);
        exportItinerary({ ...route(), geometry }, STOPS);
        expect(saved).toHaveLength(1);
        expect((await lastFile()).text).not.toContain("<ele>");
    });

    it("asks for nothing when the card has no such button", async () => {
        const spy = vi.fn();
        compute = spy;
        withButton("routing.circuit");
        open();
        await new Promise((resolve) => setTimeout(resolve, 10));
        expect(spy).not.toHaveBeenCalled();
    });

    it("elsewhere, nothing is computed before the press", async () => {
        sheet = false;
        const spy = vi.fn();
        compute = spy;
        exportItinerary(route(), STOPS, true);
        await new Promise((resolve) => setTimeout(resolve, 10));
        expect(spy).not.toHaveBeenCalled();
    });
});
