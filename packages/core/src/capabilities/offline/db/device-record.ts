/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Device records — what the store holds that no source ever served.
 *
 * 🛑 WHY A RECORD MUST SAY WHERE IT COMES FROM. An edit of an entity shown from the layer's own
 * source, never pulled, is stored under the server identity its key names. Nothing told it apart
 * from a pulled row, and the device-first read took it for the cache of a pull: the store was
 * served in place of the source, and the rest of the layer left the map at the next load. The
 * mark (`FeatureRecord.device`) is set by the edit that creates the record, kept through its
 * later edits and its send, and gone when a pull — or a host filling the store — rewrites it.
 *
 * A record without the mark reads as before: whatever a host put in the store, with or without a
 * `sourceKey`, stays the cache it always was.
 *
 * @version 1.0.0
 */

import type { FeatureRecord } from "../../../contracts/sync.contract.js";
import { belongsToActiveProfile, coreActiveProfileId } from "../config-seam.js";
import { activeSourceKey, fromActiveSource } from "../pull/source-key.js";

/** The mark a record carries — see `FeatureRecord.device`. */
type DeviceMark = NonNullable<FeatureRecord["device"]>;

/**
 * The mark an edit leaves on the record it writes.
 *
 * @param layerId - The edited layer.
 * @param current - The record already held under the resolved key, if any.
 * @returns The mark, or `undefined` over a row this layer's source or a host served: editing the
 *   cache does not make it the device's.
 */
export function editedMark(
    layerId: string,
    current: FeatureRecord | undefined
): DeviceMark | undefined {
    if (
        current &&
        !current.device &&
        (current.sourceKey === undefined || fromActiveSource(current, activeSourceKey(layerId)))
    ) {
        return undefined;
    }
    const profileId = coreActiveProfileId();
    return {
        accepted: current?.device?.accepted ?? false,
        ...(profileId !== null ? { profileId } : {}),
    };
}

/**
 * The mark of a record whose write the server has just accepted.
 *
 * A record that knew no server identity when it was sent is a creation made here, marked or not:
 * one queued before the mark existed gets it now.
 *
 * @param latest - The record as the store holds it now.
 * @param sent - The record the request was built from.
 * @param profileId - The profile the accepted entry was captured under.
 * @returns The member to spread over the record: `device`, or nothing for a row a source served.
 */
export function acceptedMark(
    latest: FeatureRecord,
    sent: FeatureRecord,
    profileId: string | undefined
): Pick<FeatureRecord, "device"> {
    if (latest.device) return { device: { ...latest.device, accepted: true } };
    if (sent.serverId !== null) return {};
    return { device: { accepted: true, ...(profileId !== undefined ? { profileId } : {}) } };
}

/**
 * What an accepted deletion leaves of a record no source served: the trace that keeps the
 * layer's source from drawing the entity again. A complete pull sweeps it, like any
 * synchronised record the source no longer serves.
 *
 * @param record - The deleted record.
 * @returns The trace to store, or `null` when the record goes: a pulled layer reads its store,
 *   where the entity is simply no longer there.
 */
export function deletionTrace(record: FeatureRecord): FeatureRecord | null {
    if (!record.device) return null;
    return {
        ...record,
        syncState: "synced",
        device: { ...record.device, accepted: true, deleted: true },
    };
}

/**
 * Whether these records hold the cache of a pull, or of a host — an entity a source served,
 * edited here or not.
 *
 * @param records - One layer's records.
 * @returns `false` when the device alone wrote them all.
 */
export function holdsServedRows(records: readonly FeatureRecord[]): boolean {
    return records.some((r) => !r.device && (r.syncState === "synced" || r.serverId != null));
}

/**
 * The keys of what the device sent and no source served, to put back over the layer's source.
 *
 * Unsent work is not listed: the queue names it, and the restore reads the queue. Another
 * profile's is not either — its layer merely shares the id.
 *
 * @param records - One layer's records.
 * @returns The `localId` of each.
 */
export function sentFromHere(records: readonly FeatureRecord[]): string[] {
    return records
        .filter(
            (r) =>
                r.syncState === "synced" &&
                r.device?.accepted === true &&
                belongsToActiveProfile(r.device)
        )
        .map((r) => String(r.localId));
}
