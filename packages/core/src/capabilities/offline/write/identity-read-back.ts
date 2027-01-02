/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Offline — reading back the server identity of an entity already created.
 *
 * The drain calls it when the server answers that it holds the entity, without saying under
 * which identity.
 *
 * @version 1.0.0
 */

import { Log } from "../../../utils/log/index.js";
import { fetchBounded } from "../../../utils/general/fetch-bounded.js";
import { asObject } from "../../../utils/general/type-guards.js";
import { valueText } from "../../../utils/general/value-text.js";
import type { FeatureRecord, WriteAuth } from "../../../contracts/sync.contract.js";
import { filteredUrl } from "./write-address.js";
import { authMark, type MarkedRequestInit } from "./write-auth-mark.js";

/** Property carrying the client identity on the wire. Shared with the backend schema. */
export const CLIENT_ID_PROPERTY = "local_id";

/** Where a layer's edits are written, as far as the read-back needs it. */
interface ReadBackTarget {
    readonly endpoint: string;
    readonly auth: WriteAuth | null;
}

/**
 * Asks the server for the row carrying the client identity.
 *
 * @param record - The local record whose identity is missing.
 * @param target - The layer's write target.
 * @returns The answer, or `null` — said in the log — when there is none or it is a refusal.
 */
async function askForRow(record: FeatureRecord, target: ReadBackTarget): Promise<Response | null> {
    const url = filteredUrl(target.endpoint, [
        [CLIENT_ID_PROPERTY, `eq.${String(record.localId)}`],
        ["select", `id,${CLIENT_ID_PROPERTY}`],
    ]);
    let response: Response;
    try {
        const init: MarkedRequestInit = {
            headers: { Accept: "application/json" },
            ...authMark(target),
        };
        response = await fetchBounded(url, init);
    } catch (error) {
        Log.warn(
            `[Offline.Push] no answer to the identity read-back for ${record.localId}:`,
            String(error)
        );
        return null;
    }
    if (!response.ok) {
        Log.warn(
            `[Offline.Push] identity read-back refused (${response.status}) for ${record.localId}.`
        );
        return null;
    }
    return response;
}

/**
 * The one row answered, unless it carries another client identity.
 *
 * @param rows - Every row of the answer.
 * @param localId - The client identity asked for.
 * @returns The row, which may not carry the identity at all; `null` when there are several, when
 *   it is somebody else's, or when it is not an object.
 */
function soleRowOf(rows: readonly unknown[], localId: string): Record<string, unknown> | null {
    const row = rows.length === 1 ? asObject(rows[0]) : null;
    const named = row?.[CLIENT_ID_PROPERTY];
    return named === undefined || valueText(named) === localId ? row : null;
}

/**
 * Re-reads a created entity's server identity through the CLIENT identity.
 *
 * 🛑 **A 409 SAYS "I ALREADY HAVE IT" — IT DOES NOT SAY WHICH ROW.** The drain treated
 * that as a plain success, so the entry left the queue with `FeatureRecord.serverId`
 * still `null`: the entity was then locally reputed synchronised and server-side
 * unreachable, every later update filtering on `id=eq.null`. The capture was not lost —
 * worse, it was silently orphaned, and only a full re-pull of the layer could repair it.
 *
 * ⚠️ **The re-read goes through `local_id`, the only key both sides share at that
 * point** — and it is the same key the UNIQUE constraint refused, so it names exactly
 * the row that caused the 409.
 *
 * 🛑 **THE ROW MUST NOT BE ANOTHER ONE.** A server that ignores a filter it does not know
 * answers the whole collection, and the first row's identity was adopted: every later edit and
 * deletion of the capture then reached somebody else's entity. The client identity is asked back:
 * several rows, or one that carries another identity, are not believed.
 *
 * ⚠️ A single row that does not carry the column AT ALL is believed, with a warning: the contract
 * asked for `select=id` alone until 4.3.0, and a server written to it answers just that.
 *
 * @param record - The local record whose identity is missing.
 * @param target - The layer's write target.
 * @returns The `serverId` when exactly one row answers, and carries the client identity or none;
 *   `missing` when the server has no such row; `unavailable` when the re-read could not
 *   conclude — no answer, a body that cannot be read, other rows than the one asked for.
 */
export async function reconcileByClientId(
    record: FeatureRecord,
    target: ReadBackTarget
): Promise<{ serverId?: string; missing?: boolean; unavailable?: boolean }> {
    const response = await askForRow(record, target);
    if (!response) return { unavailable: true };
    const payload: unknown = await response.json().catch(() => null);
    // A JSON array proves the server answered in representation: empty means it holds
    // NO row for this client identity, so the 409 came from another UNIQUE constraint.
    if (Array.isArray(payload) && payload.length === 0) return { missing: true };
    const row = soleRowOf(Array.isArray(payload) ? payload : [payload], String(record.localId));
    const serverId = row?.["id"];
    if (row && serverId != null) {
        if (row[CLIENT_ID_PROPERTY] === undefined) {
            Log.warn(
                `[Offline.Push] identity read-back: the row answered for ${record.localId} does not carry \`${CLIENT_ID_PROPERTY}\`; it is taken at its word. The server should return that column.`
            );
        }
        return { serverId: valueText(serverId) };
    }
    // Anything else — a body we cannot read, other rows than the one asked for — proves nothing.
    Log.warn(
        `[Offline.Push] identity read-back inconclusive for ${record.localId}: the answer is not the one row carrying that \`${CLIENT_ID_PROPERTY}\`.`
    );
    return { unavailable: true };
}
