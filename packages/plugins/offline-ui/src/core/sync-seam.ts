/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier — MIT License
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description Runtime seam to the POI offline sync handler (S14 Phase B).
 *
 * Before B2 the offline `sync-manager` imported addpoi's `POISyncHandler` through a
 * build-time Rollup path rewrite (`../poi/sync-handler.js` → plugin-addpoi). That coupling
 * cannot survive the engine moving in-core (B3, `no-plugin-in-core`). Instead, addpoi now
 * **registers** its handler on the in-core `GeoLeaf.Sync` seam
 * (`registerHandler("poi", POISyncHandler)`), and consumers read it back here at call time.
 *
 * 🛑 **The handler's shape is NO LONGER declared here.** It was, and its core
 * twin (`kernel/shared/sync-handler-seam.ts`) declared it too: two declarations
 * of one contract, which **lied in concert** about
 * `restoreBackup(backupId: string)` while `sync_backups` is an `autoIncrement`
 * store. The typecheck came out green on both sides for a call that never found
 * anything — the duplicate's own failure mode: the two copies do not diverge
 * loudly, they agree and go wrong together.
 *
 * ⚠️ **The account above correctly describes the 02/08 state and is not
 * rewritten** — that is what gives it its value. But its subject no longer
 * exists: `restoreBackup` and the `sync_backups` store are removed, with the
 * whole backup chain.
 *
 * The import is `type`-only, through the published subpath with no `import`
 * condition: it is **erased at build**, this package gains no runtime dependency
 * on the core, and the bundle does not move.
 */
import type { SyncHandler } from "@geoleaf/core/contracts/sync.contract.js";
import { tLabel as t } from "@geoleaf/host-runtime";
import { StorageContract } from "../shared/storage-contract.js";

interface GeoLeafSyncGlobal {
    GeoLeaf?: { Sync?: { getHandler?(id: string): SyncHandler | undefined } };
}

/**
 * The core's own queue, read and sent through its facade.
 *
 * 🛑 **THE TAB REFUSED TO SEND WHAT IT COUNTED.** The only handler ever registered comes from
 * the editor plugin, which loads on demand: after a reload, the Export tab counted the captures
 * and said « synchronisation module unavailable », its button grey, until someone opened the
 * editor. Nothing here needs that plugin — the queue and the send are the core's.
 */
const CORE_HANDLER: SyncHandler = {
    async getSyncSummary() {
        const entries = (await StorageContract.DB?.listPendingEdits()) ?? [];
        const of = (kind: string): number => entries.filter((e) => e.kind === kind).length;
        return {
            total: entries.length,
            add: of("create"),
            update: of("update"),
            delete: of("delete"),
        };
    },
    async processSyncQueue() {
        const report = await StorageContract.sendNow();
        // No pass ran: said as such — a tally of zeros would read as « everything is sent ».
        if (!report) throw new Error(t("storage.sync.unavailable"));
        return { synced: report.pushed, failed: report.failed, skipped: report.deferred ?? 0 };
    },
};

/**
 * Runtime accessor for the POI offline sync handler, whichever plugin registered it.
 *
 * ⚠️ It named one registrant until the 19/08/2026, and that plugin is gone while the seam
 * still has a registrant. The seam is keyed by handler id precisely so it never needs to
 * know: documenting it by its current filler is what made it look dead.
 *
 * @returns the handler a plugin registered; without one, the core's own queue; `undefined` when
 *   the storage engine is not there to hold a queue.
 */
export function getPoiSyncHandler(): SyncHandler | undefined {
    const g = globalThis as unknown as GeoLeafSyncGlobal;
    const registered = g.GeoLeaf?.Sync?.getHandler?.("poi");
    return registered ?? (StorageContract.isAvailable() ? CORE_HANDLER : undefined);
}
