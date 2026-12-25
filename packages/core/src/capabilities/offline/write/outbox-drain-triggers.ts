/*!
 * GeoLeaf Core (offline capability) — Outbox drain triggers
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * WHEN the outbox is drained — the half of the write cycle that lived in a plugin.
 *
 * 🛑 **THE ENGINE WAS IN-CORE AND ITS ONLY TRIGGER WAS NOT.** `pushOutbox` has always
 * belonged to this capability, but the single production caller that ever fired it
 * automatically was `@geoleaf-plugins/editor`, on its own `online` listener. Consequences,
 * none of which showed up in a test: an application without that plugin never emptied its
 * queue; the plugin is loaded LAZILY, so a session reopened with captures owed drained only
 * once the editor came back; and `offline-ui`'s replay button was the only manual way out.
 *
 * ⚠️ **The sheet `docs/specs/capacites/offline.md` argued the opposite** (OF-17, 08/08/2026:
 * "replay requires the plugin that created the entities, which is acquired by
 * construction"). That reasoning had one true premise — a plugin drains on its own — and it
 * dies with the drain wrapper this lot removes. `Storage.applyEdit` is public: the outbox
 * has writers the editor knows nothing about.
 *
 * ## The four triggers, and why each is here
 *
 * | Trigger | What it catches |
 * |---|---|
 * | `armOutboxDrain()` itself | a queue left by a previous session — the "storage ready" case |
 * | `window "online"` | the tour comes back into coverage |
 * | `visibilitychange` → visible | the device wakes with the radio already back |
 * | periodic tick | **the retry backoff R1 introduced, which nothing re-fired** |
 *
 * ⚠️ **All four stop while a pass has halted on a dead session**, and only a pass that ends
 * without that halt starts them again — see {@link _authHalted}. A manual send is never
 * gated: it is the operator saying the session is back.
 *
 * 🛑 **The fourth is not a comfort, it is the completion of R1.** That lot gave failures an
 * exponential deferral (30 s → 2 min → 8 min) written on the entry and READ by the drain,
 * which walks past without waiting. Nothing re-triggered afterwards: an entry deferred with
 * the network up sat there until the next network transition or a human click. The tick is
 * what makes the backoff mean "retry later" rather than "retry if something else happens".
 *
 * ⚠️ **It listens to the NATIVE `window` events, not `geoleaf:online` / `geoleaf:offline`.**
 * Those are emitted by `kernel/storage/offline-detector.ts`, which the deployed profile does
 * not even initialise (`modules.pwa.offlineDetector.enabled: false`) — measured, and written
 * into `e2e/helpers/offline.js`. A trigger built on them would be dead on the shipped app.
 */

import { Log } from "../../../utils/log/index.js";
import { StorageContract } from "../../../kernel/shared/index.js";
import { pushOutbox, pushOutboxNow, type PushReport } from "./push-engine.js";

/**
 * Period of the drain tick.
 *
 * 🛑 **DERIVED FROM THE BACKOFF SCALE, NOT CHOSEN.** `push-engine.ts` defers a failure by
 * 30 s, then ×4, capped at 8 min. A tick shorter than the base step wakes the device for
 * entries that are all deferred; one longer than the cap makes an entry wait up to twice
 * that cap. 60 s is twice the base step and an eighth of the cap, which bounds the lateness
 * past `nextAttemptAt` at one minute on every rung of the ladder.
 */
const DRAIN_POLL_INTERVAL_MS = 60_000;

/**
 * Minimum delay between two drains fired by a wake-up.
 *
 * A user switching between applications produces a `visibilitychange` per switch. Without
 * a floor, each one costs a queue read and a drain.
 */
const MIN_DRAIN_INTERVAL_MS = 5_000;

/** What asked for a drain — logged, and useful when reading a trace after a tour. */
type DrainCause =
    | "storageReady"
    | "online"
    | "visible"
    | "poll"
    | "write"
    | "banner"
    | "cache-modal"
    | "button"
    | "requeue";

/**
 * The causes a person pressed: the sync strip's "send now", the offline window's, the button of
 * a plugin that shows the queue, and a requeue
 * out of quarantine — whose main motive is `authRequired`, so the gesture IS the statement that
 * the session is back. They pass the dead-session pause — see {@link _authHalted}.
 *
 * ⚠️ A pass sent on a session that is still dead stops at its first 401 and sets that capture
 * aside as `authRequired`, like any other: one per press, where the automatic triggers would
 * cost one per minute. Signing back in requeues them.
 */
const MANUAL_CAUSES: ReadonlySet<DrainCause> = new Set([
    "banner",
    "cache-modal",
    "button",
    "requeue",
]);

