/**
 * @geoleaf-plugins/routing — the BRouter adapter and its normaliser
 *
 * No network: `fetch` is replaced, and the bodies are answers captured from the server.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { metresBetween } from "@geoleaf/host-runtime";

import { createBrouterProvider } from "../providers/brouter.js";
import { normalizeBrouter } from "../normalize-brouter.js";
import { decodePolyline } from "../polyline.js";
import type { RouteRequest, RouteResult } from "../model.js";

/** Reads one captured answer. */
function fixture(name: string) {
    const file = path.resolve(import.meta.dirname, "../../fixtures", name);
    return JSON.parse(fs.readFileSync(file, "utf8"));
}

const HIKE = fixture("brouter-hike-3-waypoints.json");
const CAR = fixture("brouter-car.json");
const NOT_MAPPED = fixture("brouter-not-mapped.json") as { status: number; body: string };

const REQUEST: RouteRequest = {
    waypoints: [
        { coordinates: [6.8875, 45.9606] },
        { coordinates: [6.892, 45.981] },
        { coordinates: [6.889, 45.9702] },
    ],
    profile: "hike",
    maxHikingDifficulty: 3,
};

let urls: URL[] = [];

/** Installs a `fetch` that answers one text. */
function answering(text: string, status = 200): void {
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
            urls.push(new URL(url));
            return new Response(text, { status });
        })
    );
}

/** A track on a line of latitude 0, with one vertex per longitude. */
function track(longitudes: number[], properties: Record<string, unknown> = {}) {
    return {
        features: [
            {
                geometry: { coordinates: longitudes.map((lon) => [lon, 0, 12]) },
                properties: { "track-length": "1000", "total-time": "100", ...properties },
            },
        ],
    };
}

/** Stops on the same line. */
const stopsAt = (...longitudes: number[]) =>
    longitudes.map((lon) => ({ coordinates: [lon, 0] as const }));

const provider = createBrouterProvider("https://brouter.example", 50, { token: "k" });

beforeEach(() => {
    urls = [];
});
afterEach(() => {
    vi.unstubAllGlobals();
});

describe("BRouter — la question", () => {
    it("tient en UNE requête, avec les paramètres de l'hôte", async () => {
        answering(JSON.stringify(HIKE));
        await provider.route(REQUEST);
        expect(urls).toHaveLength(1);
        expect(urls[0]!.origin + urls[0]!.pathname).toBe("https://brouter.example/brouter");
        expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({
            token: "k",
            lonlats: "6.8875,45.9606|6.892,45.981|6.889,45.9702",
            profile: "hiking-mountain",
            "profile:SAC_scale_limit": "3",
            alternativeidx: "0",
            format: "geojson",
            timode: "2",
        });
    });

    it.each([
        ["car", "car-vario", null],
        ["bike", "trekking", null],
        ["foot", "hiking-mountain", "1"],
        ["hike", "hiking-mountain", "3"],
    ] as const)("%s se demande `%s`, sentiers limités à %s", async (profile, asked, limit) => {
        answering(JSON.stringify(HIKE));
        await provider.route({ ...REQUEST, profile });
        expect(urls[0]!.searchParams.get("profile")).toBe(asked);
        expect(urls[0]!.searchParams.get("profile:SAC_scale_limit")).toBe(limit);
    });
});

