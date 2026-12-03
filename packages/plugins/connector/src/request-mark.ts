/*!
 * GeoLeaf Connector — what a request says of its own credential
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The member of a request's `init` by which it says it takes no credential from this plugin.
 *
 * Two emitters, one reader. The core's write drain relays what a layer declared as `write.auth`;
 * the exchanges with the authentication server — sign-in, renewal, revocation, probe — say it of
 * themselves. `fetch-interceptor.ts` reads it.
 *
 * 🛑 **THE EXCHANGES SAY IT BECAUSE A URL IS NOT ENOUGH.** They go out through the GLOBAL `fetch`,
 * hence through this plugin's patch, and the patch only knows the routes of the page's own
 * configuration. An instance of `createConnector()` renews at routes of its own: intercepted, its
 * renewal awaited itself, or went out bearing the page's token. Who sends an exchange knows it is
 * one; nothing else has to guess.
 */

/**
 * Member of a request's `init` under which the core's write drain relays what the layer declared
 * as `write.auth`.
 *
 * ⚠️ **Written twice, and held equal by a guard.** The core sets it
 * (`capabilities/offline/write/write-auth-mark.ts`) and this plugin never imports the core: the core
 * guard `write-auth-mark.guard.test.ts` fails the day the two names differ.
 */
const WRITE_AUTH_MARK = "geoleafWriteAuth";

/** The mark of a request that takes no credential. `fetch` ignores it; it reaches no server. */
const ANONYMOUS: RequestInit = Object.freeze({ [WRITE_AUTH_MARK]: "none" }) as RequestInit;

/**
 * `init`, marked as a request this plugin must not touch: no token attached, none resolved, and a
 * `401` on it left to the caller.
 *
 * @param init - The request's own init, left as it is.
 * @returns A copy carrying the mark.
 */
export function anonymousInit(init: RequestInit): RequestInit {
    return { ...init, ...ANONYMOUS };
}

/**
 * Whether the request says of itself that it takes no credential — a write to a layer declared
 * `write.auth: "none"`, or an exchange with the authentication server.
 *
 * Only `"none"` opts out; any other value, the declared `"bearer"` included, leaves the request
 * to the ordinary rule of `baseUrl`.
 *
 * @param init - The init the request was sent with.
 * @returns `true` when the request is not this plugin's to touch.
 */
export function declaredAnonymous(init: RequestInit): boolean {
    return (init as Record<string, unknown>)[WRITE_AUTH_MARK] === "none";
}
