/*!
 * @geoleaf-plugins/routing — A route that reaches every stop
 *
 * Asks the engine, and draws straight what it cannot reach: a leg without a path, and the gap
 * between a stop and the nearest point of the network.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { metresBetween } from "@geoleaf/host-runtime";
import { askEngine } from "./ask-engine.js";
import type {
    DirectSection,
    IRouteProvider,
    RouteLeg,
    RouteOutcome,
    RouteRequest,
    RouteResult,
    Waypoint,
} from "./model.js";
import { decodePolyline, encodePolyline } from "./polyline.js";
import { cachedRoute, rememberRoute } from "./route-cache.js";
import { closeGaps } from "./stop-gap.js";

/**
 * ## Why the legs are asked again one by one
 *
 * An engine refuses the WHOLE request when a single leg has no path, and does not say which one.
 * Asking each leg is the only way to keep the ones it can compute. It costs requests on that
 * failure alone, and they leave one after the other: a public instance caps its callers.
 *
 * ## Why this is not in the adapters
 *
 * Here it serves every engine, including one an integrator registers.
 */

/**
 * A straight leg between two stops.
 *
 * @param provider The engine that found nothing.
 * @param from Where it starts.
 * @param to Where it ends.
 * @returns A route of one leg, without duration nor manoeuvre.
 */
function straightRoute(provider: IRouteProvider, from: Waypoint, to: Waypoint): RouteResult {
    const distance = metresBetween(from.coordinates, to.coordinates);
    return {
        distance,
        duration: 0,
        legs: [{ distance, duration: 0, steps: [] }],
        geometry: encodePolyline([from.coordinates, to.coordinates], 5),
        directSections: [{ leg: 0, from: 0, to: 1, whole: true }],
        waypoints: [from, to],
        provider: provider.id,
        attribution: provider.attribution,
    };
}

/**
 * Puts one-leg routes end to end.
 *
 * Two consecutive legs may not meet exactly: each ends where the engine attached their common
 * stop. The short link between them belongs to the straight side when there is one, so that a
 * straight line leaves from the last point computed.
 *
 * @param parts The routes, in travel order. At least one.
 * @returns The whole route.
 */
function joinRoutes(parts: readonly RouteResult[]): RouteResult {
    const line: [number, number][] = [];
    const legs: RouteLeg[] = [];
    const sections: DirectSection[] = [];

    parts.forEach((part, leg) => {
        const points = decodePolyline(part.geometry, 5);
        const own = (part.directSections ?? []).map((s) => ({ ...s, leg }));
        const end = line[line.length - 1];
        const start = points[0];
        const meets = end && start && end[0] === start[0] && end[1] === start[1];
        const offset = meets ? line.length - 1 : line.length;

        const previous = sections[sections.length - 1];
        if (end && !meets) {
            if (own[0]?.from === 0) own[0] = { ...own[0], from: -1 };
            else if (previous?.to === line.length - 1) {
                sections[sections.length - 1] = { ...previous, to: offset };
            }
        }
        sections.push(...own.map((s) => ({ ...s, from: s.from + offset, to: s.to + offset })));
        line.push(...(meets ? points.slice(1) : points));
        legs.push(...part.legs);
    });

    const first = parts[0] as RouteResult;
    return {
        distance: legs.reduce((sum, leg) => sum + leg.distance, 0),
        duration: legs.reduce((sum, leg) => sum + leg.duration, 0),
        legs,
        geometry: encodePolyline(line, 5),
        ...(sections.length > 0 ? { directSections: sections } : {}),
        waypoints: [
            ...first.waypoints.slice(0, 1),
            ...parts.flatMap((part) => part.waypoints.slice(-1)),
        ],
        provider: first.provider,
        attribution: first.attribution,
    };
}

/**
 * One leg on its own, straight when the engine finds no path.
 *
 * @param provider The engine.
 * @param request The whole request the leg belongs to.
 * @param from Where the leg starts.
 * @param to Where it ends.
 * @returns The leg as a route, or the failure of the engine — never `no-route`.
 */
async function computeLeg(
    provider: IRouteProvider,
    request: RouteRequest,
    from: Waypoint,
    to: Waypoint
): Promise<RouteOutcome> {
    const legRequest: RouteRequest = { ...request, waypoints: [from, to] };
    const known = cachedRoute(legRequest);
    if (known) return { ok: true, route: known };

    const outcome = await askEngine(provider, legRequest);
    if (!outcome.ok && outcome.reason !== "no-route") return outcome;
    const route = outcome.ok
        ? closeGaps(outcome.route, legRequest.waypoints)
        : straightRoute(provider, from, to);
    rememberRoute(legRequest, route);
    return { ok: true, route };
}

/**
 * Computes a route that goes as far as the engine can, and straight beyond.
 *
 * ⚠️ Only `no-route` is replaced by a straight line. A timeout, a lost network, a quota or a trip
 * the engine does not take on says nothing about the map: drawn straight, it would pass for an
 * answer. A trip out of reach as a whole is still asked leg by leg, each one being shorter.
 *
 * @param provider The engine.
 * @param request What is asked.
 * @returns The route, or the failure of the engine — never `no-route`.
 */
export async function computeRoute(
    provider: IRouteProvider,
    request: RouteRequest
): Promise<RouteOutcome> {
    const stops = request.waypoints;
    const outcome = await askEngine(provider, request);
    if (outcome.ok) return { ok: true, route: closeGaps(outcome.route, stops) };
    const aboutTheTrip = outcome.reason === "no-route" || outcome.reason === "out-of-reach";
    if (!aboutTheTrip || stops.length < 2) return outcome;

    const [origin, destination] = stops as readonly [Waypoint, Waypoint];
    if (stops.length === 2) {
        if (outcome.reason !== "no-route") return outcome;
        return { ok: true, route: straightRoute(provider, origin, destination) };
    }

    const parts: RouteResult[] = [];
    for (let i = 1; i < stops.length; i++) {
        const leg = await computeLeg(
            provider,
            request,
            stops[i - 1] as Waypoint,
            stops[i] as Waypoint
        );
        if (!leg.ok) return leg;
        parts.push(leg.route);
    }
    return { ok: true, route: joinRoutes(parts) };
}
