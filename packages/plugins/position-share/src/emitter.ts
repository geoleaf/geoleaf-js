/*!
 * @geoleaf-plugins/position-share — Emission loop
 *
 * Reads a fix from the geolocation seam every `intervalMs`, drops it when the user has not
 * moved far enough — unless `resendAfterMs` has passed since the last one left —, and hands the
 * rest to the resolved transport. Nothing leaves while the page is hidden. A rejected send DROPS
 * the sample: there is no queue anywhere in this plugin, because a position is perishable and
 * replaying a stale one publishes a false fact about where someone is. A refusal whose code the
 * profile lists in `stopOnRefusal` stops the loop instead.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import {
    getGeoLeaf,
    getUINotifications,
    isCapabilityOn,
    Log,
    tLabel,
    warnCapabilityMissing,
} from "@geoleaf/host-runtime";

import { getPluginConfig, validateConfig, type PluginConfig } from "./config.js";
import { getClientId } from "./client-id.js";
import { hasMovedEnough, type LatLng } from "./distance.js";
import { setIndicator } from "./indicator.js";
import { ensureWatch } from "./gps-watch.js";
import { registerBuiltinTransports } from "./transports/builtins.js";
import { resolveTransport } from "./transports/registry.js";
import type { IPositionTransport, PositionPayload } from "./transports/contract.js";
import type { PositionRefusal } from "./transports/refusal.js";

/** The slice of `GeoLeaf.Geolocation` this module reads — late, never imported. */
interface GeolocationSurface {
    getState?: () => {
        active: boolean;
        userPosition: { lat: number; lng: number; accuracy?: number; timestamp?: number } | null;
    };
}

let _timer: ReturnType<typeof setInterval> | null = null;
let _transport: IPositionTransport | null = null;
let _lastSent: LatLng | null = null;
/** When the last sample reached the backend — what `resendAfterMs` counts from. */
let _lastSentAt: number | null = null;
let _inactiveWarned = false;
/** The page's return to the foreground, while the loop runs — removed by `stopEmission`. */
let _onVisible: (() => void) | null = null;

/** Whether the emission loop is currently running. */
export function isEmitting(): boolean {
    return _timer !== null;
}

/** Reads one fix, or `null` when the capability is absent or the watch is off. */
function readFix(): PositionPayload | null {
    const geo = getGeoLeaf()?.Geolocation as GeolocationSurface | undefined;
    const state = geo?.getState?.();

    if (!state || state.active !== true || state.userPosition == null) {
        return null;
    }

    const p = state.userPosition;
    const payload: PositionPayload = {
        clientId: getClientId(),
        lat: p.lat,
        lng: p.lng,
        timestamp: p.timestamp ?? Date.now(),
    };
    // Assigned only when the browser reported it: under `exactOptionalPropertyTypes`, writing
    // `accuracy: undefined` is a different thing from leaving the key out — and the backend
    // would receive an explicit null rather than a silent absence.
    if (p.accuracy !== undefined) payload.accuracy = p.accuracy;
    return payload;
}

/** Whether the page is hidden — a tab in the background, a phone locked. */
function _hidden(): boolean {
    return typeof document !== "undefined" && document.visibilityState === "hidden";
}

/**
 * The fix to send this cycle, or `null`: a fix that moved far enough as it is, else — once
 * `resendAfterMs` has passed since the last sample left — the same position stamped now.
 */
function _due(fix: PositionPayload, cfg: PluginConfig): PositionPayload | null {
    if (hasMovedEnough(_lastSent, fix, cfg.minDistanceM)) return fix;
    const resend = cfg.resendAfterMs;
    if (resend === undefined || _lastSentAt === null) return null;
    const now = Date.now();
    // The watch still runs and nothing moved: the position is still true, now.
    return now - _lastSentAt >= resend ? { ...fix, timestamp: now } : null;
}

/**
 * One cycle: read, filter, send. Never throws — a lost sample must not stop the loop; a refusal
 * the profile names does, on purpose.
 */
async function tick(cfg: PluginConfig): Promise<void> {
    // 🛑 Nothing leaves while the page is hidden: a position shared without anyone seeing the
    // page that shares it is not one the user is watching. The badge stays as it is — the page
    // that comes back sends at once.
    if (_hidden()) return;
    const fix = readFix();
    if (!fix) {
        // 🛑 Nothing leaves, so the badge says nothing leaves: raised with a fix, it stayed up
        // once the GPS was switched off from the core's control.
        setIndicator(false);
        // Not an error: the user may simply not have started the GPS watch. Said once, so a
        // 30-second loop cannot turn a normal state into a wall of console noise.
        if (!_inactiveWarned) {
            _inactiveWarned = true;
            Log.info("[PositionShare] GPS watch inactive or no fix yet — nothing to emit");
        }
        return;
    }
    _inactiveWarned = false;
    // The badge says a position is LEAVING: raised with the first fix, not with the loop.
    setIndicator(true);

    const due = _due(fix, cfg);
    const transport = _transport;
    if (!due || !transport) return;

    try {
        await transport.send(due);
        // Stopped while the sample was on its way: the next start begins from nothing.
        if (_transport !== transport) return;
        _lastSent = { lat: due.lat, lng: due.lng };
        _lastSentAt = Date.now();
    } catch (err) {
        if (_transport === transport && _stopsOn(err, cfg)) return;
        // The sample is DROPPED, deliberately — no queue, no retry. A position is
        // perishable: replaying it later publishes a false fact about where someone is.
        // `_lastSent` is left untouched so the next fix is judged against what actually
        // reached the backend, not against what we merely tried to send.
        Log.warn("[PositionShare] sample dropped:", err);
    }
}

