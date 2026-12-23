/*!
 * GeoLeaf Connector — the write session, told to the pre-departure check
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * What the session is worth, told to the core's pre-departure check (`Storage.preflight()`).
 *
 * The core authenticates nothing, so it cannot know whether captures made off-network will
 * reach the server: when this plugin manages the session (`auth.endpoint`), the token is its
 * own. It TELLS the session through the slot the core opens for it,
 * `GeoLeaf.Sync.registerSessionReader` (core ≥ 3.11.0) — the core never reads this plugin's
 * namespace. On an older core the slot is absent, and nothing is told.
 *
 * 🛑 **`TokenStore.load`, never `resolveSession`.** The latter is the read of a caller about to
 * PRESENT the token: it renews an expired or expiring one. A check made before leaving writes
 * nothing — `load` returns the record as stored, expiry included, and only warms the memory
 * cache.
 *
 * 🛑 **Under `"pair"` the session is the REFRESH token's, read from the database.** The access token
 * lives in memory, for minutes: its expiry told a technician that a session good for a month ended
 * before lunch, and a page reloaded off-network — nothing in memory yet — said there was none.
 *
 * **It also says WHOSE session it is** — `subject`, the digest of the identifier typed at sign-in
 * (`session-subject.ts`). It is what lets the one that queues captures tell a user's from the
 * next one's on a shared device. `null` when this plugin does not know: no session, one stored
 * before the subject existed, or a page without `crypto.subtle`.
 *
 * ⚠️ **In `getToken` mode it says nothing, and registers nothing.** The host holds the token
 * and alone knows its expiry; it registers its own reader to say it, and a `getToken`
 * configuration never replaces it with one that knows less.
 *
 * ⚠️ **The configuration is read at each call, never captured** — the reason `connector-api.ts`
 * gives for its worker hook. A reader left in the slot by a previous `auth.endpoint`
 * configuration answers `null` once the page switched to `getToken`: it never answers for a
 * session that is no longer the page's.
 */

import { TokenStore } from "./token-store.js";
import { isPairContract } from "./config.js";
import { isAside } from "./session-aside.js";
import type { ConnectorConfig } from "./config.js";

/**
 * The session as it is told — to the core's pre-departure check, whose contract (`WriteSession`)
 * this redeclares rather than imports, and to the host, by `GeoLeaf.Connector.getSession()`.
 */
export interface ConnectorSession {
    /** `expired`: one is held and its expiry has passed; whether it renews is the server's call. */
    readonly state: "valid" | "expired" | "absent";
    /** When it ends, epoch ms — `null` when neither the server nor the host said. */
    readonly expiresAt: number | null;
    /**
     * Who holds it: an opaque digest, the same for the same identifier on the same API, compared
     * and never displayed — never the identifier itself. `null` when it is not known.
     */
    readonly subject: string | null;
}

const ABSENT: ConnectorSession = { state: "absent", expiresAt: null, subject: null };

/** The slot, as this plugin expects it — absent on a core older than 3.11.0. */
interface SessionSeamHost {
    GeoLeaf?: {
        Sync?: {
            registerSessionReader?: (reader: () => Promise<ConnectorSession | null>) => void;
        };
    };
}

/** True when this plugin holds the session of `config` — `auth.endpoint` mode. */
function _holdsSession(config: ConnectorConfig | null): config is ConnectorConfig {
    return Boolean(config?.auth?.endpoint) && !config?.getToken;
}

/**
 * The session of a configuration, read as stored: nothing is renewed, nothing is sent.
 *
 * @param config - The configuration in force, or `null`.
 * @returns The session, or `null` when this plugin does not hold it.
 */
export async function readSession(
    config: ConnectorConfig | null
): Promise<ConnectorSession | null> {
    if (!_holdsSession(config)) return null;
    if (isPairContract(config)) return _readPair(config.baseUrl);
    const stored = await TokenStore.load(config.baseUrl);
    if (!stored) return ABSENT;
    return {
        state: stored.expiresAt > Date.now() ? "valid" : "expired",
        expiresAt: stored.expiresAt,
        subject: stored.subject ?? null,
    };
}

/** A `"pair"` session: the refresh token's expiry — `null` when neither server nor host said. */
async function _readPair(baseUrl: string): Promise<ConnectorSession> {
    // Stored by another tab, and not this one's to use: nothing can send a capture from here.
    if (isAside(baseUrl)) return ABSENT;
    const record = await TokenStore.readPairRecord(baseUrl);
    if (!record) {
        // No record — or a database that cannot be read, and then memory is all there is.
        if (TokenStore.getTokenSync(baseUrl) === null) return ABSENT;
        const subject = (await TokenStore.load(baseUrl))?.subject ?? null;
        return { state: "valid", expiresAt: null, subject };
    }
    const expiresAt = record.refreshExpiresAt ?? null;
    const valid = expiresAt === null || expiresAt > Date.now();
    return { state: valid ? "valid" : "expired", expiresAt, subject: record.subject ?? null };
}

/**
 * Registers the reader in the core's slot, for a configuration whose session this plugin holds.
 *
 * @param currentConfig - The configuration in force, read at each call of the reader.
 */
export function registerSessionReader(currentConfig: () => ConnectorConfig | null): void {
    if (!_holdsSession(currentConfig())) return;
    const sync = (globalThis as SessionSeamHost).GeoLeaf?.Sync;
    sync?.registerSessionReader?.(() => readSession(currentConfig()));
}
