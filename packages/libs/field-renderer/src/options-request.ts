/*!
 * @geoleaf/field-renderer — the list of a dropdown, asked of its host
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The option list of a dropdown, fetched from the address a profile gives — under a deadline and
 * a size, so that a silent host does not hold the form.
 */

/** How long a host may take to give its whole list. */
const TIMEOUT_MS = 30_000;
/** The largest list read, in bytes. */
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Fetches the JSON of an option list, under a deadline and a size.
 *
 * @param url - The address the profile gives.
 * @returns The parsed body. Rejects when the host refuses, takes more than 30 seconds, sends more
 *   than 5 MiB, or answers something that is not JSON.
 */
export async function requestOptions(url: string): Promise<unknown> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("The options request timed out")), TIMEOUT_MS);
    });
    try {
        return await Promise.race([_ask(url, controller.signal), late]);
    } finally {
        clearTimeout(timer);
        // Done with it, whatever the outcome: what is still arriving is not wanted.
        controller.abort();
    }
}

async function _ask(url: string, signal: AbortSignal): Promise<unknown> {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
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
        if (size > MAX_BYTES) {
            void reader.cancel().catch(() => undefined);
            throw new Error(`The options answer is over ${MAX_BYTES} bytes`);
        }
        text += decoder.decode(value, { stream: true });
    }
    const parsed: unknown = JSON.parse(text + decoder.decode());
    return parsed;
}
