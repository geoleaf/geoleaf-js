/*!
 * @geoleaf-plugins/position-share — Emitter status
 *
 * The state of the emission loop, as a host that shows it itself needs it: waiting for a fix,
 * sending, held while the page is hidden, stopped and why — and when the last sample reached the
 * server. Each change is dispatched as `geoleaf:position-share:status`; the detail carries
 * neither a position nor an identifier.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The state of the emission loop.
 *
 * - `idle` — never started since the page loaded;
 * - `waiting` — running, no fix to send (the watch is off or has not answered yet);
 * - `sending` — running with a fix: samples leave;
 * - `hidden` — running, held while the page is hidden;
 * - `stopped` — stopped, for the `reason` given.
 */
export type EmitterState = "idle" | "waiting" | "sending" | "hidden" | "stopped";

/**
 * Why the loop stopped: by `stop()` or the button (`user`), on a refusal the profile names
 * (`refused`), on a refused location permission (`permission-denied`), with the application
 * (`unmounted`), because the identifier it was sending under was forgotten
 * (`identifier-cleared`), or because the host's list of origins came to exclude the address it was
 * sending to (`origin-refused`).
 */
export type StopReason =
    | "user"
    | "refused"
    | "permission-denied"
    | "unmounted"
    | "identifier-cleared"
    | "origin-refused";

/** What `geoleaf:position-share:status` carries, and what `getStatus()` returns. */
export interface EmitterStatus {
    state: EmitterState;
    /** Set when `state` is `stopped`. */
    reason?: StopReason;
    /** The HTTP status of the refusal, when `reason` is `refused`. */
    status?: number;
    /** The refusal code, when `reason` is `refused`. */
    code?: string;
    /** Epoch milliseconds of the last sample the server accepted, `null` before the first. */
    lastSentAt: number | null;
}

const EVENT = "geoleaf:position-share:status";

let _status: EmitterStatus = { state: "idle", lastSentAt: null };

/**
 * The current status of the emitter — a copy, safe to keep.
 *
 * @returns The state, the reason of a stop, and the time of the last accepted sample.
 *
 * @example
 * ```ts
 * getStatus(); // → { state: "sending", lastSentAt: 1700000000000 }
 * ```
 */
export function getStatus(): EmitterStatus {
    return { ..._status };
}

/** Dispatches the status, as a copy. */
function _dispatch(): void {
    if (typeof document === "undefined") return;
    document.dispatchEvent(new CustomEvent(EVENT, { detail: getStatus() }));
}

/**
 * Moves to `state`, and says it when it changed. A stop's `reason`, `status` and `code` are
 * kept only with `stopped`.
 *
 * @param state - The new state.
 * @param stop - The reason of a stop, and the refusal it answers.
 */
export function setState(
    state: EmitterState,
    stop: { reason?: StopReason; status?: number; code?: string } = {}
): void {
    const same =
        _status.state === state &&
        _status.reason === stop.reason &&
        _status.status === stop.status &&
        _status.code === stop.code;
    if (same) return;
    const next: EmitterStatus = { state, lastSentAt: _status.lastSentAt };
    if (state === "stopped") {
        if (stop.reason !== undefined) next.reason = stop.reason;
        if (stop.status !== undefined) next.status = stop.status;
        if (stop.code !== undefined) next.code = stop.code;
    }
    _status = next;
    _dispatch();
}

/**
 * Records a sample the server accepted, and says it — the host's « last sent » follows each one.
 *
 * @param at - Epoch milliseconds of the acceptance.
 */
export function markSent(at: number): void {
    _status = { ..._status, state: "sending", lastSentAt: at };
    delete _status.reason;
    delete _status.status;
    delete _status.code;
    _dispatch();
}
