/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * A read that carries the headers a layer declares — and does not follow a redirection.
 *
 * A profile may declare request headers for a source (`data.headers`, `data.ogcApi.headers`): a
 * key, possibly. The browser follows a redirection on its own, and replays custom headers at the
 * address it is sent to, another origin included: the source — or whoever answers in its place
 * — decides which host receives the key. The page cannot inspect the target before the browser
 * has asked it, so the only refusal that keeps the headers home is not to follow at all.
 *
 * A read that declares no header is left as it was: it follows redirections, having nothing of
 * the profile's to carry.
 */

/** A source answered a read carrying declared headers with a redirection. */
export class RedirectRefusedError extends Error {
    /**
     * @param url - The address asked, which answered with a redirection.
     */
    constructor(url: string) {
        super(
            `Redirection refused for "${url}": the layer declares request headers, and they ` +
                `are not sent to an address the profile does not name. Declare the final address.`
        );
        this.name = "RedirectRefusedError";
    }
}

/**
 * Fetches `url` with the headers a layer declares, refusing any redirection when there are some.
 *
 * @param url - The address to read, already validated by the caller.
 * @param headers - The headers the layer declares; none, or an empty object, changes nothing
 *   to a plain `fetch`.
 * @param init - The caller's other options (`signal`, `cache`).
 * @returns The response, never a redirected one when headers were declared.
 * @throws RedirectRefusedError when headers are declared and the source answers with a
 *   redirection — same origin or not: the page cannot tell before the headers have left.
 * @example
 * const response = await fetchWithDeclaredHeaders(url, layer.data.headers, { signal });
 */
export async function fetchWithDeclaredHeaders(
    url: string,
    headers: Record<string, string> | undefined,
    init?: Omit<RequestInit, "headers" | "redirect">
): Promise<Response> {
    if (!headers || Object.keys(headers).length === 0) return fetch(url, init);
    const response = await fetch(url, { ...init, headers, redirect: "manual" });
    const redirected =
        response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400);
    if (redirected) throw new RedirectRefusedError(url);
    return response;
}
