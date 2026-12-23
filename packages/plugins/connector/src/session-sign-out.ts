/*!
 * GeoLeaf Connector — signing out: here, and when another tab did
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The end of a session the user asked for — what `GeoLeaf.Connector.logout()` runs once it knows
 * this plugin holds the session, and what a tab does when another one signed out.
 *
 * Erasure first, under both contracts: nothing here waits for a server before the device is
 * signed out. The public contract is written on `logout()` (`connector-api.ts`).
 */

import type { ConnectorConfig } from "./config.js";
import { isPairContract } from "./config.js";
import { TokenStore } from "./token-store.js";
import { PairSessions } from "./pair-session.js";
import { disarmRenewalRetry } from "./renewal-retry.js";
import { postSignedOut } from "./sign-out-channel.js";

function _emitSignedOut(baseUrl: string): void {
    if (typeof document === "undefined") return;
    document.dispatchEvent(
        new CustomEvent("geoleaf:connector:signed-out", { detail: { baseUrl } })
    );
}

/**
 * Ends the session `config` holds: erased on this device, the other tabs told, and under `"pair"`
 * revoked when `auth.revokeEndpoint` is set. Never throws.
 *
 * @param config - The configuration in force — one whose session this plugin holds, not `getToken`.
 * @returns Resolves once the token is gone — under `"pair"`, once the revocation concluded too;
 *   `geoleaf:connector:signed-out` is emitted as soon as the erasure is done.
 */
export async function signOut(config: ConnectorConfig): Promise<void> {
    const { baseUrl } = config;
    // Before the erasure: a relaunch firing in between would renew the session being ended.
    disarmRenewalRetry();
    if (isPairContract(config)) {
        const erased = (): void => _emitSignedOut(baseUrl);
        await _erased(PairSessions.end(baseUrl, config.auth?.revokeEndpoint, erased));
        return;
    }
    if (!(await TokenStore.clear(baseUrl))) {
        console.warn(
            "[GeoLeaf Connector] Sign-out could not erase the token from this device's database: " +
                "a reload would resume the session until the token expires."
        );
    }
    // The other tabs hold the token in memory still: they are told, erased here or not.
    postSignedOut(baseUrl);
    _emitSignedOut(baseUrl);
}

/**
 * Waits for a `"pair"` sign-out — erasure, then revocation — and swallows what the
 * revocation concluded: the sign-out never throws, and the erasure has happened by then.
 */
async function _erased(revocation: Promise<boolean>): Promise<void> {
    try {
        await revocation;
    } catch {
        // `PairSessions.end` erases before it revokes, and neither throws: a database that
        // refuses the erasure is said in the console there, not thrown.
    }
}

/**
 * Another tab signed out of the `"token"` session of `baseUrl`: this tab forgets the token it
 * still held in memory, stops relaunching its renewal, and tells its host.
 *
 * ⚠️ Memory only: the database is the other tab's to erase, and it has.
 *
 * @param baseUrl - The API the session authenticated against.
 */
export function signedOutElsewhere(baseUrl: string): void {
    disarmRenewalRetry();
    TokenStore.forgetMemory(baseUrl);
    _emitSignedOut(baseUrl);
}
