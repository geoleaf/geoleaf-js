/*!
 * @geoleaf-plugins/position-share — Emission loop
 *
 * Reads a fix from the geolocation seam every `intervalMs`, drops it when the user has not
 * moved far enough — unless `resendAfterMs` has passed since the last one left —, and hands the
 * rest to the resolved transport. Nothing leaves while the page is hidden. A rejected send DROPS
 * the sample: there is no queue anywhere in this plugin, because a position is perishable and
 * replaying a stale one publishes a false fact about where someone is. A refusal whose code the
 * profile lists in `stopOnRefusal` stops the loop instead. Each change of state is dispatched
 * (`emitter-status.ts`), for a host that shows the state itself.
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
import { isDestinationAllowed } from "./destination.js";
import { eraseClientId, getClientId, onClientIdCleared } from "./client-id.js";
import { hasMovedEnough, type LatLng } from "./distance.js";
import { markSent, setState, type StopReason } from "./emitter-status.js";
import { getHostSettings } from "./host-settings.js";
import { setIndicator } from "./indicator.js";
import { notifyDeniedOnce } from "./gps-watch.js";
import { createFixSource, hasBrowserGeolocation, type FixSource } from "./position-source.js";
import { registerBuiltinTransports } from "./transports/builtins.js";
import { resolveTransport } from "./transports/registry.js";
import type { IPositionTransport, PositionPayload } from "./transports/contract.js";
import type { PositionRefusal } from "./transports/refusal.js";

let _timer: ReturnType<typeof setInterval> | null = null;
let _transport: IPositionTransport | null = null;
/** Where the fixes come from while the loop runs — stopped with it. */
let _source: FixSource | null = null;
let _lastSent: LatLng | null = null;
/** When the last sample reached the backend — what `resendAfterMs` counts from. */
let _lastSentAt: number | null = null;
let _inactiveWarned = false;
/** The page's return to the foreground, while the loop runs — removed by `stopEmission`. */
let _onVisible: (() => void) | null = null;
/** Whether the running loop sends the identifier — what forgetting it has to stop. */
let _sendsClientId = false;
/** Whether the running loop started by itself (`mode: "auto"`), without a gesture. */
let _isAutoRun = false;

// Forgetting the identifier stops the loop that was sending under it: left running, the next
// sample would mint a new one and carry on the track that was just asked to be forgotten.
onClientIdCleared(() => {
    if (_timer !== null && _sendsClientId) stopEmission("identifier-cleared");
});

/**
 * Whether the badge is shown for this run. The host's code hides it whatever the mode. A profile
 * hides it in `manual` mode only: in `auto` mode nobody pressed anything, and a document must not
 * be able to make a position leave without the person seeing it.
 */
function _badgeShown(cfg: PluginConfig): boolean {
    if (getHostSettings().showBadge === false) return false;
    return cfg.mode === "auto" || cfg.showBadge !== false;
}

/** Whether the emission loop is currently running. */
export function isEmitting(): boolean {
    return _timer !== null;
}

