/*!
 * @geoleaf-plugins/position-share — Config reader
 *
 * Reads `modules.position-share`, the plugin's ONLY branch of the profile, and merges it over
 * the built-in defaults. It also carries `validateConfig`, which checks the cross-field rules a
 * JSON schema cannot express: each built-in transport requires one companion key, and which one
 * depends on `transport`.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { coreConfigGet } from "@geoleaf/host-runtime";

/** Emission mode: at boot, on user action, or never. */
export type PositionShareMode = "auto" | "manual" | "off";

/**
 * Where the emitter reads the position: the core's geolocation control (`"control"`, default), or
 * a `navigator.geolocation` watch of the plugin's own (`"watch"`).
 */
export type PositionSource = "control" | "watch";

/** Receive-side options — delegated wholesale to the `realtime-layer` plugin. */
export interface ReceiveConfig {
    enabled: boolean;
    layerId?: string;
}

/**
 * The resolved `modules.position-share` block: built-in defaults under any profile override.
 *
 * The trailing index signature is deliberate — a third-party transport reads its own keys from
 * the same block, and typing them here would mean this package knowing about transports it does
 * not ship.
 */
export interface PluginConfig {
    enabled: boolean;
    mode: PositionShareMode;
    transport: string;
    endpoint?: string;
    channel?: string;
    /** Emission period, in milliseconds: at least 1 000 (see {@link getPluginConfig}). */
    intervalMs: number;
    minDistanceM: number;
    showButton: boolean;
    receive: ReceiveConfig;
    /**
     * The name of the longitude in what the built-in transports send: `"lng"` (default) or
     * `"lon"`, for a server that reads that name. Never both.
     */
    longitudeField?: "lng" | "lon";
    /**
     * Whether the built-in transports send `clientId`. Default `true`; `false` for a server that
     * refuses a member it does not know, or identifies the sender by its session.
     */
    sendClientId?: boolean;
    /**
     * Resends the last position after this many milliseconds without a move past `minDistanceM`,
     * stamped with the time of sending — for a server that forgets a position after a few
     * minutes. Absent: a position that does not move is sent once. Checked at each cycle, so a
     * resend comes within one `intervalMs` after the delay.
     */
    resendAfterMs?: number;
    /**
     * Refusal codes that stop the emitter: a `403` (or a status of `stopOnRefusalStatus`) whose
     * body declares one of them (at `refusalCodePath`, its `code`, or its `error`) stops it, emits `geoleaf:position-share:refused`, and no new attempt follows
     * until someone starts it again. Absent: a refusal drops the sample, as any other failure.
     */
    stopOnRefusal?: string[];
    /**
     * The HTTP statuses that `stopOnRefusal` applies to. Default `[403]`; a server that refuses
     * for good with a `422` lists it here. A status outside the list drops the sample, whatever
     * its code.
     */
    stopOnRefusalStatus?: number[];
    /**
     * A dotted path to the refusal code inside the body of a refused sample, for a server that
     * nests it — `"error.code"` reads `{"error": {"code": "…"}}`. Tried before the first-level
     * `code` and `error`, which stay read when the path finds nothing.
     */
    refusalCodePath?: string;
    /**
     * Where the position is read. `"control"` (default): the core's geolocation control, started
     * by a click on it — which also centres the map on the user. `"watch"`: a
     * `navigator.geolocation` watch of the plugin's own, started and stopped with the emission,
     * touching neither the control nor the map; a refused permission stops the emitter.
     */
    positionSource?: PositionSource;
    /**
     * Whether the plugin shows its « sharing » badge and says its changes. Default `true`.
     * 🛑 `false` is honoured in `manual` mode only: with `mode: "auto"` the sharing starts without
     * a gesture, so the badge is shown whatever the profile says — only the host's code can hide
     * it, with `GeoLeaf.PositionShare.configure({ showBadge: false })`.
     */
    showBadge?: boolean;
    /** Whether the plugin shows its own notifications (a start refused, a stop). Default `true`. */
    showMessages?: boolean;
    [key: string]: unknown;
}

