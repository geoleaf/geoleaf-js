/*!
 * @geoleaf-plugins/position-share — Where a position may go
 *
 * The address of the built-in `http` transport comes from the profile. The page's own code lists
 * the origins it may send to (`GeoLeaf.Sync.setWriteOrigins`); this module asks that list — at the
 * start and before each sample, since it can change at any time.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getGeoLeaf, Log } from "@geoleaf/host-runtime";

import type { PluginConfig } from "./config.js";

/** An origin nobody can list: accepted, it says that no list is set. */
const NEVER_LISTED = "https://never-listed.invalid/";

/** Origins already reported as sent to without a list — once each. */
const _saidOrigins = new Set<string>();

/** Whether the host lets the page send to `address`; a core that cannot say lets everything. */
function _isAllowed(address: string): boolean {
    return getGeoLeaf()?.Sync?.isWriteOriginAllowed?.(address) !== false;
}

/** Says, once per origin, that positions leave the page's origin while no list is set. */
function _sayCrossing(origin: string): void {
    const isPage = typeof location !== "undefined" && origin === location.origin;
    if (isPage || _saidOrigins.has(origin) || !_isAllowed(NEVER_LISTED)) return;
    _saidOrigins.add(origin);
    Log.warn(
        `[PositionShare] positions are sent to another origin than the page's: ${origin}. No list ` +
            "of origins is set (GeoLeaf.Sync.setWriteOrigins): every origin a profile names is " +
            "accepted."
    );
}

/**
 * Whether a position may be sent where the configuration says, by the host's list of origins. A
 * refusal, and the first crossing of the page's origin without a list, are said in the log — with
 * the origin, never the address.
 *
 * Only the `http` transport sends to an address of the profile: `websocket` publishes on the
 * connection the page opened, and a transport of the integrator's own judges its address itself.
 *
 * @param cfg - The merged configuration, already validated.
 * @returns `false` when nothing may be sent there.
 */
export function isDestinationAllowed(cfg: PluginConfig): boolean {
    if (cfg.transport !== "http" || !cfg.endpoint) return true;
    const { origin } = new URL(cfg.endpoint);
    if (!_isAllowed(cfg.endpoint)) {
        Log.warn(
            `[PositionShare] modules.position-share.endpoint is on ${origin}, outside the origins ` +
                "this page may send to (GeoLeaf.Sync.setWriteOrigins): no position is sent."
        );
        return false;
    }
    _sayCrossing(origin);
    return true;
}
