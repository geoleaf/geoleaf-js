/*!
 * @geoleaf-plugins/geocoding
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * What is asked of a provider, and what is kept of its answer, whoever wrote it: a time to answer
 * in, no failure passed on, and positions that exist.
 */

import type { IGeocodingProvider } from "./provider.js";
import type { GeocodingResult } from "./types.js";

/** How long a provider has to answer. Past it, its answer is empty. */
const DEADLINE_MS = 8_000;

/** The largest answer read from an address service, in bytes: a few results weigh kilobytes. */
const MAX_ANSWER_BYTES = 5 * 1024 * 1024;

/**
 * Reads the JSON of an address service, counting it as it arrives.
 *
 * @param response - The answer, body not yet consumed.
 * @returns The parsed body. Rejects over 5 MiB, the rest left unread, and when it is not JSON.
 */
export async function readAnswer(response: Response): Promise<unknown> {
    const reader = response.body?.getReader?.();
    // No stream to count: an engine without `Response.body`.
    if (!reader) return response.json();
    const decoder = new TextDecoder();
    let text = "";
    let size = 0;
    for (;;) {
        const { done: isDone, value } = await reader.read();
        if (isDone) break;
        size += value.byteLength;
        if (size > MAX_ANSWER_BYTES) {
            void reader.cancel().catch(() => undefined);
            throw new Error(`the answer is over ${MAX_ANSWER_BYTES} bytes`);
        }
        text += decoder.decode(value, { stream: true });
    }
    const parsed: unknown = JSON.parse(text + decoder.decode());
    return parsed;
}

/** A latitude within 90 degrees, a longitude within a turn: both finite, by what they are. */
function _exists(lat: number, lng: number): boolean {
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 360;
}

/** The same longitude, within 180 degrees. */
function _wrap(lng: number): number {
    if (Math.abs(lng) <= 180) return lng;
    return lng > 0 ? lng - 360 : lng + 360;
}

/**
 * A result whose position exists, its longitude brought within 180 degrees; `null` for another.
 *
 * ⚠️ The map engine THROWS on a latitude over 90 degrees: let through, one wrong answer broke the
 * selection of its result. A frame that does not exist is left out, its result kept.
 */
export function placedResult(result: GeocodingResult): GeocodingResult | null {
    const { lat, lng, bounds, ...rest } = result;
    if (!_exists(lat, lng)) return null;
    const isFramed =
        bounds !== undefined &&
        _exists(bounds.north, bounds.east) &&
        _exists(bounds.south, bounds.west);
    return { ...rest, lat, lng: _wrap(lng), ...(isFramed && { bounds }) };
}

/** One search, as it is put to a provider. */
interface Search {
    /** What the user typed. */
    readonly query: string;
    /** Maximum number of results. */
    readonly limit: number;
    /** Gives the search up. */
    readonly cancelled?: AbortSignal;
}

/**
 * Asks one provider, within 8 seconds.
 *
 * @param provider - The provider. Its request is aborted when its time is over, if it listens to
 *   the signal it is given.
 * @param search - What is asked, how many results are wanted, and the signal that gives it up.
 * @returns The results whose position exists; empty when the provider fails, when its time is over
 *   and when the search is given up. Never rejects.
 */
export async function askProvider(
    provider: IGeocodingProvider,
    { query, limit, cancelled }: Search
): Promise<GeocodingResult[]> {
    if (cancelled?.aborted) return [];
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let giveUp = (): void => undefined;
    const ended = new Promise<GeocodingResult[]>((resolve) => {
        giveUp = () => {
            controller.abort();
            resolve([]);
        };
        cancelled?.addEventListener("abort", giveUp, { once: true });
        // A list times each of its own: timed as a whole, it would lose those that answered.
        if (!provider.isList) timer = setTimeout(giveUp, DEADLINE_MS);
    });
    // `async`, so that a provider that throws is one that rejects.
    const asked = (async () => provider.search(query, limit, controller.signal))();
    try {
        const results = await Promise.race([asked, ended]);
        // Typed by the contract; a provider written in JavaScript may answer anything.
        if (!Array.isArray(results)) return [];
        return results.flatMap((result) => placedResult(result) ?? []);
    } catch {
        return [];
    } finally {
        clearTimeout(timer);
        cancelled?.removeEventListener("abort", giveUp);
    }
}
