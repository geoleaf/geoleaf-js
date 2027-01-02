/*!
 * @geoleaf-plugins/editor — Storage façade seam
 * © 2026 Mattieu Pottier — MIT License
 *
 * Single reader of `globalThis.GeoLeaf.Storage` for the persistence layer.
 *
 * ⚠️ The late binding is deliberate, not an accident to be tidied away. The
 * editor must build and run without `@geoleaf-plugins/offline-ui` installed: a
 * static import would make an optional plugin a hard dependency and pull it into
 * the bundle. So the façade is resolved at CALL time and every consumer copes
 * with `null`. PLUGINS S4 merged the two identical readers that had grown in
 * `storage-queue-adapter` and `editor-sync-replay`; it did NOT dissolve the seam.
 * https://geoleaf.dev
 */

/**
 * Access to the database sub-modules — the `outbox` is read by the pending modal.
 *
 * 🛑 **`StorageQueueDb` WAS REMOVED HERE, and its death dated back a while.** It
 * declared the v3 queue's four `sync_queue` methods — `addToSyncQueue`,
 * `getPendingSyncQueue`, `updateSyncQueueStatus`, `removeSyncQueueEntry` — plus
 * a comment explaining why the queue carried TWO payload slots (`poiData` for
 * `addpoi`, `payload` for the editor). That sharing vanished when the editor
 * moved to `applyEdit`: the four declarations had **no caller left**, and
 * `storageDb()`'s only consumer reads only `_ensureModule`.
 *
 * ⚠️ **Two apparent "callers" remained — they were PROSE, not code** (the
 * header of `storage-queue-adapter.ts` and a comment in
 * `editor-sync-replay.ts`). A grep that does not distinguish the two counts a
 * dead surface as live; that is what made these four lines survive a sprint
 * closure.
 */
export interface OutboxAccess {
    _ensureModule?: (name: string) => {
        list?: () => Promise<OutboxRow[]>;
        /** `Features` only: one stored entity, by the key the core holds it under. */
        get?: (layerId: string, localId: string) => Promise<StoredEntity | null>;
    } | null;
    /**
     * The never-pushed captures, all non-`synced` states together (`pending`,
     * `inFlight`, `failed`, `quarantined`).
     *
     * ⚠️ **It is the source `addpoi` used for `getSyncSummary`, and the
     * editor's handler must read THE SAME.** It is not interchangeable with a
     * filtered `_ensureModule("Outbox").list()`: the core **discards** any
     * entry without `layerId` or `localId` there, and it joins the `features`
     * store. Counting from another side would make `offline-ui`'s sync button
     * diverge from one total to the other with no gate seeing it.
     */
    listPendingEdits?: () => Promise<PendingEdit[]>;
}

/** A stored entity, reduced to what the image reconciliation reads from it. */
export interface StoredEntity {
    /**
     * The identity the server gave the entity, once pushed — the one a layer read back from
     * the device holds it under. `null` or absent before the push.
     */
    serverId?: string | number | null;
    feature?: { properties?: Record<string, unknown> | null } | null;
}

/** A pending capture, as `listPendingEdits` returns it. */
export interface PendingEdit {
    entryId: string;
    kind: string;
    layerId: string;
    localId: string;
    state: string;
    createdAt: number;
    feature: unknown;
    /** Waits for the session of the person who made it, somebody else holding the open one. */
    heldForOwner?: true;
}

/** An `outbox` entry, reduced to what the pending modal reads from it. */
export interface OutboxRow {
    id: string;
    kind: string;
    layerId: string;
    localId: string;
    state?: string;
    createdAt?: number;
    /**
     * Why the entry was set aside — a `QuarantineReason` of the core's contract.
     *
     * ⚠️ Typed `string` and not a union, for the reason every shape here is structural:
     * `INV-NS` forbids importing the core, so a union copied here would be a second list of
     * motives, free to fall behind the one `contracts/sync.contract.ts` declares. The modal
     * maps what it knows and shows nothing for the rest.
     */
    quarantine?: string;
    /** Attempts already spent — `undefined` on an engine that predates the counter. */
    attempts?: number;
}

/** What a pass of the core's drain did. */
interface StoragePushReport {
    attempted: number;
    pushed: number;
    failed: number;
    conflicts: number;
    refused: string | null;
    /**
     * Entries the drain walked past — their retry delay had not elapsed.
     *
     * ⚠️ Optional because this seam is STRUCTURAL (INV-NS forbids importing the
     * core): an older core simply does not carry it, and reading `undefined` as
     * "none" is right. It is declared because the plugin now READS it — until then
     * it reported `skipped: 0` on a drain that had skipped.
     */
    deferred?: number;
    /** What stopped the drain before the end of the queue, or `null`. */
    haltedBy?: string | null;
}