/**
 * The causes that ask for a try of EVERYTHING owed, retry delays included — once per press.
 *
 * `requeue` is not one of them: what it brings back is due at once, and the rest of the queue
 * was not what the gesture was about.
 */
const NOW_CAUSES: ReadonlySet<DrainCause> = new Set(["banner", "cache-modal", "button"]);

/** Collaborators the tests replace; production passes none. */
interface DrainTriggerDeps {
    /** Clock. */
    now?: () => number;
    /** Timer factory — injected because `pushOutbox` is async and fake timers alone
     * cannot order it against `fake-indexeddb`'s own task scheduling. */
    setInterval?: (fn: () => void, ms: number) => unknown;
    clearInterval?: (handle: unknown) => void;
    /** `modules.offline.drain.pollIntervalMs`; `0` disables the tick. */
    pollIntervalMs?: number;
}

let _armed = false;
let _timer: unknown = null;
let _deps: Required<Pick<DrainTriggerDeps, "now">> & DrainTriggerDeps = { now: () => Date.now() };
let _lastDrainAt = 0;
/** Passes asked for from here and not settled: one of a person may wait behind an automatic one. */
let _running = 0;
let _again = false;
/**
 * `true` while the queue MIGHT hold something replayable.
 *
 * 🛑 **IT EXISTS BECAUSE THE TICK WAS PAYING A DATABASE READ FOREVER.** The three gates ran
 * `navigator.onLine`, then `countDue()` — so on an application with an empty queue, every
 * page opened one IndexedDB transaction per minute, for the life of the tab, to learn each
 * time that there was nothing to do. Measured on the E2E suite: with the tick on, a routing
 * panel with a 3 s visibility budget failed twice over a 108-spec slice; with
 * `pollIntervalMs: 0`, the same slice came out 100/100. A background timer that reads the
 * database on an idle app is a defect on a field device — battery first, and here latency.
 *
 * ⚠️ **It starts TRUE, and that direction is the safe one**: "unknown" must mean "look", never
 * "skip". The arming drain settles it on the first pass.
 *
 * ⚠️ **What it deliberately does NOT see: another tab's write.** Two tabs share the database;
 * a write in A leaves B's flag false, so B will not poll for it. A drains it — and B
 * re-checks on `online`, on wake-up and at its next arming. The gap is bounded, and it is
 * strictly narrower than the one before R7, when nothing polled at all.
 */
let _maybeOwed = true;
/**
 * `true` while a pass has stopped on a dead session.
 *
 * 🛑 **WITHOUT IT, A DEAD SESSION COST ONE CAPTURE A MINUTE.** The drain stops at the first
 * 401 and sets that entry aside, which is right; but every trigger afterwards met the same
 * dead session and set aside the NEXT entry. A tour of forty captures went to quarantine
 * forty minutes later, one by one, and nothing said why.
 *
 * ⚠️ **Read from the pass's own announcement, never from a call's return value**, because the
 * passes this module must learn from include the ones it did not start: `Storage.pushOutbox()`
 * from a host, from the console, from `offline-ui`'s replay button. A pass that ends without
 * that halt lifts the pause — which is what makes signing back in enough.
 *
 * ⚠️ **The manual gesture is never gated.** An operator pressing "send now" is telling the
 * device something it cannot observe; the automatic triggers are the ones that must wait.
 */
let _authHalted = false;
let _onOnline: (() => void) | null = null;
let _onVisibility: (() => void) | null = null;
let _onQueued: (() => void) | null = null;
let _onDrained: ((event: Event) => void) | null = null;
let _onQuarantineExited: ((event: Event) => void) | null = null;

/** `false` only when the browser positively says so — an unknown state is treated as online. */
function _online(): boolean {
    return typeof navigator === "undefined" || navigator.onLine !== false;
}

/** The outbox module, or `null` while the engine is not wired. */
function _outbox(): { countDue?(now: number): Promise<number> } | null {
    return StorageContract.DB?._ensureModule?.("Outbox") ?? null;
}

/**
 * Drains, and drains ONCE MORE if something asked while it was running.
 *
 * ⚠️ **The replay is capped at one extra pass, deliberately.** Triggers coincide by nature —
 * a phone waking in coverage fires `online` and `visibilitychange` in the same second — and
 * those have nothing new to push. The case that earns the extra pass is a WRITE landing
 * mid-drain: the running pass read the queue before it existed, so without this it would
 * wait for the next tick.
 *
 * ⚠️ Re-entrance is closed TWICE and neither is redundant: here, and by `pushOutbox`'s own
 * lock, which also covers the callers that never come through this file (the console, the
 * E2E suite, `offline-ui`'s replay button).
 *
 * ⚠️ A press on « send » is not folded into the running pass, which walks past the retry
 * delays: the engine makes it wait for that pass, then tries everything once — and folds a
 * second press into the first.
 *
 * @param cause - What asked. Logged.
 * @returns The tally of the pass asked for; `null` when none ran for this call — paused on a
 *   dead session, folded into the running one, or failed.
 */
