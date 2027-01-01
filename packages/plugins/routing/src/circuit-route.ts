/*!
 * @geoleaf-plugins/routing — A line of the map, as a route to follow
 *
 * Guidance follows a route. A circuit already has its geometry: this gives it the shape guidance
 * expects, and asks no engine.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { metresBetween, sewLine } from "@geoleaf/host-runtime";
import type { RouteResult } from "./model.js";
import { encodePolyline } from "./polyline.js";

/** A position, `[longitude, latitude]`. */
type Position = readonly [number, number];

/** A position of the data, with or without an altitude. */
type LinePosition = readonly [number, number, ...number[]];

/** What building the route answers. */
type CircuitRoute =
    | {
          readonly ok: true;
          readonly route: RouteResult;
          readonly line: readonly Position[];
          /** The line as the data holds it, altitudes included when it has some. */
          readonly elevationLine: readonly LinePosition[];
      }
    /** `in-pieces`: the line has a real hole, and nobody knows what is in it. */
    | { readonly ok: false; readonly reason: "in-pieces" };

/**
 * Turns a line into a route of one leg, without a manoeuvre: guidance then follows the line alone.
 *
 * ⚠️ The duration is zero, as on a straight section: no engine computed one, and an invented figure
 * would read as a measured one. The attribution is empty for the same reason — the line belongs to
 * a layer of the map, which credits its own source.
 *
 * @param parts The parts of the line, each of two positions or more.
 * @returns The route and its line, or why it cannot be followed.
 */
export function circuitRoute(parts: readonly (readonly LinePosition[])[]): CircuitRoute {
    const sewn = sewLine(parts);
    if (!sewn) return { ok: false, reason: "in-pieces" };
    // Guidance follows a line on the ground; the altitudes travel beside it.
    const line = sewn.map(([lon, lat]): Position => [lon, lat]);

    let distance = 0;
    for (let i = 1; i < line.length; i++) {
        distance += metresBetween(line[i - 1] as Position, line[i] as Position);
    }
    return {
        ok: true,
        line,
        elevationLine: sewn,
        route: {
            distance,
            duration: 0,
            legs: [{ distance, duration: 0, steps: [] }],
            geometry: encodePolyline(line, 5),
            waypoints: [
                { coordinates: line[0] as Position },
                { coordinates: line[line.length - 1] as Position },
            ],
            provider: "circuit",
            attribution: "",
        },
    };
}
