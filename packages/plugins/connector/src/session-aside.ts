/*!
 * GeoLeaf Connector — "pair" session: a tab that takes no session it did not open
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * `auth.sharedSession: "notify"` — whether this tab takes the session another one opened.
 *
 * A host may run a third-party script while signed out (an anti-robot challenge), and want that
 * script never to share a page with a token. By default the tabs share everything: a signed-out
 * one receives the pair of the tab that signs in, and the first request it makes would read the
 * refresh token from the database and renew with it. Under `"notify"` a signed-out tab is kept
 * ASIDE of both, and the host is told — once per session opened elsewhere. It joins by reloading,
 * or by signing in itself.
 *
 * ⚠️ **It is hygiene, not a boundary.** Every tab of an origin reads the same database and may
 * listen to the same channel: a hostile script of that origin takes the token from there. What
 * this keeps is the plugin from handing one to a page that did not ask for it.
 *
 * The state lives here, apart from what reads it — the store, the pair sessions, the startup —
 * and knows nothing of them. An API absent from it adopts what the other tabs share.
 */

/**
 * - `starting` — the startup read is running: what it finds STORED is this tab's, as on any
 *   reload; what the other tabs share meanwhile is not.
 * - `joined` — it holds a session, or one that could not be reached: a tab like the others.
 * - `aside` — it holds none, and takes none.
 */
type Standing = "starting" | "joined" | "aside";

const _standing = new Map<string, Standing>();

/** A session was opened elsewhere while this tab was starting: told once it is known to be aside. */
const _pending = new Set<string>();

/** Told of, for the session open elsewhere right now. */
const _told = new Set<string>();

function _tell(baseUrl: string): void {
    if (_told.has(baseUrl) || typeof document === "undefined") return;
    _told.add(baseUrl);
    document.dispatchEvent(
        new CustomEvent("geoleaf:connector:session-available", { detail: { baseUrl } })
    );
}

/**
 * Opens the startup of an API's session, before the channel is listened to.
 *
 * ⚠️ A tab already aside stays so: a second `configure()` — an application taken down and mounted
 * again — is the same page, with the same scripts in it.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param notify - `auth.sharedSession` is `"notify"`; otherwise the tab adopts.
 */
export function startStanding(baseUrl: string, notify: boolean): void {
    _pending.delete(baseUrl);
    if (!notify) _standing.delete(baseUrl);
    else if (!isAside(baseUrl)) _standing.set(baseUrl, "starting");
}

/**
 * Concludes the startup — unless a sign-in or the end of the session already has.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param holds - The startup read found a session, or one that cannot be reached right now.
 */
export function concludeStanding(baseUrl: string, holds: boolean): void {
    const pending = _pending.delete(baseUrl);
    if (_standing.get(baseUrl) !== "starting") return;
    _standing.set(baseUrl, holds ? "joined" : "aside");
    if (pending && !holds) _tell(baseUrl);
}

/** Whether this tab is kept aside of the session of `baseUrl`. */
export function isAside(baseUrl: string): boolean {
    return _standing.get(baseUrl) === "aside";
}

/**
 * Whether a pair another tab shares is this one's too. When it is not, the host is told — now, or
 * once the startup concludes.
 */
export function admits(baseUrl: string): boolean {
    const standing = _standing.get(baseUrl);
    if (standing === undefined || standing === "joined") return true;
    if (standing === "aside") _tell(baseUrl);
    else _pending.add(baseUrl);
    return false;
}

/** This tab holds the session — it signed in, or renewed the one it found at startup. */
export function joinSession(baseUrl: string): void {
    if (_standing.has(baseUrl)) _standing.set(baseUrl, "joined");
}

/** The session is over, for this tab at least: the next one opened elsewhere is another. */
export function leaveSession(baseUrl: string): void {
    if (!_standing.has(baseUrl)) return;
    _standing.set(baseUrl, "aside");
    _told.delete(baseUrl);
}
