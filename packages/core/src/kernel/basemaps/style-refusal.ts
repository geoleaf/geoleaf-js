/*!
 * GeoLeaf Core – Baselayers / A style document that is refused
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 *
 * The engine downloads a basemap's style once. Refused — a server that answers 503, a service
 * worker that gave up on a slow one, a network that dropped —, it fires `error` and asks no
 * more: the switch was left to its deadline, and at boot the map stayed without a basemap for a
 * single refusal. This module asks again, a bounded number of times.
 * https://geoleaf.dev
 */

import type { NativeMap, NativeMapErrorEvent } from "./basemaps-types.js";

/** Wait before each new try, in milliseconds: their count bounds the tries. */
const RETRY_DELAYS_MS = [1_000, 3_000] as const;

/** What a refusal leads to. */
interface RefusalActs {
    /** Asks for the style again. */
    readonly retry: () => void;
    /** Called once, when the last try was refused or when none is worth it. */
    readonly giveUp: () => void;
}

/** An address without its query: a request transform may add a key to it. */
function _bare(url: string): string {
    const cut = url.search(/[?#]/);
    const path = cut < 0 ? url : url.slice(0, cut);
    try {
        return new URL(path, globalThis.location?.href).href;
    } catch {
        return path;
    }
}

/** Whether asking again may get another answer: not for a document the server says is not there. */
function _isWorthRetrying(status: number | undefined): boolean {
    if (status === undefined || status < 400 || status >= 500) return true;
    return status === 408 || status === 429;
}

/**
 * Listens for the refusal of a style document, asks for it again, then gives up.
 *
 * @param map - The native map the style is asked on.
 * @param url - The address of the style document.
 * @param acts - What to do of a refusal: see {@link RefusalActs}.
 * @returns A function that stops listening and drops a try not yet made. Call it when the style
 *   lands, and when the switch is superseded or abandoned.
 */
export function onStyleRefused(map: NativeMap, url: string, acts: RefusalActs): () => void {
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const target = _bare(url);
    const onError = (event: NativeMapErrorEvent): void => {
        const refused = event.error?.url;
        // Every other engine error names a source, or another address (a sprite, a glyph range).
        if (event.sourceId || !refused || _bare(refused) !== target) return;
        const delay = RETRY_DELAYS_MS[tries];
        if (delay === undefined || !_isWorthRetrying(event.error?.status)) {
            stop();
            acts.giveUp();
            return;
        }
        tries += 1;
        clearTimeout(timer);
        timer = setTimeout(acts.retry, delay);
    };
    const stop = (): void => {
        clearTimeout(timer);
        map.off("error", onError);
    };
    map.on("error", onError);
    return stop;
}
