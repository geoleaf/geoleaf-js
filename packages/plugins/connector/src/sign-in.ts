/*!
 * GeoLeaf Connector — Sign-in
 * The sign-in both the login window and the public API run, in one step or two.
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * One sign-in, whoever asks for it: the login window (`login-form.ts`) or a host that keeps its
 * own screen (`GeoLeaf.Connector.signIn()` and `confirmSecondFactor()`, `connector-api.ts`).
 *
 * Both end the same way — the session stored under the configured contract — so that a session
 * opened in two steps is the same object as any other, and renews like one.
 */

import type { ConnectorConfig } from "./config.js";
import { isPairContract, pairOptionsOf } from "./config.js";
import { TokenStore } from "./token-store.js";
import { AuthClient, AuthError } from "./auth-client.js";
import { PairAuthClient } from "./auth-pair-client.js";
import type { PairSession } from "./auth-pair-client.js";
import { PairSessions } from "./pair-session.js";

/**
 * What a sign-in concluded: signed in, or a second step the server asks for.
 *
 * `challenge` is opaque: it goes back as is to {@link confirmSignIn}, and is never shown,
 * logged nor dispatched. `expiresIn` is its lifetime in seconds, when the server said it.
 */
export type SignInResult =
    | { readonly status: "signed-in" }
    | { readonly status: "second-factor"; readonly challenge: string; readonly expiresIn?: number };

/** Stores a pair under `config`'s `"pair"` session. */
async function _establish(config: ConnectorConfig, pair: PairSession): Promise<void> {
    await PairSessions.establish(config.baseUrl, pair, pairOptionsOf(config) ?? {});
}

/**
 * Signs in under the configured contract and stores what the server issued — or, under
 * `auth.secondFactor`, returns the challenge of the second step without storing anything. Rejects
 * with the client's `AuthError` when the server refuses, or the exchange does not conclude.
 */
export async function signInWith(
    config: ConnectorConfig,
    login: string,
    password: string
): Promise<SignInResult> {
    const endpoint = config.auth?.endpoint ?? "";
    const readRefusal = config.auth?.readRefusal;
    if (isPairContract(config)) {
        const step = await PairAuthClient.login(
            endpoint,
            login,
            password,
            readRefusal,
            config.auth?.secondFactor
        );
        if (step.kind === "second-factor") {
            return {
                status: "second-factor",
                challenge: step.challenge,
                ...(step.expiresIn !== undefined && { expiresIn: step.expiresIn }),
            };
        }
        await _establish(config, step.session);
        return { status: "signed-in" };
    }
    const result = await AuthClient.login(endpoint, login, password, readRefusal);
    await TokenStore.save(config.baseUrl, result.token, Date.now() + result.expiresIn * 1000);
    return { status: "signed-in" };
}

/**
 * Sends the challenge and the code of a second step, and stores the pair the server issued.
 *
 * @throws AuthError when the server refuses — its `code` says whether the code was wrong or the
 *   challenge expired — or the exchange does not conclude; `"Second factor not configured"`
 *   when `auth.secondFactor` is absent.
 */
export async function confirmSignIn(
    config: ConnectorConfig,
    challenge: string,
    code: string
): Promise<void> {
    const secondFactor = config.auth?.secondFactor;
    if (!secondFactor || !isPairContract(config)) {
        throw new AuthError("Second factor not configured");
    }
    const pair = await PairAuthClient.confirm(
        config.auth?.endpoint ?? "",
        challenge,
        code,
        secondFactor,
        config.auth?.readRefusal
    );
    await _establish(config, pair);
}

/** Tells the host a sign-in succeeded — `geoleaf:connector:authenticated`. */
export function announceSignedIn(config: ConnectorConfig): void {
    document.dispatchEvent(
        new CustomEvent("geoleaf:connector:authenticated", {
            detail: { baseUrl: config.baseUrl },
        })
    );
}
