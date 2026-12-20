/**
 * Unit tests — closing the gap between a stop and the network.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { describe, it, expect } from "vitest";
import type { RouteResult, Waypoint } from "../model.js";
import { decodePolyline, encodePolyline } from "../polyline.js";
import { metresBetween } from "@geoleaf/host-runtime";
import { closeGaps } from "../stop-gap.js";

type Position = [number, number];

/** Degrees of latitude in one metre, on the sphere the module measures with. */
const DEG = 360 / (2 * Math.PI * 6_371_000);
/** A position `x` metres east and `y` metres north of the equator's origin. */
const at = (x: number, y: number): Position => [x * DEG, y * DEG];
const stop = (p: Position): Waypoint => ({ coordinates: p });

/** A route whose legs run along the given lines, three equal manoeuvres each. */
function routeOver(...lines: Position[][]): RouteResult {
    const legs = lines.map((line) => {
        const distance = line
            .slice(1)
            .reduce((sum, p, i) => sum + metresBetween(line[i] as Position, p), 0);
        const step = { distance: distance / 3, duration: 10, name: "", maneuver: "turn" };
        return {
            distance,
            duration: 30,
            steps: [1, 2, 3].map(() => ({ ...step, location: line[0] as Position })),
        };
    });
    return {
        distance: legs.reduce((sum, l) => sum + l.distance, 0),
        duration: 30 * legs.length,
        legs,
        geometry: encodePolyline(
            lines.flatMap((l, i) => (i === 0 ? l : l.slice(1))),
            5
        ),
        waypoints: [lines[0]![0]!, ...lines.map((l) => l[l.length - 1]!)].map(stop),
        provider: "x",
        attribution: "© Test",
    };
}

/** The straight sections, as the pairs of positions they join, rounded to the metre. */
function drawn(route: RouteResult): number[][][] {
    const line = decodePolyline(route.geometry, 5);
    return (route.directSections ?? []).map((s) =>
        line.slice(s.from, s.to + 1).map((p) => p.map((v) => Math.round(v / DEG)))
    );
}

const ROAD = [at(0, 0), at(500, 0), at(1000, 0)];

describe("closeGaps", () => {
    it("🛑 49 m ne change rien, 51 m trace un trait", () => {
        const route = routeOver(ROAD);
        expect(closeGaps(route, [stop(at(0, 0)), stop(at(1000, 49))])).toBe(route);
        const closed = closeGaps(route, [stop(at(0, 0)), stop(at(1000, 51))]);
        expect(closed.directSections).toEqual([{ leg: 0, from: 2, to: 3, whole: false }]);
    });

    it("le trait part du dernier point calculé et atteint l'étape, au départ comme à l'arrivée", () => {
        const closed = closeGaps(routeOver(ROAD), [stop(at(0, 200)), stop(at(1000, 300))]);
        const ends = drawn(closed);
        expect(ends).toHaveLength(2);
        expect(ends[0]![0]![1]).toBeCloseTo(200, -1);
        expect(ends[0]![1]![1]).toBe(0);
        expect(ends[1]![0]![1]).toBe(0);
        expect(ends[1]![1]![1]).toBeCloseTo(300, -1);
        expect(closed.waypoints[1]!.coordinates).toEqual(at(1000, 300));
    });

    it("🛑 l'écart allonge la première et la dernière manœuvre, jamais celles du milieu", () => {
        // Guidance rescales the manoeuvres to the leg: with the gap on the leg alone, every turn
        // would be announced at the wrong place.
        const route = routeOver(ROAD);
        const closed = closeGaps(route, [stop(at(0, 200)), stop(at(1000, 300))]);
        const before = route.legs[0]!.steps.map((s) => s.distance);
        const after = closed.legs[0]!.steps.map((s) => s.distance);
        expect(after[0]).toBeCloseTo(before[0]! + 200, 0);
        expect(after[1]).toBe(before[1]);
        expect(after[2]).toBeCloseTo(before[2]! + 300, 0);
        expect(after.reduce((a, b) => a + b, 0)).toBeCloseTo(closed.legs[0]!.distance, 6);
        expect(closed.distance).toBeCloseTo(route.distance + 500, 0);
        expect(closed.duration).toBe(route.duration);
    });

    it("une étape intermédiaire est rejointe puis quittée", () => {
        const route = routeOver(ROAD, [at(1000, 0), at(1500, 0), at(2000, 0)]);
        const closed = closeGaps(route, [stop(at(0, 0)), stop(at(1000, 400)), stop(at(2000, 0))]);
        expect(closed.directSections!.map((s) => [s.leg, s.to - s.from])).toEqual([
            [0, 1],
            [1, 1],
        ]);
        const [out, back] = drawn(closed);
        expect(out![1]).toEqual(back![0]);
        expect(back![1]).toEqual(out![0]);
        expect(closed.distance).toBeCloseTo(closed.legs[0]!.distance + closed.legs[1]!.distance, 6);
    });

    it("🛑 sur une boucle, l'étape s'attache à SON passage, pas au premier venu", () => {
        // Out and back along the same road: every vertex is passed twice. The stop is 400 m from
        // the far end, as close to the way out as to the way back.
        const out = [at(0, 0), at(1000, 0), at(2000, 0), at(3000, 0)];
        const back = [at(3000, 0), at(2000, 0), at(1000, 0), at(0, 0)];
        const route = routeOver([...out, at(2000, 0)], [at(2000, 0), ...back.slice(2)]);
        const closed = closeGaps(route, [stop(at(0, 0)), stop(at(2000, 400)), stop(at(0, 0))]);
        // Vertex 4 is the SECOND passage at 2000; the first is vertex 2.
        expect(closed.directSections![0]).toEqual({ leg: 0, from: 4, to: 5, whole: false });
    });

    it("sans géométrie, ou avec un nombre de tronçons inattendu, la route est rendue telle quelle", () => {
        const route = routeOver(ROAD);
        const far = [stop(at(0, 0)), stop(at(1000, 900))];
        const empty = { ...route, geometry: "" };
        expect(closeGaps(empty, far)).toBe(empty);
        expect(closeGaps(route, [...far, stop(at(0, 900))])).toBe(route);
    });
});