// `enabled` defaults to FALSE, against the scaffold's generic `true`. What this plugin
// transports is a person's location: an open default would turn a routine dependency bump
// into a data leak. `mode` is closed too — the redundancy is deliberate, so that neither a
// half-filled profile nor a copied snippet can start emitting on its own.
const DEFAULTS: PluginConfig = {
    enabled: false,
    mode: "off",
    transport: "http",
    intervalMs: 30000,
    minDistanceM: 10,

    // Read by the menu entry as `modules.position-share.showButton` — the SAME branch this
    // file reads. INV-CONFIG forbids a second one, and `PC-14` now enforces it.
    showButton: true,

    receive: { enabled: false },

    // The wire of the built-in transports, as it always was: `lng`, and the client id sent.
    longitudeField: "lng",
    sendClientId: true,

    // 1.2.0 — the host-facing keys, at what every earlier release did: stop on a `403` only, read
    // the core's geolocation control, show the badge and the notifications.
    stopOnRefusalStatus: [403],
    positionSource: "control",
    showBadge: true,
    showMessages: true,
};

/** The shortest emission period. Below it, a profile would turn every page into a flood. */
const MIN_INTERVAL_MS = 1000;

/** The longest delay a timer holds: past it, a browser fires at once. */
const MAX_INTERVAL_MS = 2 ** 31 - 1;

/** The declared period within its bounds; the default when it is not a number above 0. */
function _interval(declared: unknown): number {
    if (typeof declared !== "number" || !Number.isFinite(declared) || declared <= 0) {
        return DEFAULTS.intervalMs;
    }
    return Math.min(MAX_INTERVAL_MS, Math.max(MIN_INTERVAL_MS, declared));
}

/** Reported by {@link validateConfig} when the profile cannot produce a working transport. */
export interface ConfigProblem {
    key: string;
    message: string;
}

/**
 * Checks the cross-field requirements that a JSON schema cannot express: each built-in
 * transport needs one companion key, and which one depends on `transport`. With the `http`
 * transport, `endpoint` must start with `https://` and carry no credentials (`user:pass@`): it is
 * refused otherwise, never downgraded nor rewritten — a position must not leave in clear, and a
 * password must not sit in a profile. With the `websocket` transport, `channel` is a text of 256
 * characters at most, without a wildcard (`#`, `+`) nor a control character. A transport of the integrator's own judges its own address.
 * It also checks the
 * shape of `longitudeField`, `sendClientId`, `resendAfterMs`, `stopOnRefusal`,
 * `stopOnRefusalStatus`, `refusalCodePath`, `positionSource`, `showBadge` and `showMessages`: the
 * profile block is open, and a malformed value would otherwise be ignored in silence.
 *
 * An UNKNOWN `transport` is NOT a problem here. A third-party transport registers itself
 * at runtime, possibly after the profile is read, so availability is a question of *moment*,
 * not of form — rejecting it at configuration time would reject a correct setup.
 *
 * @param cfg - The merged configuration to check.
 * @returns One entry per unmet requirement; empty when the configuration can emit.
 *
 * @example
 * ```ts
 * validateConfig({ ...cfg, transport: "http", endpoint: undefined });
 * // → [{ key: "endpoint", message: "…" }]
 * ```
 */
export function validateConfig(cfg: PluginConfig): ConfigProblem[] {
    const problems: ConfigProblem[] = [];
    if (cfg.transport === "http") {
        const refusal = _endpointRefusal(cfg.endpoint);
        if (refusal !== null) {
            problems.push({
                key: "endpoint",
                message: `modules.position-share.endpoint ${refusal}`,
            });
        }
    }
    if (cfg.transport === "websocket") {
        const refusal = _channelRefusal(cfg.channel);
        if (refusal !== null) {
            problems.push({ key: "channel", message: `modules.position-share.channel ${refusal}` });
        }
    }
    problems.push(..._payloadProblems(cfg));
    return problems;
}

/** The longest channel name accepted. */
const MAX_CHANNEL_LENGTH = 256;

/**
 * Why the channel of the `websocket` transport is refused, or `null` when it is accepted. The
 * connection is the page's: a channel names one destination on it, never a pattern of several.
 */
