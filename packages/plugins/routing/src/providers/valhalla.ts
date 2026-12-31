/*!
 * @geoleaf-plugins/routing — Valhalla adapter
 *
 * Builds a Valhalla request, calls it, and hands the body to the normaliser. Carries no
 * conversion of its own — every unit, order and precision fix lives in `normalize-valhalla.ts`.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { IRouteProvider, RouteRequest, RouteOutcome } from "../model.js";
import { normalizeValhalla } from "../normalize-valhalla.js";
import { clientName } from "../config.js";
import { askRoute, clientHeaders, DEFAULT_TIMEOUT_MS, OSM_ATTRIBUTION } from "./http.js";
import { buildEngineUrl } from "../engine-url.js";

/**
 * ## Why this adapter is thin, and must stay thin
 *
 * It builds a request and forwards a body. It does NOT convert kilometres, does NOT re-encode the
 * polyline, does NOT map manoeuvre integers — all three live in the normaliser, which is tested
 * against a captured fixture of this very engine. Doing any of it here would put the same
 * conversion in two places, and the second one would drift silently: the fixture only exercises
 * the first.
 */

/** GeoLeaf travel profile → Valhalla costing model. */
const COSTING: Readonly<Record<RouteRequest["profile"], string>> = {
    car: "auto",
    foot: "pedestrian",
    bike: "bicycle",
    hike: "pedestrian",
};

/**
 * The `error_code` values by which Valhalla answers about the trip, and what each one says.
 *
 * 🛑 **Valhalla answers these with an HTTP 400, not with a `status` inside a success.** Measured on
 * a local instance: 171 for a stop too far from any road, 154 beyond the distance limit. Read as
 * a plain HTTP failure, they reached the user as "the service refused the request", the sentence
 * of a refused key, about a question that simply has no answer. 170 (unconnected regions) and 442
 * (no path found) say the same as 171.
 *
 * 🛑 **154 and 155 (outside the service area) are not `no-route`**: the engine refused to look.
 * Taken for an absence of path, a trip beyond the limit was drawn as one straight line.
 */
const ANSWERS: ReadonlyMap<unknown, "no-route" | "out-of-reach"> = new Map([
    [154, "out-of-reach"],
    [155, "out-of-reach"],
    [170, "no-route"],
    [171, "no-route"],
    [442, "no-route"],
]);

/**
 * Names an HTTP error that is really an answer about the map.
 *
 * @param body The body of the error.
 * @returns What the code says of the trip, `null` for any other refusal.
 */
function classifyRefusal(body: unknown): "no-route" | "out-of-reach" | null {
    const code = (body as { error_code?: unknown } | null)?.error_code;
    return ANSWERS.get(code) ?? null;
}

/**
 * What a hiking request adds to a walking one.
 *
 * ⚠️ Nothing in any other mode: `foot` keeps the engine's own default, which avoids mountain
 * paths, so a profile that walks in town is not sent up one.
 *
 * @param request What is asked.
 * @returns The members to add to the body.
 */
function hikingOptions(request: RouteRequest): object {
    if (request.profile !== "hike" || request.maxHikingDifficulty === undefined) return {};
    return {
        costing_options: { pedestrian: { max_hiking_difficulty: request.maxHikingDifficulty } },
    };
}

/**
 * Builds the Valhalla adapter for one endpoint.
 *
 * @param endpoint Base URL, already accepted by `resolveEndpoint` — which is what refuses
 *                 anything that is not HTTPS.
 * @param timeoutMs How long the engine is given to answer.
 * @param query Query parameters every request must carry.
 * @returns The provider.
 */
export function createValhallaProvider(
    endpoint: string,
    timeoutMs: number = DEFAULT_TIMEOUT_MS,
    query: Readonly<Record<string, string>> = {}
): IRouteProvider {
    return {
        id: "valhalla",
        attribution: OSM_ATTRIBUTION,
        async route(request: RouteRequest): Promise<RouteOutcome> {
            const body = {
                locations: request.waypoints.map((w) => ({
                    // ⚠️ Order swap: the model carries `[lon, lat]`, Valhalla takes `{lat, lon}`.
                    lat: w.coordinates[1],
                    lon: w.coordinates[0],
                })),
                costing: COSTING[request.profile] ?? COSTING.car,
                ...hikingOptions(request),
                directions_options: {
                    // Metric, so the normaliser's kilometre conversion is the only one in play.
                    // Asking for miles would work — it handles both — but it would make the
                    // fixture and the live call disagree on the path exercised.
                    units: "kilometers",
                    // The narrative is asked of the SERVER, in the interface language. It is
                    // free, already written, and it spares the plugin a corpus of turn phrases.
                    ...(request.language ? { language: request.language } : {}),
                },
            };

            const url = buildEngineUrl(endpoint, "/route", query);
            return askRoute({
                url,
                init: {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        ...(url === null ? {} : clientHeaders(url, clientName())),
                    },
                    body: JSON.stringify(body),
                },
                timeoutMs,
                classify: classifyRefusal,
                read(answer) {
                    const route = normalizeValhalla(answer);
                    if (route) return route;
                    // 🛑 `no-route` and not `malformed`: a non-zero `status` is an ORDINARY answer
                    // about the map. Reporting it as a malfunction would tell the user to retry
                    // something that will never work. The usual form of that answer is the HTTP
                    // error `classifyRefusal` reads; this covers the same one inside a success.
                    //
                    // ⚠️ Only a NUMERIC non-zero status is that answer. A body without `trip`,
                    // without `status` or without usable legs is a malfunction of the engine —
                    // said « aucun itinéraire », it sent the user to move their points for a
                    // fault that was not theirs.
                    const status = (answer as { trip?: { status?: unknown } } | null)?.trip?.status;
                    return typeof status === "number" && status !== 0 ? "no-route" : "malformed";
                },
            });
        },
    };
}
