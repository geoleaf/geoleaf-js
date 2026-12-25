/*!
 * GeoLeaf Core (offline capability) — One drain at a time
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The lock of the outbox drain: in this page, and across the tabs of one origin.
 *
 * The engine (`push-engine.ts`) says what a pass does; this file says when it may start, and what
 * a caller gets while one runs. Its only caller is the engine: a second one would open the second
 * drain this file exists to forbid.
 */

import type { PushReport } from "./push-engine.js";

/** One pass over the queue; told whether a person asked, hence whether the delays are waited. */
type Pass = (isAskedFor: boolean) => Promise<PushReport>;

/**
 * The drain in flight, or `null` when none runs.
 *
 * 🛑 **THE LOCK LIVES HERE AND NOT IN THE CALLER, BECAUSE THIS IS WHERE EVERYONE
 * ARRIVES.** The editor plugin kept a `_flushing` module flag on its own side and said
 * so itself: it "only guards what goes through here". Three paths do not go through
 * there — the console, the E2E suite and `offline-ui`'s replay button — and all three
 * reach `Storage.pushOutbox()` directly. A lock in front of one door guards one door.
 *
 * ⚠️ **What it protects is the REPLAY BUDGET AND THE TALLY, not integrity.** Two
 * concurrent drains both read the queue before either writes `inFlight`, so two
 * requests leave — and the second earns a 409 on `local_id`, which
 * `settleAlreadyPresent` resolves: no duplicate row is created. What is lost without
 * the lock is `attempts` spent twice (a capture quarantined in half the drains it was
 * owed), `nextAttemptAt` written twice, a tally describing neither pass, and the
 * pre-drain steps run twice. Nobody should relax this on the grounds that `local_id`
 * makes duplicates impossible: that is true, and beside the point.
 */
let _draining: Promise<PushReport> | null = null;
/** Whether the drain in flight is one a person asked for ({@link drainNow}). */
let _isAskedFor = false;

/**
 * Name of the Web Lock that serialises drains across the tabs of one origin.
 *
 * ⚠️ No `geoleaf:` prefix: that prefix names an event in this codebase, and the event map
 * reads every such literal as one.
 */
const DRAIN_LOCK = "geoleaf-outbox-drain";

/**
 * Runs one drain under the cross-tab lock, when the browser provides one.
 *
 * 🛑 **`_draining` guards ONE JavaScript context.** Two tabs share the database, not that
 * variable: both read the queue before either writes `inFlight`, so the same capture left
 * twice — resolved by the 409 on `local_id`, but spending its replay budget twice. The Web
 * Lock makes the second tab WAIT for the first, then read a queue the first has settled;
 * waiting rather than `ifAvailable`, so that no pass is lost.
 *
 * ⚠️ Without `navigator.locks` (Node, older engines) the drain runs as before: the age of
 * `inFlightAt` remains the only guard between contexts.
 *
 * @param run - The drain.
 * @returns What the drain returned.
 */
async function _underDrainLock<R>(run: () => Promise<R>): Promise<R> {
    const locks = (globalThis as { navigator?: { locks?: LockManager } }).navigator?.locks;
    if (typeof locks?.request !== "function") return run();
    return await locks.request(DRAIN_LOCK, run);
}

/**
 * Starts a drain and holds the lock until it settles, a rejection included.
 *
 * @param pass - The pass.
 * @param isAskedFor - Whether a person asked.
 */
async function _start(pass: Pass, isAskedFor: boolean): Promise<PushReport> {
    _isAskedFor = isAskedFor;
    const running = _underDrainLock(() => pass(isAskedFor));
    _draining = running;
    try {
        return await running;
    } finally {
        _draining = null;
    }
}

/**
 * Whether a pass runs in this page: an entry on the wire is then being sent, and not one a
 * reload cut short.
 */
export function isDraining(): boolean {
    return _draining !== null;
}

/**
 * Runs a pass, or joins the one that runs.
 *
 * A concurrent caller gets the RUNNING promise, never a sentinel. The return type is the tally,
 * it is published through `Storage.pushOutbox()`, and its consumers — `offline-ui`'s replay
 * button among them — read it with no null check. Widening the type to say "refused, a drain is
 * already running" would force every consumer to learn a case none of them has asked to tell
 * apart.
 *
 * @param pass - The pass.
 * @returns What the pass returned.
 */
export async function joinDrain(pass: Pass): Promise<PushReport> {
    return _draining ?? _start(pass, false);
}

/**
 * Runs a pass a person asked for: after the ordinary one that runs, or as the one already asked
 * for — a double press is one pass.
 *
 * @param pass - The pass.
 * @returns What the pass returned.
 */
export async function drainNow(pass: Pass): Promise<PushReport> {
    while (_draining) {
        if (_isAskedFor) return _draining;
        // Its outcome belongs to whoever asked for it; here, only its end matters.
        await _draining.catch(() => undefined);
    }
    return _start(pass, true);
}
