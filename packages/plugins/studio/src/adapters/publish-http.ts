/*!
 * @geoleaf-plugins/studio — publishing over HTTP, to the application's own origin
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The transport of a publication: one request per file, under the folder the application reads
 * the profile from. Same origin only, through the page's `fetch` — so whatever authenticates the
 * page to its server (a session, a cookie, HTTP authentication, the connector's token when its
 * base covers the profiles) authenticates the writes too. The studio holds no credential.
 */

import { fetchWithTimeout, readProfilesBasePath } from "@geoleaf/host-runtime";
import type { PublishTransport } from "../services/publish.js";

/** Longest wait for one request, in milliseconds — a data file can be tens of megabytes. */
const REQUEST_TIMEOUT_MS = 120_000;

/**
 * The folder a profile is published to, on the page's own origin.
 *
 * @param profileId - A checked identifier.
 * @param base - The page's base address (`document.baseURI`).
 * @returns The folder's address, ending with `/`; `null` when the profiles are served from another
 *   origin, where publishing is not offered.
 */
export function publicationFolder(profileId: string, base: string): URL | null {
    // The one rule is the origin: a base on another server — absolute, protocol-relative, or the
    // same host under another scheme — is not this page's to write to.
    const folder = new URL(`${readProfilesBasePath()}/${profileId}/`, base);
    return folder.origin === new URL(base).origin ? folder : null;
}

/**
 * The transport writing under a folder of the page's origin. A server that redirects a request has
 * not answered it: the request fails.
 *
 * @param folder - The profile's folder ({@link publicationFolder}).
 * @returns The transport.
 */
export function httpTransport(folder: URL): PublishTransport {
    const at = (path: string): string => new URL(path, folder).href;
    const send = (path: string, init: RequestInit): Promise<Response> =>
        fetchWithTimeout(
            (input, options) => fetch(input, { ...options }),
            at(path),
            // A redirection is no answer about the file: most often a sign-in page, whose `200`
            // would pass for a file written.
            { ...init, credentials: "same-origin", redirect: "error" },
            REQUEST_TIMEOUT_MS
        );
    return {
        async read(path) {
            const response = await send(path, { cache: "reload" });
            if (response.status === 404) return null;
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return new Uint8Array(await response.arrayBuffer());
        },
        async exists(path) {
            const response = await send(path, { method: "HEAD", cache: "reload" });
            return response.ok;
        },
        async write(path, bytes, contentType) {
            const body = new Blob([new Uint8Array(bytes)], { type: contentType });
            const response = await send(path, {
                method: "PUT",
                body,
                headers: { "Content-Type": contentType },
            });
            return response.ok;
        },
        async remove(path) {
            const response = await send(path, { method: "DELETE" });
            return response.ok || response.status === 404;
        },
    };
}
