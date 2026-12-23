/*!
 * GeoLeaf Connector — "token" session: its renewal
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The renewal of a session under the default (`"token"`) contract: the stored token is traded at
 * `auth.endpoint` for a new one, stored only if the session is still the one presented.
 *
 * The `"pair"` contract has its own (`pair-session.ts`); `connector-api.ts` picks between the two.
 */

import type { ConnectorConfig } from "./config.js";
import { TokenStore } from "./token-store.js";
import type { RefreshFn, RefreshOutcome } from "./token-store.js";
import { AuthClient } from "./auth-client.js";
import { refusalDetail } from "./session-end.js";

/**
 * The renewal of `config`'s `"token"` session, as the store calls it.
 *
 * @param config - A configuration with `auth.endpoint`, read again at each renewal.
 * @returns The renewal: `absent` when nothing is stored, `superseded` when the session changed
 *   while it flew; on `renewed`, `geoleaf:connector:token-refreshed` has been emitted.
 */
export function tokenRenewal(config: ConnectorConfig): RefreshFn {
    return async (baseUrl: string): Promise<RefreshOutcome> => {
        // 🛑 THE RAW RECORD, NOT `getTokenSync`. The whole point of a refresh is to
        // trade an EXPIRED token for a fresh one — and `getTokenSync` evicts an expired
        // entry and returns `null`, so the delegate gave up before reaching the network
        // in exactly the case it exists for. `load()` returns the record as stored,
        // expiry included: the server is the one that arbitrates, and that is what a
        // refresh endpoint is FOR.
        const stored = await TokenStore.load(baseUrl);
        const presented = stored?.token;
        if (!presented || !config.auth?.endpoint) return { verdict: "absent" };
        const { endpoint, readRefusal } = config.auth;
        const result = await AuthClient.refresh(endpoint, presented, readRefusal);
        if (result.verdict === "refused") {
            const detail = refusalDetail(result.status, result.code);
            return { verdict: "refused", presented, cause: "refused", ...detail };
        }
        if (result.verdict === "unavailable") return { verdict: "unavailable" };

        // ⚠️ Stored only if the session is still the one this renewal presented: a sign-out
        // (or a sign-in) completed during the flight wins, and nothing is announced.
        const expiresAt = Date.now() + result.expiresIn * 1000;
        if (!(await TokenStore.saveIfCurrent(baseUrl, presented, result.token, expiresAt))) {
            return { verdict: "superseded" };
        }
        if (typeof document !== "undefined") {
            document.dispatchEvent(
                new CustomEvent("geoleaf:connector:token-refreshed", { detail: { baseUrl } })
            );
        }
        return { verdict: "renewed", token: result.token };
    };
}
