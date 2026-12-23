/*!
 * GeoLeaf Connector — who holds the session, as an opaque identifier
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The SUBJECT of a session: an opaque identifier of who signed in, for whoever must tell one
 * user's work from the next one's on a shared device.
 *
 * The server hands this plugin a token and nothing about its owner, and a token is not something
 * to read: nothing says it is a JWT, and a renewal replaces it. What this plugin does see is the
 * identifier typed at sign-in. It keeps a DIGEST of it — never the identifier — stored with the
 * session, kept across its renewals and erased with it.
 *
 * ⚠️ **It tells two users apart, it identifies neither.** It is compared, never displayed, and
 * means nothing to a server. It is not a secret either: the digest of a guessable identifier can
 * be recomputed by whoever knows the API's address, so nothing may be granted on the strength of
 * it.
 *
 * ⚠️ **Only a sign-in THIS plugin ran has one** — the login window, `signIn()`. A session stored
 * before the subject existed has none, and under `getToken` the host alone knows who it is.
 */

/**
 * The subject of whoever signs in as `login` against `baseUrl`.
 *
 * The identifier is normalised first (Unicode NFKC, surrounding spaces dropped, lower case): the
 * same person typing `Alice@Example.org` one day and `alice@example.org` the next holds ONE
 * session, and captures queued under the first spelling must not be held back under the second.
 * The API's address is part of the digest, so that one person is two subjects on two APIs.
 *
 * @param login - The identifier, as typed.
 * @param baseUrl - The API the session authenticates against.
 * @returns The digest — SHA-256, 64 hexadecimal characters — or `undefined` when there is no
 *   identifier to digest or the page has no `crypto.subtle` (an insecure context).
 */
export async function subjectOf(login: string, baseUrl: string): Promise<string | undefined> {
    const who = login.normalize("NFKC").trim().toLowerCase();
    const subtle = globalThis.crypto?.subtle;
    if (who === "" || typeof subtle?.digest !== "function") return undefined;
    try {
        const bytes = new TextEncoder().encode(`${baseUrl}\n${who}`);
        const digest = new Uint8Array(await subtle.digest("SHA-256", bytes));
        return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
    } catch {
        // No digest, no subject: the session opens all the same.
        return undefined;
    }
}