export async function requestDrain(cause: DrainCause): Promise<PushReport | null> {
    // The arming pass is the session's first: a new page has no halt to respect, and it is
    // what empties a queue left by a previous one. A manual press is the operator saying the
    // session is back: it goes too.
    if (_authHalted && cause !== "storageReady" && !MANUAL_CAUSES.has(cause)) {
        Log.debug(`[Offline.Drain] "${cause}" ignored — the session must come back first.`);
        return null;
    }
    const isAskedFor = NOW_CAUSES.has(cause);
    if (_running > 0 && !isAskedFor) {
        _again = true;
        return null;
    }
    const report = await _pass(cause, isAskedFor);
    // Whoever settles last answers what came in meanwhile.
    while (_again && _running === 0) await _pass(cause, false);
    return report;
}

/**
 * One pass of the engine, and what it says of the tick.
 *
 * @param cause - What asked. Logged.
 * @param isAskedFor - Whether a person pressed « send »: the retry delays are not waited.
 * @returns The tally, or `null` when the engine failed.
 */
async function _pass(cause: DrainCause, isAskedFor: boolean): Promise<PushReport | null> {
    // A pass of a person may wait behind another: the write that landed since is read by it only
    // if it starts now.
    if (_running === 0) _again = false;
    _running += 1;
    _lastDrainAt = _deps.now();
    Log.debug(`[Offline.Drain] triggered by "${cause}"`);
    try {
        const report = await (isAskedFor ? pushOutboxNow() : pushOutbox());
        // A pass that touched nothing AND walked past nothing proves the queue holds no
        // replayable entry: the tick may stop reading until something says otherwise.
        // ⚠️ `deferred > 0` KEEPS it lit — those entries are waiting for their delay, and
        // the tick is precisely what will come back for them.
        // ⚠️ And so does a capture held for want of a session: a pass that holds every
        // entry makes no request, so both figures are zero while a capture is due. Read
        // as "nothing replayable", it put the tick to sleep on a queue that was not
        // empty — and a session reader announces nothing when the session opens.
        // ⚠️ Same for a capture held for the session that made it: it leaves the day that
        // session is open again, and nothing announces that either.
        _maybeOwed =
            report.attempted > 0 ||
            report.deferred > 0 ||
            report.heldForSession > 0 ||
            report.heldForOwner > 0;
        return report;
    } catch (e) {
        // `pushOutbox` does not throw by contract; a rejection here would be an engine
        // fault, and it must not kill the timer that will retry.
        Log.warn("[Offline.Drain] pass failed:", e);
        return null;
    } finally {
        _running -= 1;
    }
}

/**
 * One tick of the periodic retry.
 *
 * Three gates, cheapest first — the order is the whole point of a background timer on a
 * field device: no network means no reason to touch IndexedDB at all, and a queue with
 * nothing DUE means no reason to drain.
 */
async function _tick(): Promise<void> {
    if (!_online()) return;
    // Cheaper than the queue read below, and it is the whole point of the pause.
    if (_authHalted) return;
    // The cheapest gate of all, and it is INSIDE the timer rather than replacing it: when the
    // last drain left nothing and nothing has been queued since, the tick costs zero I/O.
    if (!_maybeOwed) return;
    const due = await _outbox()?.countDue?.(_deps.now());
    if (!due) return;
    await requestDrain("poll");
}

/**
 * The tick period, from `modules.offline.drain.pollIntervalMs`. The value is a profile's: a
 * text or a `NaN` there would reach `setInterval` as is, and the browser reads either as
 * zero — a tick on every turn of the event loop. Anything but a finite number is the default.
 */
function _pollPeriod(declared: unknown): number {
    if (declared === undefined) return DRAIN_POLL_INTERVAL_MS;
    if (typeof declared === "number" && Number.isFinite(declared)) return declared;
    Log.warn(
        "[Offline.Drain] modules.offline.drain.pollIntervalMs is not a number — default kept."
    );
    return DRAIN_POLL_INTERVAL_MS;
}

