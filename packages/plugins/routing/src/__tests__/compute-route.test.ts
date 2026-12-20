/**
 * Unit tests — a route that reaches every stop, and what it costs in requests.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { computeRoute } from "../compute-route.js";
import type {
    IRouteProvider,
    RouteOutcome,
    RouteRequest,
    RouteResult,
    Waypoint,
} from "../model.js";
import { normalizeOsrm } from "../normalize-osrm.js";
import { decodePolyline, encodePolyline } from "../polyline.js";
import { clearRouteCache } from "../route-cache.js";
import { metresBetween } from "@geoleaf/host-runtime";

const A: Waypoint = { coordinates: [55.45, -20.88], name: "A" };
const B: Waypoint = { coordinates: [55.27, -21.01], name: "B" };
const C: Waypoint = { coordinates: [57.5, -20.16], name: "C" };
const NO_ROUTE: RouteOutcome = { ok: false, reason: "no-route" };

/** A computed leg that ends `short` degrees before its destination. */
function computed(from: Waypoint, to: Waypoint, short = 0): RouteOutcome {
    const end: [number, number] = [to.coordinates[0] + short, to.coordinates[1]];
    const distance = metresBetween(from.coordinates, end);
    const step = { distance, duration: 60, name: "", maneuver: "depart", location: end };
    return {
        ok: true,
        route: {
            distance,
            duration: 60,
            legs: [{ distance, duration: 60, steps: [step] }],
            geometry: encodePolyline([from.coordinates, end], 5),
            waypoints: [from, { ...to, coordinates: end }],
            provider: "x",
            attribution: "© Test",
        },
    };
}

/** The requests received, and how many were in flight at once. */
let requests: RouteRequest[] = [];
let peak = 0;

/** An engine answering with `answer`, one turn of the event loop later. */
function engine(answer: (r: RouteRequest) => RouteOutcome): IRouteProvider {
    let flying = 0;
    return {
        id: "x",
        attribution: "© Test",
        route: async (request) => {
            requests.push(request);
            peak = Math.max(peak, ++flying);
            await new Promise((r) => setTimeout(r, 0));
            flying--;
            return answer(request);
        },
    };
}

const ask = (provider: IRouteProvider, ...waypoints: Waypoint[]) =>
    computeRoute(provider, { waypoints, profile: "car", language: "fr" });

/** Unwraps a success. */
function routeOf(outcome: RouteOutcome): RouteResult {
    if (!outcome.ok) throw new Error(outcome.reason);
    return outcome.route;
}

/** An engine that only knows the island of A and B. */
const islandOnly = (r: RouteRequest): RouteOutcome =>
    r.waypoints.includes(C) ? NO_ROUTE : computed(r.waypoints[0]!, r.waypoints[1]!);

beforeEach(() => {
    requests = [];
    peak = 0;
    clearRouteCache();
});

