/**
 * @geoleaf-plugins/routing — a circuit: the route built, the guidance started
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

let features: unknown[] = [];
let plugins: Record<string, unknown> = {};
let navigation: unknown;
let geolocation = true;
let toasts: { warning(m: string): void } | undefined;
const warning = vi.fn();
const log = vi.fn();

vi.mock("@geoleaf/host-runtime", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@geoleaf/host-runtime")>()),
    coreConfigGet: (_path: string, fallback: unknown) => fallback,
    isCapabilityOn: () => geolocation,
    tLabel: (key: string) => key,
    getUINotifications: () => toasts,
    Log: { warn: (m: string) => log(m) },
}));

const { circuitRoute } = await import("../circuit-route.js");
const { startCircuit } = await import("../circuit-guidance.js");
const { decodePolyline } = await import("../polyline.js");
const { metresBetween } = await import("@geoleaf/host-runtime");

type Pos = [number, number];
const line = (coordinates: unknown, over: Record<string, unknown> = {}): unknown => ({
    geometry: { type: "LineString", coordinates },
    ...over,
});
const NORTH: Pos[] = [
    [6, 45.01],
    [6.02, 45.01],
];
const SOUTH: Pos[] = [
    [6, 45],
    [6.02, 45],
];

// On the page and not in the mock: the lookup of the line reads the namespace itself.
Object.defineProperty(globalThis, "GeoLeaf", {
    configurable: true,
    get: () => ({
        plugins,
        Navigation: navigation,
        Layers: {
            getFeatures: () => features,
            getFeatureById: (_l: string, id: unknown) =>
                features.find((f) => (f as { id?: unknown }).id === id) ?? null,
        },
    }),
});

beforeEach(() => {
    features = [];
    plugins = { isLazyAvailable: () => true, load: () => Promise.resolve() };
    navigation = undefined;
    geolocation = true;
    toasts = { warning };
    warning.mockClear();
    log.mockClear();
});

describe("circuitRoute", () => {
    it("builds one leg, no manoeuvre, no duration, the geodesic length", () => {
        const built = circuitRoute([SOUTH]);
        if (!built.ok) throw new Error("refused");
        const metres = metresBetween(SOUTH[0] as Pos, SOUTH[1] as Pos);
        expect(built.route.legs).toEqual([{ distance: metres, duration: 0, steps: [] }]);
        expect(built.route.distance).toBe(metres);
        expect(built.route.waypoints.map((w) => w.coordinates)).toEqual(SOUTH);
        expect(decodePolyline(built.route.geometry, 5)).toEqual(SOUTH);
    });

    it("hands the altitudes of the data over beside the line, which has none", () => {
        const high = SOUTH.map(([lon, lat], i): [number, number, number] => [lon, lat, 900 + i]);
        const built = circuitRoute([high]);
        expect(built.ok && built.line).toEqual(SOUTH);
        expect(built.ok && built.elevationLine).toEqual(high);
    });

    it("sews parts that meet, writing a shared vertex once", () => {
        const next: Pos[] = [
            [6.02, 45],
            [6.03, 45],
        ];
        const built = circuitRoute([SOUTH, next]);
        expect(built.ok && built.line).toEqual([...SOUTH, next[1]]);
    });

    it("sews a seam of about 40 m, and refuses one of about 80 m", () => {
        const after = (gap: number): Pos[] => [
            [6.02 + gap, 45],
            [6.03, 45],
        ];
        expect(circuitRoute([SOUTH, after(0.0005)]).ok).toBe(true);
        expect(circuitRoute([SOUTH, after(0.001)])).toEqual({ ok: false, reason: "in-pieces" });
    });
});

describe("startCircuit", () => {
    const TARGET = { layerId: "l", featureId: null, lngLat: { lng: 6.01, lat: 45 } };

    it("starts a session of kind « circuit » on the line, whose recompute asks no engine", async () => {
        const start = vi.fn();
        navigation = { start };
        features = [line(SOUTH)];
        await startCircuit(TARGET);
        expect(warning).not.toHaveBeenCalled();
        const [route, given, deps] = start.mock.calls[0] as [
            { geometry: string },
            unknown,
            {
                kind: string;
                elevationLine: unknown;
                recompute(): Promise<unknown>;
                decodeGeometry(g: string): unknown;
            },
        ];
        expect(given).toEqual(SOUTH);
        expect(deps.kind).toBe("circuit");
        expect(deps.elevationLine).toEqual(SOUTH);
        expect(await deps.recompute()).toEqual({ ok: false, reason: "refused" });
        expect(deps.decodeGeometry(route.geometry)).toEqual(SOUTH);
    });

    it.each([
        ["the plugin is absent", () => void (plugins = {}), "noGuidance"],
        ["the geolocation is off", () => void (geolocation = false), "noGuidance"],
        [
            "the plugin does not load",
            () => void (plugins["load"] = () => Promise.reject(new Error("x"))),
            "noGuidance",
        ],
        ["the loaded plugin has no start", () => void (navigation = {}), "noGuidance"],
        ["the line is not found", () => void (features = []), "notFound"],
        [
            "the line has a hole",
            () =>
                void (features = [
                    { geometry: { type: "MultiLineString", coordinates: [SOUTH, NORTH] } },
                ]),
            "inPieces",
        ],
    ])("says it when %s", async (_case, arrange, key) => {
        navigation = { start: vi.fn() };
        features = [line(SOUTH)];
        arrange();
        await startCircuit(TARGET);
        expect(warning).toHaveBeenCalledWith(`routing.circuit.${key}`);
    });

    it("writes the refusal in the console when the page has no notifications", async () => {
        toasts = undefined;
        await startCircuit(TARGET);
        expect(log).toHaveBeenCalledTimes(1);
    });
});