describe("BRouter — la réponse", () => {
    const hike = normalizeBrouter(HIKE, REQUEST.waypoints)!;
    const car = normalizeBrouter(CAR, [
        { coordinates: [13.3777, 52.5163] },
        { coordinates: [13.3904, 52.5076] },
    ])!;
    const sum = (values: readonly { distance: number; duration: number }[]) => [
        values.reduce((a, v) => a + v.distance, 0),
        values.reduce((a, v) => a + v.duration, 0),
    ];

    it("lit en nombres la longueur et la durée, que le moteur écrit en textes", () => {
        expect([hike.distance, hike.duration]).toEqual([4667, 5530]);
    });

    it.each<[string, RouteResult, number]>([
        ["randonnée", hike, 2],
        ["voiture", car, 1],
    ])(
        "%s : le total est la somme des tronçons, et chacun la somme de ses pas",
        (_n, route, legs) => {
            expect(route.legs).toHaveLength(legs);
            const [distance, duration] = sum(route.legs);
            expect(distance).toBeCloseTo(route.distance, 3);
            expect(duration).toBeCloseTo(route.duration, 3);
            for (const leg of route.legs) {
                const [metres, seconds] = sum(leg.steps);
                expect(metres).toBeCloseTo(leg.distance, 3);
                expect(seconds).toBeCloseTo(leg.duration, 3);
            }
        }
    );

    it("🛑 coupe la ligne à l'étape : montée au lac, puis retour", () => {
        const [, lake] = hike.waypoints;
        expect(metresBetween(lake!.coordinates, [6.892, 45.981])).toBeLessThan(50);
        expect(hike.legs[0]!.distance).toBeGreaterThan(2500);
        expect(hike.legs[1]!.distance).toBeLessThan(2000);
        // Up is slower than down: the times come from the engine, not from the distance.
        const pace = hike.legs.map((leg) => leg.duration / leg.distance);
        expect(pace[0]!).toBeGreaterThan(pace[1]! * 1.05);
    });

    it("ouvre et ferme chaque tronçon, et retire le demi-tour posé sur l'étape", () => {
        for (const leg of hike.legs) {
            expect(leg.steps[0]!.maneuver).toBe("depart");
            expect(leg.steps.at(-1)).toMatchObject({ maneuver: "arrive", distance: 0 });
        }
        expect(hike.legs[0]!.steps.map((s) => s.modifier)).toEqual([
            undefined,
            "slight right",
            "left",
            "slight right",
            "sharp left",
            "slight right",
            "right",
            "slight right",
            undefined,
        ]);
        expect(hike.legs[1]!.steps).toHaveLength(2);
    });

    it("place ses manœuvres sur la ligne, sans nom de voie ni phrase inventés", () => {
        const line = decodePolyline(car.geometry, 5);
        const steps = car.legs[0]!.steps;
        expect(steps.length).toBeGreaterThan(2);
        for (const step of steps) {
            expect(Math.min(...line.map((p) => metresBetween(p, step.location)))).toBeLessThan(2);
            expect(step.name).toBe("");
            expect("instruction" in step).toBe(false);
        }
    });

    it("crédite OpenStreetMap et le projet", () => {
        expect(hike.attribution).toBe("© OpenStreetMap contributors, BRouter");
    });

    it("🛑 au retour par le même chemin, garde les étapes dans l'ordre", () => {
        // Out to 3 and back: 1.1 is nearer to the vertex of the way back, after stop 3.
        const body = track([0, 1, 2, 3, 2, 1.1, 0]);
        const route = normalizeBrouter(body, stopsAt(0, 1.1, 3, 0))!;
        expect(route.waypoints.map((w) => w.coordinates[0])).toEqual([0, 1, 3, 0]);
    });

    it("🛑 une étape visitée au RETOUR n'est pas placée à l'aller, devant celle d'avant", () => {
        // The line passes 1 twice, and the first passage comes before stop 3.
        const route = normalizeBrouter(track([0, 1, 2, 3, 2, 1, 0]), stopsAt(0, 3, 1, 0))!;
        expect(route.waypoints.map((w) => w.coordinates[0])).toEqual([0, 3, 1, 0]);
        expect(route.legs.map((leg) => Math.round(leg.distance))).toEqual([500, 333, 167]);
    });

    it("🛑 de deux passages également proches, garde le premier", () => {
        const route = normalizeBrouter(track([0, 1, 2, 1, 0]), stopsAt(0, 1, 0))!;
        expect(route.legs.map((leg) => Math.round(leg.distance))).toEqual([250, 750]);
    });

    it("sans durée par sommet, la durée suit la distance", () => {
        const route = normalizeBrouter(track([0, 1, 4], { times: [0, 50] }), stopsAt(0, 1, 4))!;
        expect(route.legs.map((l) => Math.round(l.duration))).toEqual([25, 75]);
    });

    it("lit les ronds-points et les embranchements, et ignore ce qui n'est pas une manœuvre", () => {
        const voicehints = [
            [1, 13, 2, 0, 0],
            [2, 8, 0, 0, 0],
            [3, 16, 0, 0, 0],
            [3, 99],
            null,
            [{ valueOf: 1, toString: 1 }, 2],
        ];
        const route = normalizeBrouter(track([0, 1, 2, 3, 4], { voicehints }), stopsAt(0, 4))!;
        expect(route.legs[0]!.steps.map((s) => [s.maneuver, s.modifier])).toEqual([
            ["depart", undefined],
            ["roundabout", undefined],
            ["fork", "left"],
            ["arrive", undefined],
        ]);
    });
});

describe("BRouter — les échecs", () => {
    it.each([
        ["une étape loin de tout chemin", NOT_MAPPED.body, "no-route"],
        ["aucun tracé", "no track found at pass=0\n", "no-route"],
        ["un îlot", "target island detected for section 1\n", "no-route"],
        ["une région absente", "datafile W10_N45.rd5 not found\n", "out-of-reach"],
    ])("%s", async (_label, text, reason) => {
        answering(text, NOT_MAPPED.status);
        expect(await provider.route(REQUEST)).toEqual({ ok: false, reason });
    });

    it.each([
        [400, "operation killed by thread-priority-watchdog after 12 seconds"],
        [403, "Please, retry later!"],
    ])("🛑 un serveur surchargé (%i) n'est pas une absence de chemin", async (status, text) => {
        answering(text, status);
        expect(await provider.route(REQUEST)).toEqual({ ok: false, reason: "http", status });
    });

    it("un moteur muet est `timeout`", async () => {
        vi.stubGlobal(
            "fetch",
            (_url: string, init: RequestInit) =>
                new Promise((_resolve, reject) => {
                    init.signal!.addEventListener("abort", () =>
                        reject(Object.assign(new Error("aborted"), { name: "AbortError" }))
                    );
                })
        );
        expect(await provider.route(REQUEST)).toEqual({ ok: false, reason: "timeout" });
    });

    it.each([
        ["du texte", "<html>"],
        ["aucun trajet", '{"features":[]}'],
        ["une position illisible", JSON.stringify(track([0, 1, NaN]))],
        ["aucune longueur", JSON.stringify(track([0, 1], { "track-length": "" }))],
    ])("%s en réponse est `malformed`", async (_label, text) => {
        answering(text);
        expect(await provider.route(REQUEST)).toEqual({ ok: false, reason: "malformed" });
    });
});
