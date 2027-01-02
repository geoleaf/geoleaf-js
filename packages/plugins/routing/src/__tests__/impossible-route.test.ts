/**
 * impossible-route.test.ts — an engine that answers a place that does not exist is an engine that
 * cannot be read: nothing of it is drawn, framed or followed, and it is said.
 */
import * as maplibregl from "maplibre-gl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { askEngine } from "../ask-engine.js";
import { computeRoute } from "../compute-route.js";
import type { IRouteProvider, RouteResult, Waypoint } from "../model.js";
import { encodePolyline } from "../polyline.js";
import { clearRouteCache } from "../route-cache.js";

// The bounds conversion of the map engine, which `fitBounds` runs first: it throws on a latitude
// over 90 degrees.
const map = vi.hoisted(() => ({ fitBounds: (_bounds: never): void => undefined }));
map.fitBounds = (bounds) => void maplibregl.LngLatBounds.convert(bounds);
vi.mock("@geoleaf/host-runtime", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@geoleaf/host-runtime")>()),
    getNativeMap: () => map,
}));
const { fitRouteIfOutOfView } = await import("../fit-route.js");

type Pair = readonly [number, number];
const FROM: Pair = [2, 48];
const TO: Pair = [3, 49];
const stops: readonly Waypoint[] = [{ coordinates: FROM }, { coordinates: TO }];

/** A route whose line, last stop and manoeuvre are where the case puts them. */
function route(at: { line?: Pair; stop?: Pair; step?: Pair } = {}): RouteResult {
    const step = { distance: 1, duration: 1, name: "", location: at.step ?? TO };
    return {
        distance: 1,
        duration: 1,
        legs: [{ distance: 1, duration: 1, steps: [step] }],
        geometry: encodePolyline([FROM, at.line ?? TO], 5),
        waypoints: [{ coordinates: FROM }, { coordinates: at.stop ?? TO }],
        provider: "x",
        attribution: "© Test",
    } as unknown as RouteResult;
}
const engine = (answer: RouteResult): IRouteProvider => ({
    id: "x",
    attribution: "© Test",
    route: async () => ({ ok: true, route: answer }),
});
const request = { waypoints: stops, profile: "driving", language: "fr" } as never;

beforeEach(() => clearRouteCache());

describe("a route through a place that does not exist", () => {
    it.each([
        ["its line", { line: [3, 95] as const }],
        ["a longitude of its line", { line: [554.5, 48] as const }],
        ["a stop", { stop: [3, 91] as const }],
        ["a stop that is not a number", { stop: [3, Number.NaN] as const }],
        ["a manoeuvre", { step: [3, -200] as const }],
    ])("is refused for %s", async (_what, at) => {
        const refused = { ok: false, reason: "malformed" };
        expect(await computeRoute(engine(route(at)), request)).toEqual(refused);
        expect(await askEngine(engine(route(at)), request)).toEqual(refused);
    });

    it("witness: a route on Earth is taken, across the antimeridian too", async () => {
        expect(await computeRoute(engine(route()), request)).toMatchObject({ ok: true });
        const across = route({ line: [181, -17], stop: [-179, -17] });
        expect(await askEngine(engine(across), request)).toEqual({ ok: true, route: across });
    });

    it("never takes the framing down, whoever computed it", () => {
        expect(() => fitRouteIfOutOfView(route({ stop: [3, 95] }))).not.toThrow();
        expect(fitRouteIfOutOfView(route())).toBe(true);
    });
});
