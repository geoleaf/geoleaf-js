/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Offline — what one drain pass of the outbox counts.
 * The counters a pass fills entry by entry, the line it leaves in the log, and the report it
 * hands back. The pass itself — what is sent, held or deferred — is `push-engine.ts`.
 */

import { Log } from "../../../utils/log/index.js";
import { getCountLabel } from "../../../utils/i18n/i18n.js";
import { notifyPrimitive } from "../../../utils/notify/notify.primitive.js";

/** What a drain pass counts. Filled entry by entry, never derived from a filter's length. */
export interface DrainTally {
    attempted: number;
    pushed: number;
    failed: number;
    alreadyPresent: number;
    conflicts: number;
    /** Conflicts whose settling replaced a version the server held. At most `conflicts`. */
    replaced: number;
    /** Set by a dead session: the only failure that stops the pass. */
    haltedBy: "authRequired" | null;
    /** Captures walked past: for want of a session, or for the session that made them. */
    held: { session: number; owner: number };
}

/** The counters of a pass that has touched nothing yet. */
export function newDrainTally(): DrainTally {
    return {
        attempted: 0,
        pushed: 0,
        failed: 0,
        alreadyPresent: 0,
        conflicts: 0,
        replaced: 0,
        haltedBy: null,
        held: { session: 0, owner: 0 },
    };
}

/** The part of the pass's log line that says what was held, empty when nothing was. */
function _heldClause(held: { session: number; owner: number }): string {
    return (
        (held.session > 0 ? `, ${held.session} held for want of a session` : "") +
        (held.owner > 0 ? `, ${held.owner} held for the session that made them` : "")
    );
}

/**
 * Says in the log what a pass did — and, halted, how many entries it never reached.
 *
 * @param tally - The counters of the pass.
 * @param deferred - Entries whose delay had not elapsed.
 * @param due - Entries the pass was to walk.
 */
export function logDrain(tally: DrainTally, deferred: number, due: number): void {
    const { pushed, failed, conflicts, haltedBy, attempted, held } = tally;
    Log.info(
        `[Offline.Push] ${pushed} pushed, ${failed} to retry, ${conflicts} conflict(s) settled` +
            (deferred > 0 ? `, ${deferred} deferred` : "") +
            _heldClause(held) +
            (haltedBy
                ? `, HALTED (${haltedBy}) — ${due - attempted - held.session - held.owner} not attempted.`
                : ".")
    );
}

/**
 * Tells the person that their writes replaced versions changed elsewhere since the capture.
 *
 * One notice per pass, with the count: a day of captures sent at once may settle dozens of
 * conflicts. Through the kernel primitive and not the sync strip, which hides itself precisely
 * when everything has been sent, and which a profile may turn off.
 *
 * It does not say the replaced version was kept: it is not when the server refused the re-read,
 * and no screen of the core opens the archive.
 *
 * @param tally - The counters of the pass.
 */
export function notifyReplaced({ replaced }: DrainTally): void {
    if (replaced === 0) return;
    notifyPrimitive.notify(
        getCountLabel("toast.sync.replaced", replaced, String(replaced)),
        "warning"
    );
}

/**
 * The report of a completed pass, as `pushOutbox()` hands it back.
 *
 * @param tally - The counters of the pass.
 * @param deferred - Entries whose delay had not elapsed.
 */
export function drainReport(tally: DrainTally, deferred: number) {
    return {
        attempted: tally.attempted,
        haltedBy: tally.haltedBy,
        heldForSession: tally.held.session,
        heldForOwner: tally.held.owner,
        deferred,
        pushed: tally.pushed,
        failed: tally.failed,
        alreadyPresent: tally.alreadyPresent,
        conflicts: tally.conflicts,
        refused: null,
    };
}
