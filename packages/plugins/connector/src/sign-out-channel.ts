/*!
 * GeoLeaf Connector — "token" session: a sign-out told to the other tabs
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The one thing the tabs of an origin tell each other under the `"token"` contract: that the
 * session was signed out of.
 *
 * 🛑 **ONE DATABASE, AND EACH TAB ITS OWN MEMORY.** A sign-out erases the database and the memory
 * of the tab that makes it. Another tab still holds the token in memory: it went on presenting it,
 * and nothing told its host the session was over. The `"pair"` contract shares its sign-outs on
 * its own channel (`pair-session.ts`), with the pairs it renews; this contract shares nothing
 * else, so the channel carries one message and never a token.
 *
 * ⚠️ **It is a courtesy between tabs, not what keeps the session ended.** A tab that is frozen, or
 * a browser without `BroadcastChannel`, hears nothing: there, the store refuses to write a renewed
 * token the database no longer backs (`TokenStore.saveIfCurrent`), which is what holds.
 *
 * A channel of its own name: the `"pair"` one reads `signed-out` as the end of a pair session,
 * and a page never runs both contracts for one API.
 */

/** The channel the tabs of one origin share `"token"` sign-outs on. */
const CHANNEL_NAME = "geoleaf-connector-token";

/** What the channel carries. Same origin only; never persisted, never a token. */
interface SignOutMessage {
    readonly type: "signed-out";
    readonly baseUrl: string;
}

/** The channel this copy armed — what it posts on and listens to. */
let _armed: BroadcastChannel | undefined;

/**
 * Listens for the sign-outs the other tabs make of the session of `baseUrl`. Idempotent: a second
 * call replaces the channel. Without `BroadcastChannel`, nothing is heard.
 *
 * @param baseUrl - The API the session authenticates against.
 * @param onSignedOut - Called when another tab signed out of that session.
 */
export function armSignOutChannel(baseUrl: string, onSignedOut: () => void): void {
    disarmSignOutChannel();
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent) => {
        const message = event.data as Partial<SignOutMessage> | null;
        if (message?.type === "signed-out" && message.baseUrl === baseUrl) onSignedOut();
    };
    _armed = channel;
}

/** Closes what {@link armSignOutChannel} opened. */
export function disarmSignOutChannel(): void {
    _armed?.close();
    _armed = undefined;
}

/**
 * Tells the other tabs that the sessions of `baseUrls` are gone — whether this tab serves those
 * APIs or not: the device is being forgotten, and another tab may hold one of them in memory.
 *
 * @param baseUrls - The APIs whose stored session was erased.
 */
export function postSignedOutOf(baseUrls: readonly string[]): void {
    if (typeof BroadcastChannel === "undefined" || baseUrls.length === 0) return;
    const channel = new BroadcastChannel(CHANNEL_NAME);
    for (const baseUrl of baseUrls) {
        channel.postMessage({ type: "signed-out", baseUrl } satisfies SignOutMessage);
    }
    channel.close();
}

/**
 * Tells the other tabs the session of `baseUrl` was signed out of. Does nothing when no channel
 * is armed; the tab that posts does not hear itself.
 *
 * @param baseUrl - The API the session authenticated against.
 */
export function postSignedOut(baseUrl: string): void {
    try {
        _armed?.postMessage({ type: "signed-out", baseUrl } satisfies SignOutMessage);
    } catch {
        // A closed channel tells nobody: the other tabs learn it from the database.
    }
}
