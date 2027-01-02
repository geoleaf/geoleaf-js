/*!
 * @geoleaf-plugins/routing — The one door to an engine
 *
 * Asks an engine and refuses what no map can show: an answer that names a place off the Earth.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { IRouteProvider, RouteOutcome, RouteRequest, RouteResult } from "./model.js";
import { decodePolyline } from "./polyline.js";

/**
 * Whether a position exists. A longitude may run past ±180, up to a full turn: a line across the
 * antimeridian is often written that way.
 *
 * @param position `[lon, lat]`, as an answer gives it.
 */
export function isPlace(position: readonly number[] | undefined): boolean {
    const [lon = NaN, lat = NaN] = position ?? [];
    return Math.abs(lon) <= 360 && Math.abs(lat) <= 90;
}

/** Whether every stop, manoeuvre and vertex of a route exists. */
function isOnEarth(route: RouteResult): boolean {
    const { waypoints, legs, geometry } = route;
    return (
        (waypoints ?? []).every((stop) => isPlace(stop.coordinates)) &&
        (legs ?? []).every((leg) => (leg.steps ?? []).every((step) => isPlace(step.location))) &&
        (!geometry || decodePolyline(geometry, 5).every(isPlace))
    );
}

/**
 * Asks an engine for a route.
 *
 * Every request of the plugin goes through here, so that an engine registered by the application
 * is read with the same care as the ones shipped.
 *
 * @param provider The engine.
 * @param request What is asked.
 * @returns Its answer, or `malformed` when a position of the route is not a number or lies
 *   outside the Earth: drawn, it would throw in the map. An engine that throws still throws.
 */
export async function askEngine(
    provider: IRouteProvider,
    request: RouteRequest
): Promise<RouteOutcome> {
    const answer = await provider.route(request);
    return answer.ok && !isOnEarth(answer.route) ? { ok: false, reason: "malformed" } : answer;
}
