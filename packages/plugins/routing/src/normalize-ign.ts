/*!
 * @geoleaf-plugins/routing — IGN response normaliser
 *
 * Turns a response of IGN's itinerary service into a `RouteResult`. Pure: no network, no globals.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { IGN_ATTRIBUTION } from "./providers/http.js";
import type { RouteLeg, RouteResult, RouteStep, Waypoint } from "./model.js";
import { num, objectEntries, objectOr, textOr, wholeList } from "./engine-answer.js";
import { decodePolyline } from "./polyline.js";

/**
 * ## What this answer looks like
 *
 * Metres, seconds and a polyline at precision 5, as asked, with OSRM's manoeuvre vocabulary. Two
 * things differ from OSRM: a stop is written as a text, `"lon,lat"`, and a manoeuvre has no
 * position of its own — it happens where the line of its step starts.
 *
 * ⚠️ No sentence, as with OSRM: `RouteStep.instruction` stays absent.
 */

/** One raw step. */
interface IgnStep {
    geometry?: string;
    attributes?: { name?: unknown } | null;
    distance?: number;
    duration?: number;
    instruction?: { type?: string; modifier?: string } | null;
}

/** One raw portion — a leg, in IGN's words. */
interface IgnPortion {
    start?: string;
    end?: string;
    distance?: number;
    duration?: number;
    steps?: (IgnStep | null)[] | null;
}

/** Minimal shape this normaliser reads. */
interface IgnResponse {
    resourceVersion?: string;
    geometry?: string;
    distance?: number;
    duration?: number;
    portions?: (IgnPortion | null)[] | null;
}

/**
 * Normalises an IGN response.
 *
 * @param raw The parsed response body.
 * @returns The route, or `null` when the response carries none that can be read whole.
 */
export function normalizeIgn(raw: unknown): RouteResult | null {
    const res = objectOr(raw as IgnResponse | null);
    const geometry = textOr(res.geometry);
    // One unreadable portion, and there is no route — see the OSRM normaliser, same rule.
    const portions = wholeList(res.portions);
    if (!portions || geometry === "") return null;

    // ⚠️ A stop that cannot be read is not replaced: the adapter compares these points with the
    // ones it asked for, and an invented one would be judged.
    const waypoints: Waypoint[] = [];
    for (const at of [portions[0]?.start, ...portions.map((p) => p.end)]) {
        const coordinates = toCoords(at);
        if (!coordinates) return null;
        waypoints.push({ coordinates });
    }

    const legs: RouteLeg[] = portions.map((portion) => ({
        distance: num(portion.distance),
        duration: num(portion.duration),
        steps: objectEntries(portion.steps).map(toStep),
    }));
    const updated = textOr(res.resourceVersion);

    return {
        distance: num(res.distance),
        duration: num(res.duration),
        legs,
        geometry,
        waypoints,
        provider: "ign",
        // The licence asks for the date of the data next to its source.
        attribution: updated ? `${IGN_ATTRIBUTION}, ${updated}` : IGN_ATTRIBUTION,
    };
}

/**
 * One step.
 *
 * @param step The raw step.
 * @returns The normalised step.
 */
function toStep(step: IgnStep): RouteStep {
    const instruction = objectOr(step.instruction);
    const base: RouteStep = {
        distance: num(step.distance),
        duration: num(step.duration),
        name: textOr(objectOr(step.attributes).name),
        maneuver: textOr(instruction.type),
        location: decodePolyline(textOr(step.geometry), 5)[0] ?? [0, 0],
    };
    return typeof instruction.modifier === "string"
        ? { ...base, modifier: instruction.modifier }
        : base;
}

/**
 * Reads a position written `"lon,lat"`.
 *
 * @param text The raw text.
 * @returns The position, or `null` when it is not one.
 */
function toCoords(text: unknown): readonly [number, number] | null {
    const [lon, lat] = textOr(text)
        .split(",")
        // An empty part would read as 0, a place of its own.
        .map((part) => (part.trim() === "" ? NaN : Number(part)));
    if (lon === undefined || lat === undefined) return null;
    return Number.isFinite(lon) && Number.isFinite(lat) ? [lon, lat] : null;
}
