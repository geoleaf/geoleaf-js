/*!
 * @geoleaf-plugins/routing — Distance between a stop and its route
 *
 * Closes, with a straight line, the gap an engine leaves between a stop and the nearest point of
 * the network it could reach.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { metresBetween } from "@geoleaf/host-runtime";
import type { DirectSection, RouteLeg, RouteResult, RouteStep, Waypoint } from "./model.js";
import { decodePolyline, encodePolyline } from "./polyline.js";

/**
 * ## Why an engine's success is checked here
 *
 * An engine attaches each stop to the nearest road it can find, and answers a success whatever
 * that distance is: measured on the local Valhalla, a stop placed at sea rendered a 34 km route
 * and no signal of any kind. The waypoints of its response are the ones it was sent, so they
 * cannot tell either. Only the geometry shows where the route really goes.
 *
 * ## Why the gap also lengthens a manoeuvre
 *
 * Guidance rescales the manoeuvres of a leg to the leg's length. A gap added to the leg alone
 * would stretch every one of them, and each turn would be announced at the wrong place. Added to
 * the first or the last manoeuvre — the departure, the arrival — it leaves the others where the
 * engine put them.
 */

/** A position, `[longitude, latitude]`. */
type Position = readonly [number, number];

/**
 * Beyond this distance, the gap is drawn. METRES. Below it, the gap is the ordinary distance
 * between a stop and the road beside it, and the accuracy of a GPS fix.
 */
const GAP_METRES = 50;

/** More than the distance between any two places on Earth, in METRES. */
const FARTHEST_METRES = 25_000_000;

/**
 * Share of the route's length within which the vertex of a middle stop is looked for, around the
 * place its legs' distances give. An engine's distances and the length of its line differ by
 * about a percent.
 */
const SEARCH_SHARE = 0.02;

/**
 * How far each vertex of a line is from its start.
 *
 * @param line The line.
 * @returns One distance per vertex, in METRES.
 */
export function metresAlong(line: readonly Position[]): number[] {
    let total = 0;
    let previous = line[0];
    return line.map((at) => {
        total += previous ? metresBetween(previous, at) : 0;
        previous = at;
        return total;
    });
}

/**
 * Finds the vertex where each stop is attached to the line.
 *
 * ⚠️ Looked for around the distance its legs give, never over the whole line: a loop passes the
 * same place twice, and the nearest vertex of all may belong to the other passage.
 *
 * @param line The decoded geometry.
 * @param legs The legs of the route.
 * @param stops The stops as asked.
 * @returns One index per stop, never decreasing.
 */
function attachmentIndexes(
    line: readonly Position[],
    legs: readonly RouteLeg[],
    stops: readonly Waypoint[]
): number[] {
    const along = metresAlong(line);
    const length = along[along.length - 1] as number;
    const declared = legs.reduce((sum, leg) => sum + leg.distance, 0);
    const scale = declared > 0 ? length / declared : 0;

    const indexes = [0];
    let expected = 0;
    for (let stop = 1; stop < stops.length - 1; stop++) {
        expected += (legs[stop - 1] as RouteLeg).distance * scale;
        const asked = (stops[stop] as Waypoint).coordinates;
        const previous = indexes[stop - 1] as number;
        let best = previous;
        let bestScore = Infinity;
        for (let i = previous; i < line.length; i++) {
            const offset = Math.abs((along[i] as number) - expected);
            // Outside the window, only the place along the line counts, after any candidate inside.
            const score =
                offset <= length * SEARCH_SHARE + GAP_METRES
                    ? metresBetween(line[i] as Position, asked)
                    : FARTHEST_METRES + offset;
            if (score < bestScore) {
                best = i;
                bestScore = score;
            }
        }
        indexes.push(best);
    }
    indexes.push(line.length - 1);
    return indexes;
}

/**
 * Adds the gaps of a leg to its length, its first manoeuvre and its last one.
 *
 * @param leg The leg.
 * @param before Gap at its start, in METRES.
 * @param after Gap at its end, in METRES.
 * @returns The leg, longer by both.
 */
function lengthen(leg: RouteLeg, before: number, after: number): RouteLeg {
    const last = leg.steps.length - 1;
    const steps = leg.steps.map((step, i): RouteStep => {
        const extra = (i === 0 ? before : 0) + (i === last ? after : 0);
        return extra > 0 ? { ...step, distance: step.distance + extra } : step;
    });
    return { ...leg, distance: leg.distance + before + after, steps };
}

/**
 * Extends a route to the stops it ends short of.
 *
 * @param route The route as the engine computed it, without any straight section yet.
 * @param stops The stops as the user placed them.
 * @returns The same object when every stop is reached, or when the route does not hold one leg
 *          per pair of stops; otherwise a route whose gaps are straight `directSections`.
 */
export function closeGaps(route: RouteResult, stops: readonly Waypoint[]): RouteResult {
    const line = decodePolyline(route.geometry, 5);
    if (line.length < 2 || route.legs.length !== stops.length - 1) return route;

    const attached = attachmentIndexes(line, route.legs, stops);
    const gaps = stops.map((stop, i) => {
        const metres = metresBetween(stop.coordinates, line[attached[i] as number] as Position);
        return metres > GAP_METRES ? metres : 0;
    });
    if (gaps.every((gap) => gap === 0)) return route;

    const out: Position[] = [];
    const sections: DirectSection[] = [];
    const legs = route.legs.map((leg, i) => {
        const before = gaps[i] as number;
        const after = gaps[i + 1] as number;
        const part = line.slice(attached[i], (attached[i + 1] as number) + 1);
        if (before > 0) {
            // The previous leg already ended on this stop, unless this is the first one.
            if (i === 0) out.push((stops[i] as Waypoint).coordinates);
            sections.push({ leg: i, from: out.length - 1, to: out.length, whole: false });
            out.push(...part);
        } else {
            out.push(...(i === 0 ? part : part.slice(1)));
        }
        if (after > 0) {
            sections.push({ leg: i, from: out.length - 1, to: out.length, whole: false });
            out.push((stops[i + 1] as Waypoint).coordinates);
        }
        return lengthen(leg, before, after);
    });

    return {
        ...route,
        distance:
            route.distance +
            legs.reduce((sum, l, i) => sum + l.distance - (route.legs[i] as RouteLeg).distance, 0),
        legs,
        geometry: encodePolyline(out, 5),
        directSections: sections,
        waypoints: route.waypoints.map((wp, i) =>
            gaps[i] ? { ...wp, coordinates: (stops[i] as Waypoint).coordinates } : wp
        ),
    };
}
