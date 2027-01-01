/*!
 * GeoLeaf Core (offline capability) — Sync status
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The facts about the write queue, read once, in one place.
 *
 * 🛑 **THIS FILE EXISTS BECAUSE "WHAT IS STILL OWED" WAS ABOUT TO GET A FOURTH ANSWER.**
 * Three already existed: the sync strip's own private read (`ui/sync-banner.ts`), the
 * editor's `getSyncSummary()` — whose seam states outright that counting differently makes
 * the totals diverge — and `offline-ui`'s Export tab, which renders that summary broken down
 * by verb. A fourth was due the moment a second surface had to show the same numbers, and a
 * plugin cannot reach the strip's read: `@geoleaf/core` is externalised by a regex matching
 * the bare specifier only, so a deep import would be bundled as a COPY, with a
 * `StorageContract` singleton nothing in the plugin's graph ever initialises.
 *
 * So the read moves here and is published once, through the facade. Both surfaces call it;
 * neither owns it.
 *
 * ⚠️ **In the deferred chunk, and not in the boot graph.** It reads the outbox, so it belongs
 * where the outbox does — the facade holds a handle, exactly as it does for the drain.
 */

import { Log } from "../../../utils/log/index.js";
import { StorageContract } from "../../../kernel/shared/index.js";
import { isDraining } from "./drain-lock.js";
import { LAST_SYNC_PREFERENCE } from "./push-engine.js";
import {
    belongsToActiveProfile,
    coreProfileLayerConfig,
    declaredWriteBlock,
} from "../config-seam.js";
import type { SyncStatus } from "../../../contracts/sync.contract.js";

/**
 * States that mean "still owed to the server" — the same set the drain replays.
 *
 * ⚠️ `quarantined` is deliberately NOT here: an entry set aside is no longer owed, it is
 * blocked, and folding the two would make a drain look like it had nothing to do while
 * captures sat unsent under a named motive.
 */
const OWED = new Set(["pending", "failed", "inFlight"]);

/** What this read needs of a queue entry. */
interface QueueRow {
    state: string;
    layerId?: string;
    quarantine?: string;
    quarantineStatus?: number | null;
    nextAttemptAt?: number | null;
    profileId?: string;
}

/**
 * Whether the active profile knows this layer and gives it no server: its captures have nowhere
 * to go, and never had. A layer whose address is refused, or which left the profile, is another
 * matter — there, something is wrong.
 */
function _hasNoServer(layerId: string | undefined): boolean {
    const layer = coreProfileLayerConfig(layerId ?? "");
    if (!layer) return false;
    return !declaredWriteBlock(layer)?.endpoint;
}

/**
 * Whether an owed entry waits for the end of a delay: that of its next attempt, or — on the wire
 * while no pass runs here — the one after which a send cut by a reload is taken back.
 */
function _isWaiting(entry: QueueRow, now: number): boolean {
    if (entry.state === "inFlight") return !isDraining();
    return (entry.nextAttemptAt ?? 0) > now;
}

/** The queue, sorted by what each entry is waiting for. */
function _tally(entries: readonly QueueRow[], now: number) {
    const tally = {
        owed: 0,
        refused: 0,
        deferred: 0,
        quarantined: 0,
        kept: 0,
        awaitingSession: 0,
    };
    for (const entry of entries) {
        // The bar says what can leave from HERE: another profile's capture waits for its
        // own profile, and counting it would show a debt no pass of this page will pay.
        if (!belongsToActiveProfile(entry)) continue;
        if (OWED.has(entry.state)) {
            // Said kept at once: counted as owed until a pass sets it aside, it read
            // « 1 pending », then « nothing pending », with nothing sent in between.
            if (_hasNoServer(entry.layerId)) {
                tally.kept += 1;
                continue;
            }
            tally.owed += 1;
            if (entry.state === "failed" && typeof entry.quarantineStatus === "number") {
                tally.refused += 1;
            }
            if (_isWaiting(entry, now)) tally.deferred += 1;
        } else if (entry.state === "quarantined") {
            if (entry.quarantine === "layerNoLongerWritable" && _hasNoServer(entry.layerId)) {
                tally.kept += 1;
                continue;
            }
            tally.quarantined += 1;
            if (entry.quarantine === "authRequired") tally.awaitingSession += 1;
        }
    }
    return tally;
}

