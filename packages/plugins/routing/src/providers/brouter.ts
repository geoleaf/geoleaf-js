/*!
 * @geoleaf-plugins/routing — BRouter adapter
 *
 * Builds a BRouter request, calls it, and hands the body to the normaliser. Fetched at the first
 * computation, never at boot.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { IRouteProvider, RouteFailure, RouteOutcome, RouteRequest } from "../model.js";
import { normalizeBrouter } from "../normalize-brouter.js";
import { askRoute, lonLatTexts, BROUTER_ATTRIBUTION } from "./http.js";
import { buildEngineUrl } from "../engine-url.js";

/**
 * GeoLeaf travel profile → BRouter profile, among those every installation carries.
 *
 * ⚠️ The engine has no profile for walking in town: `foot` takes the hiking one, kept off the
 * mountain paths by {@link hardestPath}.
 */
const PROFILE: Readonly<Record<RouteRequest["profile"], string>> = {
    car: "car-vario",
    bike: "trekking",
    foot: "hiking-mountain",
    hike: "hiking-mountain",
};

/**
 * The hardest path a request accepts, on the SAC scale.
 *
 * @param request What is asked.
 * @returns The query parameter to add, or none.
 */
function hardestPath(request: RouteRequest): Record<string, string> {
    const limit =
        request.profile === "foot"
            ? 1
            : request.profile === "hike"
              ? request.maxHikingDifficulty
              : undefined;
    return limit === undefined ? {} : { "profile:SAC_scale_limit": String(limit) };
}

/**
 * Names an HTTP error that is really an answer about the map.
 *
 * 🛑 **The engine writes every refusal as a plain sentence, with an HTTP 400** — an overloaded
 * server included, which says nothing about the map and stays an `http` failure.
 *
 * - « …-position not mapped… » is a stop with no way within 250 m, and « island detected » a stop
 *   on a way joined to nothing: no path, as other engines answer it.
 * - « datafile … not found » is a region the server does not hold: it looked for nothing.
 *
 * @param body The body of the error: a text, in practice.
 * @returns What the sentence says of the trip, `null` for any other refusal.
 */
function classifyRefusal(body: unknown): RouteFailure | null {
    if (typeof body !== "string") return null;
    if (/-position not mapped|no track found|island detected/.test(body)) return "no-route";
    return /datafile .* not found/.test(body) ? "out-of-reach" : null;
}

/**
 * Builds the BRouter adapter for one endpoint.
 *
 * @param endpoint Base URL of the server, without `/brouter`.
 * @param timeoutMs How long the engine is given to answer.
 * @param query Query parameters every request must carry.
 * @returns The provider.
 */
export function createBrouterProvider(
    endpoint: string,
    timeoutMs: number,
    query: Readonly<Record<string, string>>
): IRouteProvider {
    return {
        id: "brouter",
        attribution: BROUTER_ATTRIBUTION,
        async route(request: RouteRequest): Promise<RouteOutcome> {
            const url = buildEngineUrl(endpoint, "/brouter", {
                ...query,
                lonlats: lonLatTexts(request.waypoints).join("|"),
                profile: PROFILE[request.profile],
                ...hardestPath(request),
                alternativeidx: "0",
                format: "geojson",
                // The mode that makes the answer carry its turns.
                timode: "2",
            });
            return askRoute({
                url,
                timeoutMs,
                classify: classifyRefusal,
                read: (body) => normalizeBrouter(body, request.waypoints) ?? "malformed",
            });
        },
    };
}
