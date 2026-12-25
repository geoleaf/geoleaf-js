/*!
 * GeoLeaf FlatGeobuf Plugin — a server that says nothing
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Gives up on a server that took the request and sends nothing. A browser waits for minutes: the
 * layer was neither drawn nor said missing. What is bounded is the SILENCE, never the length of a
 * download: a large file on a slow line goes on as long as its bytes come.
 */

/** How long a server may send nothing, in milliseconds. */
const SILENCE_MS = 15_000;

/** A request being listened to. */
export interface SilenceWatch {
    /** Handed to `fetch`: aborts with the caller's signal, or after {@link SILENCE_MS} of silence. */
    readonly signal: AbortSignal;
    /** Bytes, or an answer, came: the wait starts again. */
    heard(): void;
    /** The request is over. */
    end(): void;
}

/**
 * Starts listening to a request.
 *
 * @param url - Address of the file, named in the failure.
 * @param signal - The caller's own signal.
 * @returns The watch; `end()` is owed whatever the outcome.
 * @example
 * const watch = watchSilence(url, options.signal);
 * try {
 *     const response = await fetch(url, { signal: watch.signal });
 *     watch.heard();
 * } finally {
 *     watch.end();
 * }
 */
export function watchSilence(url: string, signal?: AbortSignal): SilenceWatch {
    const controller = new AbortController();
    const follow = (): void => controller.abort(signal?.reason);
    if (signal?.aborted) follow();
    signal?.addEventListener("abort", follow, { once: true });
    const giveUp = (): void =>
        controller.abort(
            new Error(
                `[GeoLeaf.FlatGeobuf] Nothing received from "${url}" for ${SILENCE_MS / 1000} s.`
            )
        );
    let timer = setTimeout(giveUp, SILENCE_MS);
    return {
        signal: controller.signal,
        heard() {
            clearTimeout(timer);
            timer = setTimeout(giveUp, SILENCE_MS);
        },
        end() {
            clearTimeout(timer);
            signal?.removeEventListener("abort", follow);
        },
    };
}
