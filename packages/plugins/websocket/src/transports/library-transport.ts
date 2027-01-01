/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * library-transport.ts — what the transports built on a library share: one error at a time, and
 * no secret in it.
 */

import type { TransportConfig, WsError } from "./i-ws-transport.js";

/** The reason of a connection the library itself found dead. */
export const HEARTBEAT_LOST = "heartbeat-timeout";

/**
 * How long a server may stay silent before the attempt has failed: the libraries wait twice or three
 * times as long, and the layer would not say it is out meanwhile.
 */
export const CONNECT_TIMEOUT_MS = 10_000;

/** The secrets of a configuration, longest first: one may hold the other. */
function secretsOf({ auth }: TransportConfig): string[] {
    if (!auth) return [];
    const all = auth.type === "jwt" ? [auth.token] : [auth.password, auth.username];
    return all.filter(Boolean).sort((a, b) => b.length - a.length);
}

/**
 * An error of a transport. What a server answers is its own text, and it may repeat what it was
 * sent: the token and the credentials are struck out of it.
 */
export function refusal(config: TransportConfig, error: WsError): WsError {
    const message = secretsOf(config).reduce(
        (text, secret) => text.replaceAll(secret, "***"),
        error.message
    );
    return { ...error, message };
}
