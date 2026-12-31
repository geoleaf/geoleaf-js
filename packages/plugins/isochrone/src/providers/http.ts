/*!
 * @geoleaf-plugins/isochrone — Provider transport
 *
 * The one place a routing engine is called over the network, and the one place a failure is
 * turned into a reason the caller can act on.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { Log } from "@geoleaf/host-runtime";
import { getPluginConfig } from "../config.js";
import type { IsochroneFailure, IsochroneOutcome, ProviderLimits } from "../model.js";
import { maskUrl } from "../request-url.js";

/**
 * What a transport call answers.
 *
 * ⚠️ A refusal carries the engine's parsed body as `refusal`, and that is as far as it goes:
 * the adapter reads the one number it knows how to find there and drops the rest. No text an
 * engine wrote ever leaves the `providers/` directory.
 */
type FetchOutcome =
    | { readonly ok: true; readonly body: unknown }
    | {
          readonly ok: false;
          readonly reason: IsochroneFailure;
          readonly status?: number;
          readonly refusal?: unknown;
      };

/**
 * The public server that asks the software calling it to say its name in a header: its operators
 * reach its authors that way instead of blocking it.
 */
const IDENTIFIED_HOST = "valhalla1.openstreetmap.de";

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
function clientHeaders(url: string, clientId: string): Record<string, string> {
    return URL.canParse(url) && new URL(url).hostname === IDENTIFIED_HOST
        ? { "X-Client-Id": clientId }
        : {};
}

/**
 * Writes a failure to the host's log, and hands it back.
 *
 * 🛑 **Only the origin and the path of the URL are written.** A key travels in the query
 * string, so the query never reaches a log — and neither does anything the engine wrote. A
 * cancellation is not logged at all: the user asked for it.
 *
 * @param url The URL that was called.
 * @param outcome The failure being answered.
 * @returns `outcome`, untouched.
 */
export function reported(url: string, outcome: IsochroneOutcome & { ok: false }): IsochroneOutcome {
    if (outcome.reason !== "aborted") {
        const numbers = [outcome.status, outcome.code].filter((n) => n !== undefined).join(" · ");
        Log.warn(
            `[isochrone] ${maskUrl(url)} — ${outcome.reason}${numbers === "" ? "" : ` (${numbers})`}`
        );
    }
    return outcome;
}

/**
 * Calls a routing engine with a GET and reads its JSON body.
 *
 * ## Why this package has its own transport
 *
 * The timeout helper of `@geoleaf/host-runtime` REPLACES the signal it is given with its own,
 * so it cannot carry a cancellation the user asked for. Here a single `AbortController` serves
 * both: the timer aborts it, and so does the caller's signal. What tells the two apart
 * afterwards is who fired — the only difference between "the engine is slow" and "the user
 * changed their mind".
 *
 * ⚠️ Aborting, and not racing a promise: a race leaves the request running, so a slow engine
 * keeps a connection and a quota slot for an answer nobody will read.
 *
 * @param url Absolute URL, composed by `buildRequestUrl`.
 * @param signal The caller's cancellation.
 * @param timeoutMs How long the engine is given.
 * @returns The parsed body, or a named reason.
 */
export async function fetchIsochroneJson(
    url: string,
    signal: AbortSignal,
    timeoutMs: number
): Promise<FetchOutcome> {
    if (signal.aborted) return { ok: false, reason: "aborted" };

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, timeoutMs);
    const onAbort = (): void => controller.abort();
    signal.addEventListener("abort", onAbort, { once: true });

    /**
     * Names an interruption, whichever await it broke.
     *
     * @returns `timeout` or `aborted` when one of the two fired, `null` otherwise.
     */
    const interrupted = (): FetchOutcome | null => {
        if (timedOut) return { ok: false, reason: "timeout" };
        if (signal.aborted) return { ok: false, reason: "aborted" };
        return null;
    };

    try {
        // `no-store`: the address carries the point the user chose, and the core's service
        // worker keeps the answers it lets through unless the request says so.
        const res = await fetch(url, {
            method: "GET",
            // None for most engines, which keeps the request a simple one.
            headers: clientHeaders(url, getPluginConfig().clientId),
            cache: "no-store",
            signal: controller.signal,
        });
        let body: unknown;
        let readable = true;
        try {
            body = await res.json();
        } catch {
            readable = false;
        }
        const cut = interrupted();
        if (cut) return cut;
        if (!res.ok) {
            return readable
                ? { ok: false, reason: "http", status: res.status, refusal: body }
                : { ok: false, reason: "http", status: res.status };
        }
        // A 200 whose body is not JSON. Distinct from `http` on purpose: the engine believed
        // it answered, so the fault is in the shape, not in the request.
        return readable ? { ok: true, body } : { ok: false, reason: "malformed" };
    } catch {
        return interrupted() ?? { ok: false, reason: "network" };
    } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
    }
}

/** The credit IGN's roads owe. Here, and not with its adapter: it is known before that comes. */
export const IGN_ATTRIBUTION = "© IGN – BD TOPO®";

/**
 * What IGN's service is asked at most. It states no limit: measured on Paris by car, two hours
 * answer in 6.5 s and ten hours do not answer in 30.
 */
export const IGN_LIMITS: ProviderLimits = { maxMinutes: 120 };
