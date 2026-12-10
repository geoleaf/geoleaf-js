/*!
 * @geoleaf-plugins/position-share — Wire shape of a sample
 *
 * The built-in transports send a sample under the names the server reads: the longitude as
 * `lng` or `lon`, the client id or not. A third-party transport receives the canonical
 * `PositionPayload` and shapes it itself.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { PluginConfig } from "../config.js";
import type { PositionPayload } from "./contract.js";

/**
 * The sample as the built-in transports send it.
 *
 * `longitudeField` names the longitude (`"lng"` by default, `"lon"` for a server that reads
 * that name — the sample never carries both); `sendClientId: false` leaves the client id out,
 * for a server that refuses a member it does not know or identifies the sender by its session.
 *
 * @param payload - The canonical sample.
 * @param cfg - The merged plugin configuration.
 * @returns A new object; `payload` is not modified.
 */
export function toWire(payload: PositionPayload, cfg: PluginConfig): Record<string, unknown> {
    const { clientId, lng, ...rest } = payload;
    return {
        ...(cfg.sendClientId === false || clientId === undefined ? {} : { clientId }),
        ...rest,
        [cfg.longitudeField === "lon" ? "lon" : "lng"]: lng,
    };
}