describe("computeRoute", () => {
    it("une réponse du moteur coûte UNE requête et ressort inchangée", async () => {
        const answer = computed(A, B);
        const outcome = await ask(
            engine(() => answer),
            A,
            B
        );
        expect(routeOf(outcome)).toBe(routeOf(answer));
        expect(requests).toHaveLength(1);
    });

    it("🛑 deux étapes sans chemin : un trait droit, et UNE seule requête", async () => {
        const route = routeOf(
            await ask(
                engine(() => NO_ROUTE),
                A,
                C
            )
        );
        expect(requests).toHaveLength(1);
        expect(route.directSections).toEqual([{ leg: 0, from: 0, to: 1, whole: true }]);
        expect(route.duration).toBe(0);
        expect(route.legs[0]!.steps).toEqual([]);
        expect(route.distance).toBeCloseTo(metresBetween(A.coordinates, C.coordinates), 6);
        expect(route).toMatchObject({ provider: "x", attribution: "© Test" });
    });

    it("🛑 trois étapes, une île : le tronçon calculé est gardé, l'autre est droit", async () => {
        const route = routeOf(await ask(engine(islandOnly), A, B, C));
        expect(requests.map((r) => r.waypoints.length)).toEqual([3, 2, 2]);
        expect(peak).toBe(1);
        expect(route.directSections).toEqual([{ leg: 1, from: 1, to: 2, whole: true }]);
        expect(route.legs.map((l) => l.steps.length)).toEqual([1, 0]);
        expect(route.duration).toBe(60);
        expect(route.distance).toBeCloseTo(
            route.legs.reduce((sum, l) => sum + l.distance, 0),
            6
        );
        expect(route.waypoints.map((w) => w.name)).toEqual(["A", "B", "C"]);
    });

    it("🛑 un trajet trop long pour le moteur n'est pas tracé droit", async () => {
        const tooFar: RouteOutcome = { ok: false, reason: "out-of-reach" };
        const provider = engine(() => tooFar);
        expect(await ask(provider, A, C)).toEqual(tooFar);
        expect(requests).toHaveLength(1);
        expect(await ask(provider, A, B, C)).toEqual(tooFar);
    });

    it("trop long en une demande, il est demandé tronçon par tronçon", async () => {
        const route = routeOf(
            await ask(
                engine((r) =>
                    r.waypoints.length > 2
                        ? { ok: false, reason: "out-of-reach" }
                        : computed(r.waypoints[0]!, r.waypoints[1]!)
                ),
                A,
                B,
                C
            )
        );
        expect(route.legs).toHaveLength(2);
        expect(route.directSections).toBeUndefined();
    });

    it("un tronçon déjà demandé ne repart pas au moteur", async () => {
        const provider = engine(islandOnly);
        await ask(provider, A, B, C);
        requests = [];
        await ask(provider, A, B, C);
        // The whole request only: the caller caches that one.
        expect(requests.map((r) => r.waypoints.length)).toEqual([3]);
    });

    it("le trait droit part du dernier point CALCULÉ, pas de l'étape", async () => {
        // 0.0003° is 31 m: too short to be a gap, long enough for the two ends not to meet.
        const provider = engine((r) =>
            r.waypoints.includes(C) ? NO_ROUTE : computed(A, B, 0.0003)
        );
        const route = routeOf(await ask(provider, A, B, C));
        const [section] = route.directSections!;
        const line = decodePolyline(route.geometry, 5);
        expect(line[section!.from]![0]).toBeCloseTo(B.coordinates[0] + 0.0003, 5);
        expect(line[section!.to]).toEqual([57.5, -20.16]);
    });

    it.each(["timeout", "network", "http", "malformed", "refused"] as const)(
        "🛑 une panne « %s » n'est JAMAIS un trait droit, à aucune des deux passes",
        async (reason) => {
            const failure: RouteOutcome = { ok: false, reason };
            expect(
                await ask(
                    engine(() => failure),
                    A,
                    C
                )
            ).toEqual(failure);
            const second = engine((r) => (r.waypoints.length === 3 ? NO_ROUTE : failure));
            expect(await ask(second, A, B, C)).toEqual(failure);
        }
    );

    it("OSRM s'arrête à un kilomètre du Lac Blanc : l'écart est fermé tout droit", async () => {
        const file = path.resolve(import.meta.dirname, "../../fixtures/osrm-hike.json");
        const answer = normalizeOsrm(JSON.parse(fs.readFileSync(file, "utf8")))!;
        const lake: Waypoint = { coordinates: [6.892, 45.981] };
        const start: Waypoint = { coordinates: [6.8875, 45.9606] };
        const provider = engine(() => ({ ok: true, route: answer }));
        const route = routeOf(await ask(provider, start, lake));
        expect(route.directSections).toHaveLength(1);
        expect(route.distance - answer.distance).toBeGreaterThan(1000);
        expect(route.distance - answer.distance).toBeLessThan(1100);
        const line = decodePolyline(route.geometry, 5);
        expect(metresBetween(line[line.length - 1]!, lake.coordinates)).toBeLessThan(2);
    });
});