/**
 * Stops the loop when `err` is a `403` whose code `stopOnRefusal` lists — the user turned sharing
 * off on the server's side —, tells the user and the host, and makes no new attempt.
 *
 * @returns `true` when it stopped.
 */
function _stopsOn(err: unknown, cfg: PluginConfig): boolean {
    // Read by shape, not by class: the HTTP transport rejects with a `PositionRefusedError`, and a
    // transport of the integrator's own stops the loop the same way by rejecting with an error
    // that carries `status: 403` and the `code`.
    const refusal = err as Partial<Pick<PositionRefusal, "status" | "code">> | null;
    if (typeof refusal !== "object" || refusal === null || refusal.status !== 403) return false;
    const code = refusal.code;
    if (typeof code !== "string" || !cfg.stopOnRefusal?.includes(code)) return false;
    stopEmission();
    Log.info(`[PositionShare] stopped: the server refused with "${code}"`);
    getUINotifications()?.warning(
        tLabel(
            "position-share.error.refused",
            "The server refused the position: sharing has stopped."
        )
    );
    if (typeof document !== "undefined") {
        document.dispatchEvent(
            new CustomEvent("geoleaf:position-share:refused", {
                detail: { status: 403, code },
            })
        );
    }
    return true;
}

/** Tells the user why a start they asked for did not happen. Silent for a start by program. */
function _refuse(fromUser: boolean, key: string, fallback: string): false {
    if (fromUser) getUINotifications()?.warning(tLabel(key, fallback));
    return false;
}

/** The websocket transport needs the `Ws` channel connected; the plugin never initialises it. */
function _channelReady(cfg: PluginConfig): boolean {
    if (cfg.transport !== "websocket") return true;
    const ws = getGeoLeaf()?.Ws as { state?: string } | undefined;
    return ws?.state === "connected";
}

/**
 * Starts the emission loop.
 *
 * 🛑 **It refuses what it cannot carry out, and says so** — it used to start, raise the badge
 * « Partage de ma position en cours » and send nothing: without the geolocation capability (no fix
 * is ever read), and with the websocket transport before `GeoLeaf.Ws` is connected (every sample
 * dropped). A start by the user's button is told the reason on screen; a start by program
 * (`auto`) only logs it.
 *
 * ⚠️ **`enabled` gates the start by program, not the button** (`APP_SHELL.md`, table of what
 * `enabled` governs): for this plugin it means « emit from the boot ». The shipped profile carries
 * `enabled: false` with the button shown — the button is the switch. `mode: "off"` refuses both.
 *
 * @param override - Configuration to use instead of reading the profile (tests).
 * @param opts - `fromUser`: the start comes from the user's button.
 * @returns `true` when the loop started, `false` when configuration forbids or prevents it.
 */
export function startEmission(override?: PluginConfig, opts: { fromUser?: boolean } = {}): boolean {
    if (_timer) return true;

    const cfg = override ?? getPluginConfig();
    const fromUser = opts.fromUser === true;

    if (cfg.mode === "off") {
        return _refuse(fromUser, "position-share.error.modeOff", "Position sharing is off.");
    }
    if (cfg.enabled !== true && !fromUser) return false;

    if (!isCapabilityOn("geolocation")) {
        warnCapabilityMissing("position-share", "geolocation");
        return _refuse(fromUser, "position-share.error.noGeolocation", "Geolocation is missing.");
    }

    const problems = validateConfig(cfg);
    if (problems.length > 0) {
        for (const p of problems) Log.warn("[PositionShare]", p.message);
        return false;
    }

    registerBuiltinTransports();
    _transport = resolveTransport(cfg);
    if (!_transport) {
        Log.warn(
            `[PositionShare] no transport registered under "${cfg.transport}" — ` +
                "register it with GeoLeaf.PositionShare.registerTransport() before emitting"
        );
        return false;
    }
    if (!_channelReady(cfg)) {
        Log.warn(
            '[PositionShare] transport "websocket" needs GeoLeaf.Ws connected — call ' +
                "GeoLeaf.Ws.init() first; this plugin deliberately does not initialise it"
        );
        _transport = null;
        return _refuse(fromUser, "position-share.error.noChannel", "The channel is not connected.");
    }

    // The button asks for the GPS itself: without a watch running, there is no fix to send, and
    // the loop would turn in silence. `auto` asks for it at boot (`lifecycle.ts`).
    if (fromUser) ensureWatch();

    _timer = setInterval(() => {
        void tick(cfg);
    }, cfg.intervalMs);
    // Back to the foreground: send now rather than at the end of a period the page slept through.
    _onVisible = () => {
        if (!_hidden()) void tick(cfg);
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", _onVisible);

    // The badge is `tick`'s alone, raised with a fix and lowered without one: raised here too, a
    // watch still waiting for its first fix said « sharing » then « stopped » in the same breath.

    // Emit once immediately: waiting a full period before the first sample makes the feature
    // look broken at exactly the moment someone switches it on to check that it works.
    void tick(cfg);
    return true;
}

/**
 * Stops the loop and releases the transport. Idempotent.
 *
 * The last position sent is forgotten: a restart sends the position of its own moment, never the
 * one this run left behind.
 */
export function stopEmission(): void {
    if (_timer) {
        clearInterval(_timer);
        _timer = null;
    }
    if (_onVisible && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _onVisible);
    }
    _onVisible = null;
    _transport?.close?.();
    _transport = null;
    _lastSent = null;
    _lastSentAt = null;
    _inactiveWarned = false;
    setIndicator(false);
}

/**
 * Flips emission on or off — what the toolbar button drives.
 *
 * @returns The state after the call: `true` when emitting.
 */
export function toggleEmission(): boolean {
    if (isEmitting()) {
        stopEmission();
        return false;
    }
    return startEmission(undefined, { fromUser: true });
}