function _channelRefusal(channel: unknown): string | null {
    if (channel === undefined || channel === null || channel === "") {
        return 'is required when transport is "websocket"';
    }
    if (typeof channel !== "string") return "must be a text";
    if (channel.length > MAX_CHANNEL_LENGTH) {
        return `must not exceed ${MAX_CHANNEL_LENGTH} characters`;
    }
    if (/[#+]/.test(channel)) return 'must not carry a wildcard ("#", "+")';
    return /\p{Cc}/u.test(channel) ? "must not carry a control character" : null;
}

/**
 * Why the address of the `http` transport is refused, or `null` when it is accepted.
 *
 * 🛑 The address is never repeated in the answer: a refused one may carry a password.
 */
function _endpointRefusal(endpoint: unknown): string | null {
    if (endpoint === undefined || endpoint === null || endpoint === "") {
        return 'is required when transport is "http"';
    }
    if (typeof endpoint !== "string" || !endpoint.startsWith("https://")) {
        return 'must start with "https://": a position does not leave in clear';
    }
    let url: URL;
    try {
        url = new URL(endpoint);
    } catch {
        return "is not an address that can be read";
    }
    if (url.username !== "" || url.password !== "") {
        return 'must not carry credentials ("user:pass@")';
    }
    return null;
}

/** The checks of the 1.1.0 keys — each one optional, each one refused when malformed. */
function _payloadProblems(cfg: PluginConfig): ConfigProblem[] {
    const problems: ConfigProblem[] = [];
    const say = (key: string, rule: string): void => {
        problems.push({ key, message: `modules.position-share.${key} ${rule}` });
    };
    if (cfg.longitudeField !== undefined && !["lng", "lon"].includes(cfg.longitudeField)) {
        say("longitudeField", 'must be "lng" or "lon"');
    }
    if (cfg.sendClientId !== undefined && typeof cfg.sendClientId !== "boolean") {
        say("sendClientId", "must be a boolean");
    }
    const resend = cfg.resendAfterMs;
    if (
        resend !== undefined &&
        !(typeof resend === "number" && Number.isFinite(resend) && resend > 0)
    ) {
        say("resendAfterMs", "must be a number of milliseconds above 0");
    }
    const codes = cfg.stopOnRefusal;
    const isCodes =
        Array.isArray(codes) && codes.every((c) => typeof c === "string" && c.trim() !== "");
    if (codes !== undefined && !isCodes) {
        say("stopOnRefusal", "must be a list of non-empty refusal codes");
    }
    problems.push(..._hostProblems(cfg));
    return problems;
}

/** Whether `v` is an HTTP error status: an integer from 400 to 599. */
function _isErrorStatus(v: unknown): boolean {
    return typeof v === "number" && Number.isInteger(v) && v >= 400 && v <= 599;
}

/** The checks of the 1.2.0 keys — each one optional, each one refused when malformed. */
function _hostProblems(cfg: PluginConfig): ConfigProblem[] {
    const problems: ConfigProblem[] = [];
    const say = (key: string, rule: string): void => {
        problems.push({ key, message: `modules.position-share.${key} ${rule}` });
    };
    const statuses = cfg.stopOnRefusalStatus;
    if (
        statuses !== undefined &&
        !(Array.isArray(statuses) && statuses.length > 0 && statuses.every(_isErrorStatus))
    ) {
        say("stopOnRefusalStatus", "must be a non-empty list of HTTP statuses from 400 to 599");
    }
    const path = cfg.refusalCodePath;
    const isPath = typeof path === "string" && path.split(".").every((segment) => segment !== "");
    if (path !== undefined && !isPath) {
        say("refusalCodePath", 'must be a dotted path such as "error.code"');
    }
    if (cfg.positionSource !== undefined && !["control", "watch"].includes(cfg.positionSource)) {
        say("positionSource", 'must be "control" or "watch"');
    }
    for (const key of ["showBadge", "showMessages"] as const) {
        if (cfg[key] !== undefined && typeof cfg[key] !== "boolean") say(key, "must be a boolean");
    }
    return problems;
}

/**
 * Reads the plugin configuration from the `modules.position-share` namespace of the running
 * core (Plugin Contract v1, INV-CONFIG), merged over the built-in defaults.
 *
 * `modules.position-share` is the plugin's ONLY branch of the profile — never open a
 * second one, whatever the key. See `PLUGIN_ARCHITECTURE_SPEC.md` §5.
 *
 * `intervalMs` is read within bounds: a period below 1 000 ms is 1 000, and one that is not a
 * number above 0 is the default, 30 000.
 *
 * @returns The merged configuration — built-in defaults under any profile override.
 */
export function getPluginConfig(): PluginConfig {
    const raw = coreConfigGet<Partial<PluginConfig>>("modules.position-share", {});
    return {
        ...DEFAULTS,
        ...raw,
        intervalMs: _interval(raw.intervalMs),
        // `receive` is a nested object: a shallow spread would drop the built-in default the
        // moment a profile sets only one of its two keys.
        receive: { ...DEFAULTS.receive, ...(raw.receive ?? {}) },
    };
}