/** The outbox module, or `null` while the engine is not wired. */
function _outbox(): {
    list?(): Promise<QueueRow[]>;
} | null {
    return StorageContract.DB?._ensureModule?.("Outbox") ?? null;
}

/**
 * The last instant the server accepted something, or `null`.
 *
 * ⚠️ Goes through `_ensureModule("Preferences")` and NOT `DB.getPreference()`, which THROWS
 * when the module is absent. A status read that can throw is a status read every caller has
 * to wrap, and one of them will forget.
 */
async function _lastSyncAt(): Promise<number | null> {
    const prefs = StorageContract.DB?._ensureModule?.("Preferences");
    const value = await prefs?.getPreference?.(LAST_SYNC_PREFERENCE, null);
    return typeof value === "number" ? value : null;
}

/**
 * Reads the queue and says what it owes.
 *
 * Never throws, and never invents: with no engine wired it answers zeros and `null`, which
 * is what "there is no queue here" looks like — the caller then shows "nothing owed", which
 * is true. A queue that is there but cannot be read answers the same zeros with `unread: true`:
 * the caller must not show them as counts.
 *
 * @returns The state of the queue, read in one pass.
 * @example
 * const s = await GeoLeaf?.Storage?.getSyncStatus?.();
 * if (s && s.owed > 0 && !s.online) console.warn(`${s.owed} écriture(s) en attente de réseau`);
 */
export async function readSyncStatus(): Promise<SyncStatus> {
    return (await readSyncStatusForStrip()).status;
}

/**
 * {@link readSyncStatus}, plus two facts for the strip alone, from the SAME read of the queue:
 * how many entries of the active profile were set aside for a dead session (`authRequired`), and
 * whether everything owed is waiting for the end of its retry delay.
 *
 * ⚠️ **The count is not in {@link SyncStatus}, on purpose**: that is a published shape, and the
 * count serves the sync strip alone. After a 401 nothing is OWED any more — the capture is set
 * aside — so the strip's "send" went grey on the one situation where pressing it, once signed
 * back in, is the remedy: it requeues these, and the requeue asks for a pass.
 *
 * Never throws: a read that fails says so (`status.unread`), like {@link readSyncStatus}.
 *
 * @returns The status, the entries awaiting a session, and whether a retry is scheduled.
 * @example
 * const { status, awaitingSession, retryScheduled } = await readSyncStatusForStrip();
 */
export async function readSyncStatusForStrip(): Promise<{
    status: SyncStatus;
    awaitingSession: number;
    retryScheduled: boolean;
}> {
    const online = typeof navigator === "undefined" || navigator.onLine !== false;
    try {
        const entries = (await _outbox()?.list?.()) ?? [];
        const { owed, refused, deferred, quarantined, kept, awaitingSession } = _tally(
            entries,
            Date.now()
        );
        return {
            status: {
                online,
                owed,
                quarantined,
                lastSyncAt: await _lastSyncAt(),
                ...(kept > 0 ? { kept } : {}),
                ...(refused > 0 ? { refused } : {}),
            },
            awaitingSession,
            retryScheduled: owed > 0 && deferred === owed,
        };
    } catch (e) {
        // A status read that throws takes its caller with it, so this one answers — and marks
        // the answer: bare zeros read as "nothing pending" while captures may be waiting.
        Log.warn("[Offline.SyncStatus] read failed:", e);
        return {
            status: { online, owed: 0, quarantined: 0, lastSyncAt: null, unread: true },
            awaitingSession: 0,
            retryScheduled: false,
        };
    }
}
