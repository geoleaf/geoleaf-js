/*!
 * @geoleaf-plugins/position-share — HTTP transport
 *
 * POSTs one sample to the configured endpoint, using the shared wire primitives of
 * `@geoleaf/host-runtime`. It sets no `Authorization` header of its own: the `connector` plugin
 * replaces `fetch` and injects the bearer, so a header here would be a second, competing source
 * of truth for the token.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { fetchWithTimeout, jsonHeaders } from "@geoleaf/host-runtime";

import type { PluginConfig } from "../config.js";
import type { IPositionTransport, PositionPayload } from "./contract.js";
import { positionRefused, refusalCodeOf } from "./refusal.js";
import { toWire } from "./wire.js";

/** Wall-clock budget for one POST. Beyond it the sample is stale anyway. */
const TIMEOUT_MS = 10000;

/**
 * Builds the built-in HTTP transport: one `POST` of the sample to `cfg.endpoint`.
 *
 * It sets NO `Authorization` header, and that is not an omission. The `connector` plugin
 * replaces `window.fetch` and injects the bearer itself — but **only when the endpoint shares
 * the origin of `connector.baseUrl`**. Point this transport at another origin and the request
 * leaves unauthenticated, silently. Setting a header here would not fix that; it would give a
 * second, competing source of truth for the token.
 *
 * A redirection is not followed: the address was judged, and the one a redirection names — which
 * would receive the position on a `307` or a `308` — was not. The sample is then dropped.
 *
 * The sample is sent under the names `cfg` declares (`longitudeField`, `sendClientId`).
 *
 * @param cfg - The merged plugin configuration; `cfg.endpoint` must be set.
 * @returns A transport whose `send` rejects on any non-2xx — with an error named `PositionRefusedError`
 *   carrying the status and the refusal code the body declared (at `cfg.refusalCodePath` when the
 *   profile names one) — or transport failure.
 */
export function createHttpTransport(cfg: PluginConfig): IPositionTransport {
    return {
        async send(payload: PositionPayload): Promise<void> {
            const endpoint = cfg.endpoint;
            if (!endpoint) {
                throw new Error(
                    'position-share: modules.position-share.endpoint is required when transport is "http"'
                );
            }

            // `globalThis.fetch` is read at call time, never captured: the `connector` plugin
            // swaps it during boot, and a reference taken at module load would keep pointing
            // at the original — losing the token without a word.
            const res = await fetchWithTimeout(
                globalThis.fetch,
                endpoint,
                {
                    method: "POST",
                    headers: jsonHeaders(),
                    body: JSON.stringify(toWire(payload, cfg)),
                    redirect: "error",
                },
                TIMEOUT_MS
            );

            if (!res.ok) {
                throw positionRefused(
                    res.status,
                    res.statusText,
                    await refusalCodeOf(res, cfg.refusalCodePath)
                );
            }
        },
    };
}
