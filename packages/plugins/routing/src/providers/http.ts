/*!
 * @geoleaf-plugins/routing — Provider transport
 *
 * The one place a routing engine is actually called over the network, and the one place a
 * failure is turned into a reason the caller can act on.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { RouteFailure, RouteOutcome, RouteResult, Waypoint } from "../model.js";

/**
 * ## Why the failures are NAMED and not collapsed
 *
 * A route that does not come back has several causes, and they call for different
 * things from the person in front of the screen:
 *
 * - **timeout** — the engine is slow or unreachable: retrying may work.
 * - **http** — the engine answered, and refused. A 429 is a quota; a 400 is a bad request. The
 *   user can do nothing about either, but the message must not suggest they can.
 * - **malformed** — the engine answered something this adapter cannot read. That is a bug on one
 *   of the two sides, and it must not look like "no route exists".
 * - **no-route** — an ordinary answer. Two points on different islands have no route, and telling
 *   the user "an error occurred" would be a lie. ⚠️ It does not always arrive as a success: an
 *   engine may answer it with an HTTP error, so an adapter can read such a body by passing
 *   `classify`.
 * - **out-of-reach** — the trip exceeds what the engine takes on: too long, or outside its area.
 *   It looked for no path, so nothing may be drawn in its place. Read by `classify` too.
 * - **unsupported-mode** — the engine has no such travel mode. Answered by the adapter itself,
 *   which sends nothing.
 *
 * 🛑 **Collapsing them into `null` was the sprint-1 contract, and it was wrong** — not because it
 * loses information in the abstract, but because every one of the four ends up rendered as the
 * same sentence, and three of those sentences would be false.
 */

/** What a transport call answers. */
type FetchOutcome =
    | { readonly ok: true; readonly body: unknown }
    | { readonly ok: false; readonly reason: RouteFailure; readonly status?: number };

/** Default time a routing engine is given to answer, in milliseconds. */
export const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Calls a routing engine and reads its JSON body.
 *
 * ⚠️ The timeout is enforced with an `AbortController` and NOT with a racing promise: a race
 * leaves the request running, so a slow engine keeps a connection and a quota slot for a response
 * nobody will read. Aborting is what makes a timeout cost the engine nothing.
 *
 * @param url Absolute URL. Callers are expected to have gone through `resolveEndpoint`, which is
 *            what refuses anything that is not HTTPS.
 * @param init Request init, minus the signal.
 * @param timeoutMs How long the engine is given.
 * @param classify Reads the body of an HTTP error, for an engine that names an ordinary answer
 *                 there. Answers `null` to leave it an `http` failure.
 * @returns The parsed body, or a named reason.
 */
async function fetchRouteJson(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    classify: (body: unknown) => RouteFailure | null
): Promise<FetchOutcome> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        // `no-store`, after the caller's init so that it cannot be undone: the address or the
        // body says where the user is and where they go, and the core's service worker keeps
        // the answers it lets through unless the request says so.
        const res = await fetch(url, { ...init, cache: "no-store", signal: controller.signal });
        if (!res.ok) {
            const named = classify(await readErrorBody(res));
            return named
                ? { ok: false, reason: named }
                : { ok: false, reason: "http", status: res.status };
        }
        try {
            return { ok: true, body: await res.json() };
        } catch {
            // A 200 whose body is not JSON. Distinct from `http` on purpose: the engine believed
            // it answered, so the fault is in the shape, not in the request.
            return { ok: false, reason: "malformed" };
        }
    } catch (err) {
        // `AbortError` is the timeout we armed; anything else is the network refusing. They are
        // reported apart because only the first is worth retrying unchanged.
        const aborted = err instanceof Error && err.name === "AbortError";
        return { ok: false, reason: aborted ? "timeout" : "network" };
    } finally {
        clearTimeout(timer);
    }
}