/** The core's write cycle, the queue's only writer. */
export interface StorageWriteFacade {
    /**
     * The choices of a dropdown declared by URL, kept on the device — `null` when nothing can
     * answer. Core ≥ 3.10.0; absent before, and the dropdown then fetches itself.
     */
    resolveOptions?(url: string): Promise<Array<{ value: string; label: string }> | null>;
    /**
     * Does the layer grant this operation?
     *
     * 🛑 **SYNCHRONOUS, and available WITHOUT the offline engine.** The
     * permission is read from the profile, not IndexedDB, and `GeoLeaf.Storage`
     * self-mounts at boot (`globals.storage.ts`): the predicate therefore
     * answers even in `persistence.mode: "online"`, where this plugin runs
     * without `offline-ui`. That was the condition for the guard to cover the
     * CONNECTED path, the only one carrying the hole.
     *
     * ⚠️ Optional in this interface because **everything** is here: this plugin
     * redeclares the global surface it expects (INV-NS forbids it to import the
     * core's sources). This member's absence is therefore not a permission —
     * see `permission-gate.ts`, which REFUSES when it cannot query.
     */
    mayEdit?(layerId: string, kind: "create" | "update" | "delete"): boolean;
    /**
     * Can this device HOLD a write to that layer and send it later?
     *
     * 🛑 **THE PREDICATE THAT MAKES ONE WRITE PATH SAFE.** Routing every edit to the outbox
     * "because the engine is loaded" condemns any layer the core's drain cannot push — no
     * `write` block on the layer means an immediate quarantine on every capture. Asking
     * first is what turns "a single write path" from a slogan into a property.
     *
     * ⚠️ Optional for the same reason as {@link mayEdit}: this plugin redeclares the global
     * surface it expects. Its ABSENCE means "no queue here" — an older core, or the offline
     * capability simply not enabled — and the caller must then use its own online path.
     */
    canQueueWrites?(layerId: string): boolean;
    /**
     * Why the address the layer declares for its writes is refused, or `null`.
     *
     * A capture on such a layer is held, then set aside when the core sends: the form asks
     * when the layer is chosen. ⚠️ Optional — a core older than this member cannot be asked,
     * and its absence means "nothing to say".
     */
    getWriteAddressRefusal?(layerId: string): string | null;
    /**
     * Asks the core to drain the outbox now — after a write, in practice.
     *
     * ⚠️ Underscored because it is a LIFECYCLE handle, not an integrator's API: the core
     * decides when to drain, and this only says "something just landed". Fire-and-forget by
     * contract — awaiting it would tie a form's closing to the network. The exception is the
     * cause `"button"`, a person's press: everything owed is tried, retry delays included, and
     * the promise gives the tally. An older core gives nothing.
     */
    _requestOutboxDrain?(cause: string): Promise<StoragePushReport | null> | undefined;
    /**
     * The queue as the core counts it. `kept`: the captures of a layer without a server, which
     * wait for nothing — absent when there are none, or on an older core.
     */
    getSyncStatus?(): Promise<{ kept?: number }>;
    /**
     * Quarantine exits — `capabilities/offline/write/quarantine-api.ts`.
     *
     * ⚠️ Optional like everything on this interface: the plugin redeclares the global surface
     * it expects, and their ABSENCE means an older core. The window then offers no quarantine
     * gesture rather than one that silently does nothing.
     */
    requeueAll?(reason?: string): Promise<{ ok: boolean; requeued: number; skipped: number }>;
    /**
     * Destroys one entry set aside, or held for another person's session, on explicit confirmation.
     *
     * ⚠️ `confirmedLocalId` is the guarantee, not a formality: the core demands a value the
     * caller only knows by having LISTED the entry, so that it is structurally true the
     * capture was enumerated before being lost.
     */
    discardQuarantined?(id: string, confirmedLocalId: string): Promise<{ ok: boolean }>;
    /**
     * Which motives an operator's gesture can lift.
     *
     * 🛑 **READ, never known here.** The rule has one author — the core — and a copy on this
     * side could diverge unfalsifiably, `INV-NS` making it impossible to confront.
     */
    requeueableReasons?(): readonly string[];
    applyEdit?(input: {
        layerId: string;
        kind: "create" | "update" | "delete";
        localId?: string;
        feature?: unknown;
        /**
         * ⚠️ `localId` IS IN THE REPORT, and nothing read it until 04/09/2026. The core mints it for
         * a create, and it is the only handle a later edit has on an entity that has no
         * server identity yet — which is exactly what a photo's reconciliation needs.
         */
    }): Promise<{ entryId: string | null; localId?: string; refused: string | null }>;
    pushOutbox?(): Promise<StoragePushReport>;
}

const _g = globalThis as unknown as {
    GeoLeaf?: {
        Storage?: {
            DB?: OutboxAccess;
        } & StorageWriteFacade;
        Config?: { getActiveProfile?: () => { id?: string } | null };
    };
};

/** Resolves the Storage DB façade at call time, or null when unavailable. */
export function storageDb(): OutboxAccess | null {
    return _g?.GeoLeaf?.Storage?.DB ?? null;
}

/**
 * Reads the entity the device holds, by the key the core stores it under.
 *
 * ⚠️ Through the `Features` module and not `listPendingEdits`: that list only knows the
 * entities an edit is still waiting on, and a photo can be uploaded long after its entity was
 * pushed. The record keeps its key across the push — the server identity is written onto it,
 * it is not moved — so the `localId` an image was bound with reads it before and after.
 *
 * @param layerId - Layer the entity belongs to.
 * @param localId - The key the core minted or resolved for it (`loc:…`, `srv:…`).
 * @returns the stored entity, or `null` when it is gone or the store cannot be read.
 */
export async function readStoredEntity(
    layerId: string,
    localId: string
): Promise<StoredEntity | null> {
    const features = storageDb()?._ensureModule?.("Features");
    if (!features?.get) return null;
    return (await features.get(layerId, localId)) ?? null;
}

/**
 * Resolves the Storage write façade at call time, or null when unavailable.
 *
 * ⚠️ Distinct from {@link storageDb}: that one returns the DATABASE, this one
 * the write cycle. The editor used to write the queue through the database; it
 * now goes through the cycle, the only place holding entity + entry atomicity,
 * coalescing and the editability invariant.
 */
export function storageFacade(): StorageWriteFacade | null {
    return _g?.GeoLeaf?.Storage ?? null;
}