/** Reads one fix, or `null` when the source has none. */
function readFix(cfg: PluginConfig): PositionPayload | null {
    const p = _source?.read() ?? null;
    if (p === null) return null;

    const payload: PositionPayload = {
        lat: p.lat,
        lng: p.lng,
        timestamp: p.timestamp ?? Date.now(),
    };
    // 🛑 Not even READ when it is not sent: `getClientId()` mints the identifier and keeps it in
    // the browser's storage — personal data a profile that sends none has not asked for.
    if (cfg.sendClientId !== false) payload.clientId = getClientId();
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
    if (_hidden()) {
        setState("hidden");
        return;
    }
    const fix = readFix(cfg);
    if (!fix) {
        // 🛑 Nothing leaves, so the badge says nothing leaves: raised with a fix, it stayed up
        // once the GPS was switched off from the core's control.
        setIndicator(false);
        setState("waiting");
        // Not an error: the user may simply not have started the GPS watch. Said once, so a
        // 30-second loop cannot turn a normal state into a wall of console noise.
        if (!_inactiveWarned) {
            _inactiveWarned = true;
            Log.info("[PositionShare] GPS watch inactive or no fix yet — nothing to emit");
        }
        return;
    }
    _inactiveWarned = false;
    // The badge says a position is LEAVING: raised with the first fix, not with the loop — unless
    // the host shows that state itself (see `_badgeShown`).
    if (_badgeShown(cfg)) setIndicator(true);
    setState("sending");

    const due = _due(fix, cfg);
    const transport = _transport;
    if (!due || !transport) return;
    // Asked before each sample: the host may set or narrow its list while the loop runs.
    if (!isDestinationAllowed(cfg)) {
        stopEmission("origin-refused");
        _sayOriginRefused(cfg);
        return;
    }

    try {
        await transport.send(due);
        // Stopped while the sample was on its way: the next start begins from nothing.
        if (_transport !== transport) return;
        _lastSent = { lat: due.lat, lng: due.lng };
        _lastSentAt = Date.now();
        markSent(_lastSentAt);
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
 * Stops the loop when `err` carries a status of `stopOnRefusalStatus` (`403` by default) and a
 * code `stopOnRefusal` lists — the user turned sharing off on the server's side —, tells the user
 * and the host, and makes no new attempt.
 *
 * @returns `true` when it stopped.
 */
function _stopsOn(err: unknown, cfg: PluginConfig): boolean {
    // Read by shape, not by class: the HTTP transport rejects with a `PositionRefusedError`, and a
    // transport of the integrator's own stops the loop the same way by rejecting with an error
    // that carries the `status` and the `code`.
    const refusal = err as Partial<Pick<PositionRefusal, "status" | "code">> | null;
    if (typeof refusal !== "object" || refusal === null) return false;
    const status = refusal.status;
    const statuses = cfg.stopOnRefusalStatus ?? [403];
    if (typeof status !== "number" || !statuses.includes(status)) return false;
    const code = refusal.code;
    if (typeof code !== "string" || !cfg.stopOnRefusal?.includes(code)) return false;
    stopEmission("refused", { status, code });
    Log.info(`[PositionShare] stopped: the server refused with ${status} "${code}"`);
    _say(
        cfg,
        "position-share.error.refused",
        "The server refused the position: sharing has stopped."
    );
    if (typeof document !== "undefined") {
        document.dispatchEvent(
            new CustomEvent("geoleaf:position-share:refused", {
                detail: { status, code },
            })
        );
    }
    return true;
}

/** Shows one of the plugin's notifications — unless the host speaks for it (`showMessages`). */
function _say(cfg: PluginConfig, key: string, fallback: string): void {
    if (cfg.showMessages !== false) getUINotifications()?.warning(tLabel(key, fallback));
}

/** Tells the user that the page does not let positions go where the profile says. */
function _sayOriginRefused(cfg: PluginConfig): void {
    _say(
        cfg,
        "position-share.error.originRefused",
        "The application does not allow this destination: no position is sent there."
    );
}

/** Tells the user why a start they asked for did not happen. Silent for a start by program. */
function _refuse(cfg: PluginConfig, fromUser: boolean, key: string, fallback: string): false {
    if (fromUser) _say(cfg, key, fallback);
    return false;
}

/**
 * The profile cannot produce a working transport (a companion key missing, a malformed value, a
 * transport nobody registered). The log names the key; the user is told the button cannot work.
 */
function _notConfigured(cfg: PluginConfig, fromUser: boolean): false {
    return _refuse(
        cfg,
        fromUser,
        "position-share.error.notConfigured",
        "Position sharing is not fully configured."
    );
}

/** The `watch` source met a refused permission: the emitter stops, and says why. */
function _denied(): void {
    notifyDeniedOnce();
    stopEmission("permission-denied");
}

/** Whether the source the profile names can give a position at all. */
function _sourceAvailable(cfg: PluginConfig): boolean {
    if (cfg.positionSource === "watch") return hasBrowserGeolocation();
    if (isCapabilityOn("geolocation")) return true;
    warnCapabilityMissing("position-share", "geolocation");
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
 * is ever read) — or, with `positionSource: "watch"`, without the browser's geolocation API —,
 * with the websocket transport before `GeoLeaf.Ws` is connected (every sample dropped), with
 * a configuration that cannot emit (`http` without `endpoint`, an unregistered transport), and with
 * an `http` `endpoint` outside the origins the host lists (`GeoLeaf.Sync.setWriteOrigins`) — asked
 * again before each sample: a list that comes to exclude it stops the loop (`origin-refused`). A
 * start by the user's button is told the reason on screen, unless `showMessages` is `false`; a
 * start by program (`auto`) only logs it.
 *
 * The position source starts with the loop: with `"control"` (default) the button clicks the
 * core's geolocation control, which also centres the map; with `"watch"` the plugin's own watch
 * starts, and neither the control nor the map is touched.
 *
 * The « sharing » badge is raised with the first fix. In `auto` mode the profile's
 * `showBadge: false` does not hide it — only the host's code does
 * (`GeoLeaf.PositionShare.configure({ showBadge: false })`); in `manual` mode it does.
 *
 * ⚠️ **`enabled` gates the start by program, not the button** (`APP_SHELL.md`, table of what
 * `enabled` governs): for this plugin it means « emit from the boot ». The shipped profile carries
 * `enabled: false` with the button shown — the button is the switch. `mode: "off"` refuses both.
 *
 * @param override - Configuration to use instead of reading the profile (tests).
 * @param opts - `fromUser`: the start comes from the user's button. `isAuto`: it comes from
 *   `mode: "auto"`, and {@link stopAutoEmission} may undo it.
 * @returns `true` when the loop started, `false` when configuration forbids or prevents it.
 */
export function startEmission(
    override?: PluginConfig,
    opts: { fromUser?: boolean; isAuto?: boolean } = {}
): boolean {
    if (_timer) return true;

    const cfg = override ?? getPluginConfig();
    const fromUser = opts.fromUser === true;

    if (cfg.mode === "off") {
        return _refuse(cfg, fromUser, "position-share.error.modeOff", "Position sharing is off.");
    }
    if (cfg.enabled !== true && !fromUser) return false;

    if (!_sourceAvailable(cfg)) {
        return _refuse(
            cfg,
            fromUser,
            "position-share.error.noGeolocation",
            "Geolocation is missing."
        );
    }

    const problems = validateConfig(cfg);
    if (problems.length > 0) {
        for (const p of problems) Log.warn("[PositionShare]", p.message);
        return _notConfigured(cfg, fromUser);
    }
    if (!isDestinationAllowed(cfg)) {
        if (fromUser) _sayOriginRefused(cfg);
        return false;
    }

    registerBuiltinTransports();
    _transport = resolveTransport(cfg);
    if (!_transport) {
        Log.warn(
            `[PositionShare] no transport registered under "${cfg.transport}" — ` +
                "register it with GeoLeaf.PositionShare.registerTransport() before emitting"
        );
        return _notConfigured(cfg, fromUser);
    }
    if (!_channelReady(cfg)) {
        Log.warn(
            '[PositionShare] transport "websocket" needs GeoLeaf.Ws connected — call ' +
                "GeoLeaf.Ws.init() first; this plugin deliberately does not initialise it"
        );
        _transport = null;
        return _refuse(
            cfg,
            fromUser,
            "position-share.error.noChannel",
            "The channel is not connected."
        );
    }

    // `control`: the button asks for the core's GPS itself — without a watch running, the loop
    // would turn in silence. `watch`: the plugin's own watch starts here, and stops with the loop.
    _source = createFixSource(cfg.positionSource, _denied);
    _source.start(fromUser);
    _sendsClientId = cfg.sendClientId !== false;
    _isAutoRun = opts.isAuto === true;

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
 * Stops the loop, its position source and its transport. Idempotent: only a running loop says
 * `stopped`.
 *
 * The last position sent is forgotten: a restart sends the position of its own moment, never the
 * one this run left behind.
 *
 * @param reason - Why it stops, carried by `geoleaf:position-share:status`. Default `"user"`.
 * @param refusal - The status and code of the refusal, when `reason` is `"refused"`.
 */
export function stopEmission(
    reason: StopReason = "user",
    refusal: { status?: number; code?: string } = {}
): void {
    const running = _timer !== null;
    if (_timer) {
        clearInterval(_timer);
        _timer = null;
    }
    _source?.stop();
    _source = null;
    if (_onVisible && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _onVisible);
    }
    _onVisible = null;
    _transport?.close?.();
    _transport = null;
    _lastSent = null;
    _lastSentAt = null;
    _inactiveWarned = false;
    _sendsClientId = false;
    _isAutoRun = false;
    setIndicator(false);
    if (running) setState("stopped", { reason, ...refusal });
}

/** Stops the loop if it started by itself; one the user or the host started goes on. */
export function stopAutoEmission(): void {
    if (_isAutoRun) stopEmission();
}

/**
 * Erases what this plugin keeps on the device — the step it registers for the host's
 * `GeoLeaf.Storage.forgetDevice()`.
 *
 * The emitter stops FIRST, whatever it was sending: a device handed to someone else must not
 * keep publishing where it is, with or without an identifier — which is where this differs
 * from `clearClientId()`, that leaves running an emitter whose profile sends none. Then the
 * identifier and its date go. The reason said is `identifier-cleared`.
 *
 * An erasure the browser refuses is thrown, so that the host's report says what stayed.
 */
export function forgetSharedPosition(): void {
    stopEmission("identifier-cleared");
    eraseClientId();
}

/**
 * Flips emission on or off — what the button drives.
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
