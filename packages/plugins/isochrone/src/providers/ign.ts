/*!
 * @geoleaf-plugins/isochrone — IGN Géoplateforme adapter
 *
 * Builds a request for IGN's public isochrone service, calls it, and reads the zone it answers.
 * Fetched at the first computation, never at boot. Written against captured answers
 * (`fixtures/`), never against the documentation.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import type {
    IIsochroneProvider,
    IsochroneContour,
    IsochroneOutcome,
    IsochroneRequest,
    ProviderOptions,
    TravelMode,
} from "../model.js";
import { buildRequestUrl } from "../request-url.js";
import { readGeometry } from "../zone-geometry.js";
import { fetchIsochroneJson, IGN_ATTRIBUTION, IGN_LIMITS, reported } from "./http.js";

/** GeoLeaf travel mode → IGN profile. The service knows cars and pedestrians only. */
const PROFILE: Readonly<Partial<Record<TravelMode, string>>> = { car: "car", foot: "pedestrian" };

/** What the service writes, zone or refusal: nothing in it is trusted before being checked. */
interface IgnBody {
    readonly error?: { readonly message?: unknown } | null;
    readonly costValue?: unknown;
    readonly timeUnit?: unknown;
    readonly geometry?: unknown;
    readonly resourceVersion?: unknown;
}

/** Names the fields read from a body, whatever it is. */
const fieldsOf = (body: unknown): IgnBody => body ?? {};

/**
 * Tells whether a refusal is about the place.
 *
 * ⚠️ The sentence is what tells it apart: the service answers every wrong parameter with the same
 * 400, and no code. It is read here and goes no further.
 *
 * @param refusal The parsed body of the refusal.
 * @returns `true` when the point is outside the box the service accepts.
 */
function isOutsideItsBox(refusal: unknown): boolean {
    const message = fieldsOf(refusal).error?.message;
    return typeof message === "string" && /'point'.*\bbbox\b/i.test(message);
}

/**
 * Reads the zone of an answer.
 *
 * @param body The parsed response body.
 * @param asked The duration asked, in minutes.
 * @returns The zone, or `null` when it cannot be read or answers another duration.
 */
function readZone(body: unknown, asked: number): IsochroneContour | null {
    const answer = fieldsOf(body);
    if (answer.costValue !== asked || answer.timeUnit !== "minute") return null;
    const geometry = readGeometry(answer.geometry);
    if (geometry === null) return null;
    // The licence of the data asks for the date it was last updated. A date, or nothing: no other
    // text of an engine is displayed.
    const updated = answer.resourceVersion;
    const isDated = typeof updated === "string" && /^\d{4}-\d{2}-\d{2}$/.test(updated);
    return {
        minutes: asked,
        geometry,
        ...(isDated ? { attribution: `${IGN_ATTRIBUTION}, ${updated}` } : {}),
    };
}

/**
 * Builds the IGN adapter for one address.
 *
 * @param endpoint Base URL of the navigation service, without `/isochrone`.
 * @param options Query parameters to add to every request, and the time the engine is given.
 * @returns The provider.
 */
export function createIgnProvider(endpoint: string, options: ProviderOptions): IIsochroneProvider {
    /** Asks for one zone: the service takes one duration per request. */
    const askZone = async (
        profile: string,
        minutes: number,
        { origin, signal }: IsochroneRequest
    ): Promise<IsochroneOutcome> => {
        const url = buildRequestUrl(endpoint, "/isochrone", {
            ...options.query,
            // Fixed: the service offers the same roads through a second engine, never captured.
            resource: "bdtopo-valhalla",
            profile,
            point: origin.join(","),
            costType: "time",
            costValue: String(minutes),
            timeUnit: "minute",
            direction: "departure",
            geometryFormat: "geojson",
            crs: "EPSG:4326",
        });
        if (url === null) return { ok: false, reason: "network" };
        const res = await fetchIsochroneJson(url, signal, options.timeoutMs);
        if (!res.ok) {
            if (isOutsideItsBox(res.refusal)) return { ok: false, reason: "not-covered" };
            const { reason, status } = res;
            return reported(url, { ok: false, reason, ...(status !== undefined && { status }) });
        }
        const zone = readZone(res.body, minutes);
        return zone
            ? { ok: true, contours: [zone] }
            : reported(url, { ok: false, reason: "malformed" });
    };

    return {
        id: "ign",
        attribution: IGN_ATTRIBUTION,
        limits: IGN_LIMITS,
        async isochrone(request) {
            const profile = PROFILE[request.mode];
            // Nothing is sent: a car's zone given for a bike would be one nobody asked for.
            if (profile === undefined) return { ok: false, reason: "unsupported-mode" };
            // One after the other: the service counts the requests of an address per second.
            const contours: IsochroneContour[] = [];
            for (const minutes of request.minutes) {
                const outcome = await askZone(profile, minutes, request);
                if (!outcome.ok) return outcome;
                contours.push(...outcome.contours);
            }
            return { ok: true, contours };
        },
    };
}