/** What an adapter gives to ask its engine. */
interface EngineQuestion {
    /** The request, or `null` when its address was refused — nothing is sent then. */
    readonly url: string | null;
    /** Request init, minus the signal. A GET when absent. */
    readonly init?: RequestInit;
    /** How long the engine is given, in milliseconds. */
    readonly timeoutMs: number;
    /**
     * Reads the body of an HTTP error, for an engine that names an ordinary answer there.
     * Answers `null` to leave it an `http` failure.
     */
    readonly classify: (body: unknown) => RouteFailure | null;
    /** Reads the body of a success: the route, or why there is none. */
    readonly read: (body: unknown) => RouteResult | RouteFailure;
}

/**
 * Asks an engine for a route: the request, its failures, then the reading of its answer.
 *
 * @param question What the adapter prepared.
 * @returns The route, or a named reason.
 */
export async function askRoute(question: EngineQuestion): Promise<RouteOutcome> {
    const { url, init = { method: "GET" }, timeoutMs, classify, read } = question;
    if (url === null) return { ok: false, reason: "refused" };
    const res = await fetchRouteJson(url, init, timeoutMs, classify);
    if (!res.ok) return res;
    const route = read(res.body);
    return typeof route === "string" ? { ok: false, reason: route } : { ok: true, route };
}

/**
 * The stops as `lon,lat` texts — the model's own order, and the one of most engines.
 *
 * @param stops The stops.
 * @returns One text per stop.
 */
export function lonLatTexts(stops: readonly Waypoint[]): string[] {
    return stops.map((stop) => stop.coordinates.join(","));
}

/**
 * Reads the body of an HTTP error, which nothing obliges to be JSON.
 *
 * @param res The response.
 * @returns The parsed body, its text when it is not JSON — an engine may write its reason as a
 *          plain sentence — or `null` when it cannot be read.
 */
async function readErrorBody(res: Response): Promise<unknown> {
    let text: string;
    try {
        text = await res.text();
    } catch {
        return null;
    }
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

/**
 * The public server that asks the software calling it to say its name in a header: its operators
 * reach its authors that way instead of blocking it.
 */
const IDENTIFIED_SERVER = "https://valhalla1.openstreetmap.de/";

/**
 * The header that names the application, for the one server that asks for it.
 *
 * 🛑 To that host and to no other: the header makes the browser ask permission first, which a
 * server that does not know it refuses — the request itself would then never leave.
 *
 * @param url The address about to be called.
 * @param clientId The name to give.
 * @returns The header, or nothing.
 */
export function clientHeaders(url: string, clientId: string): Record<string, string> {
    // The slash that ends the constant is what keeps out a host whose name merely starts the same.
    return url.startsWith(IDENTIFIED_SERVER) ? { "X-Client-Id": clientId } : {};
}

/**
 * The credit every built-in engine that routes on OpenStreetMap owes.
 *
 * 🛑 **Shared rather than written twice, and that is the point of putting it here.** Two copies of
 * a legal notice drift: one gets a typo fixed, the other keeps it, and the map that shows the
 * stale one is still the map that ships. The ODbL wording is not ours to paraphrase per adapter.
 *
 * ⚠️ It credits **OpenStreetMap**, not the engine. Valhalla, OSRM and BRouter are free software;
 * what requires attribution is the DATA they route on. An integrator pointing `endpoint` at an
 * instance fed with something else must register their own provider with their own credit — which
 * is exactly why `attribution` is a required field of `IRouteProvider` and not a constant.
 */
export const OSM_ATTRIBUTION = "© OpenStreetMap contributors";

/** The credit IGN's data requires. A computed route adds the date of the data, which its answer gives. */
export const IGN_ATTRIBUTION = "© IGN – BD TOPO®";

/**
 * The credit of a BRouter route: the data, whose licence requires it, then the volunteer project,
 * which asks for nothing.
 */
export const BROUTER_ATTRIBUTION = `${OSM_ATTRIBUTION}, BRouter`;
