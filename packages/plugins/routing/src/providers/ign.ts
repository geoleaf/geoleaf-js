/*!
 * @geoleaf-plugins/routing — IGN Géoplateforme adapter
 *
 * Builds a request for IGN's public itinerary service, calls it, and hands the body to the
 * normaliser. Fetched at the first computation, never at boot.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { metresBetween } from "@geoleaf/host-runtime";
import type {
    IRouteProvider,
    RouteFailure,
    RouteOutcome,
    RouteRequest,
    Waypoint,
} from "../model.js";
import { normalizeIgn } from "../normalize-ign.js";
import { askRoute, lonLatTexts, IGN_ATTRIBUTION } from "./http.js";
import { buildEngineUrl } from "../engine-url.js";

/**
 * ## Why the resource is fixed
 *
 * The service offers the same roads through several engines. `bdtopo-osrm` answers the manoeuvre
 * vocabulary and the polyline precision of the model, and names a street with a text; another
 * resource answers an object there, and would have to be read differently.
 *
 * ## Why a success is not trusted
 *
 * 🛑 **A point outside France is not refused.** Measured: Berlin to Potsdam answers a success of
 * 0 m, both stops attached to one road in Alsace. Nothing in the answer says so but the attached
 * points themselves, hence {@link FARTHEST_ATTACHMENT_METRES}.
 */

/**
 * GeoLeaf travel profile → IGN profile. The service knows cars and pedestrians only: no bike, and
 * no grading of the mountain paths, which its pedestrian does take.
 */
const PROFILE: Readonly<Partial<Record<RouteRequest["profile"], string>>> = {
    car: "car",
    foot: "pedestrian",
    hike: "pedestrian",
};

/**
 * Beyond this distance between a stop and the road it was attached to, in METRES, the stop is
 * outside the country the service covers. Wide enough for a stop far from any road, in the forest
 * of Guiana or on the coast.
 */
const FARTHEST_ATTACHMENT_METRES = 20_000;

/**
 * Names an HTTP error that is really an answer about the map.
 *
 * ⚠️ The message is what tells it apart: the service answers « No path found » with a 404, the
 * status of a wrong address too.
 *
 * @param body The body of the error.
 * @returns `no-route` when the message says so, `null` otherwise.
 */
function classifyRefusal(body: unknown): RouteFailure | null {
    const message = (body as { error?: { message?: unknown } | null } | null)?.error?.message;
    return typeof message === "string" && /no path found/i.test(message) ? "no-route" : null;
}

/**
 * Tells whether a stop was attached to a road of another country.
 *
 * @param asked The stops as asked.
 * @param attached The stops as the service attached them.
 * @returns `true` when one of them is too far from where it was asked.
 */
function leavesTheCountry(asked: readonly Waypoint[], attached: readonly Waypoint[]): boolean {
    return asked.some((stop, i) => {
        const at = attached[i];
        return (
            at !== undefined &&
            metresBetween(stop.coordinates, at.coordinates) > FARTHEST_ATTACHMENT_METRES
        );
    });
}

/**
 * Builds the IGN adapter for one endpoint.
 *
 * @param endpoint Base URL of the navigation service, without `/itineraire`.
 * @param timeoutMs How long the engine is given to answer.
 * @param query Query parameters every request must carry.
 * @returns The provider.
 */
export function createIgnProvider(
    endpoint: string,
    timeoutMs: number,
    query: Readonly<Record<string, string>>
): IRouteProvider {
    return {
        id: "ign",
        attribution: IGN_ATTRIBUTION,
        async route(request: RouteRequest): Promise<RouteOutcome> {
            const profile = PROFILE[request.profile];
            // Nothing is sent: a bike drawn on a car's route would be a route nobody asked for.
            if (profile === undefined) return { ok: false, reason: "unsupported-mode" };

            const stops = lonLatTexts(request.waypoints);
            const middle = stops.slice(1, -1).join("|");
            const url = buildEngineUrl(endpoint, "/itineraire", {
                ...query,
                resource: "bdtopo-osrm",
                profile,
                optimization: "fastest",
                start: stops[0] ?? "",
                end: stops[stops.length - 1] ?? "",
                ...(middle ? { intermediates: middle } : {}),
                getSteps: "true",
                geometryFormat: "polyline",
                distanceUnit: "meter",
                timeUnit: "second",
                crs: "EPSG:4326",
            });
            return askRoute({
                url,
                timeoutMs,
                classify: classifyRefusal,
                read(body) {
                    const route = normalizeIgn(body);
                    if (!route) return "malformed";
                    return leavesTheCountry(request.waypoints, route.waypoints)
                        ? "out-of-reach"
                        : route;
                },
            });
        },
    };
}