function _startTimer(): void {
    if (_timer !== null) return;
    const period = _pollPeriod(_deps.pollIntervalMs);
    if (period <= 0) return;
    const set = _deps.setInterval ?? ((fn: () => void, ms: number) => setInterval(fn, ms));
    _timer = set(() => void _tick(), period);
}

function _stopTimer(): void {
    if (_timer === null) return;
    const clear = _deps.clearInterval ?? ((h: unknown) => clearInterval(h as never));
    clear(_timer);
    _timer = null;
}

/**
 * Reacts to the tab becoming visible or hidden.
 *
 * 🛑 **Hidden STOPS the timer rather than skipping the work.** A tick that returns early
 * still wakes the device — which is what a background timer costs on a phone in a pocket.
 * Stopping it makes `visibilitychange` and the tick ONE mechanism instead of two that talk
 * past each other.
 */
function _handleVisibility(): void {
    if (typeof document === "undefined") return;
    if (document.visibilityState !== "visible") {
        _stopTimer();
        return;
    }
    _startTimer();
    if (!_online()) return;
    if (_deps.now() - _lastDrainAt < MIN_DRAIN_INTERVAL_MS) return;
    void _outbox()
        ?.countDue?.(_deps.now())
        .then((due) => {
            if (due) return requestDrain("visible");
            return undefined;
        });
}

/**
 * Arms the drain: listeners, tick, and a first pass.
 *
 * 🛑 **The call itself IS the "storage initialised" trigger** — one gesture, not two. The
 * lifecycle arms right after `StorageContract._markReady()`, so this first pass is by
 * construction later than the moment IndexedDB opened, and it is what empties a queue left
 * by a previous session without waiting for a network transition that may never come (the
 * device may well have been online the whole time).
 *
 * Idempotent: a second call replaces the injected collaborators without stacking listeners.
 *
 * @param deps - Test seams and `pollIntervalMs`. Production passes nothing.
 */
export function armOutboxDrain(deps: DrainTriggerDeps = {}): void {
    _deps = { now: deps.now ?? (() => Date.now()), ...deps };
    if (_armed) return;
    _armed = true;
    if (typeof window !== "undefined") {
        _onOnline = () => void requestDrain("online");
        window.addEventListener("online", _onOnline);
    }
    if (typeof document !== "undefined") {
        _onVisibility = _handleVisibility;
        document.addEventListener("visibilitychange", _onVisibility);
        // The core announces its own enqueues (`local-edit-api.ts`); hearing one is what
        // re-lights the tick without a read.
        _onQueued = () => {
            _maybeOwed = true;
        };
        document.addEventListener("geoleaf:offline:outbox-queued", _onQueued);
        // Every completed pass says whether it stopped on a dead session — including the
        // passes this module did not start.
        _onDrained = (event: Event) => {
            const detail = (event as CustomEvent<{ haltedBy?: string | null }>).detail;
            _authHalted = detail?.haltedBy === "authRequired";
        };
        document.addEventListener("geoleaf:offline:outbox-drained", _onDrained);
        // Entries requeued out of quarantine are owed again, and requeueing is asking to send:
        // without this pass, a requeue on a calm queue sent nothing before the next trigger.
        // A `discarded` exit leaves nothing to send.
        _onQuarantineExited = (event: Event) => {
            const detail = (event as CustomEvent<{ exit?: string }>).detail;
            if (detail?.exit !== "requeued") return;
            _maybeOwed = true;
            void requestDrain("requeue");
        };
        document.addEventListener("geoleaf:offline:quarantine-exited", _onQuarantineExited);
    }
    if (typeof document === "undefined" || document.visibilityState === "visible") _startTimer();
    void requestDrain("storageReady");
}

/** Releases everything `armOutboxDrain` took. Idempotent. */
export function disarmOutboxDrain(): void {
    if (_onOnline && typeof window !== "undefined") {
        window.removeEventListener("online", _onOnline);
    }
    if (typeof document !== "undefined") {
        if (_onVisibility) document.removeEventListener("visibilitychange", _onVisibility);
        if (_onQueued) document.removeEventListener("geoleaf:offline:outbox-queued", _onQueued);
        if (_onDrained) document.removeEventListener("geoleaf:offline:outbox-drained", _onDrained);
        if (_onQuarantineExited) {
            document.removeEventListener("geoleaf:offline:quarantine-exited", _onQuarantineExited);
        }
    }
    _onOnline = null;
    _onVisibility = null;
    _onQueued = null;
    _onDrained = null;
    _onQuarantineExited = null;
    _maybeOwed = true;
    _authHalted = false;
    _stopTimer();
    _armed = false;
    _lastDrainAt = 0;
    _again = false;
}
