/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Offline — under which session what this device holds may leave.
 *
 * One rule, asked by everything that sends, protects or discards: the drain for a capture, the
 * image store for the photo taken with it, the optimistic write before it touches somebody
 * else's capture, and the exits of the queue. Written once, a photo cannot wait for ever beside
 * a capture that left.
 *
 * It applies to a layer that declares `write.auth: "bearer"`: one that sends no token records
 * nobody's name.
 *
 * @version 1.0.0
 */

import { SessionReaderContract } from "../../kernel/shared/session-reader-seam.js";
import {
    belongsToActiveProfile,
    coreProfileLayerConfig,
    declaredWriteBlock,
} from "./config-seam.js";
import type { OutboxEntry } from "../../contracts/sync.contract.js";

/** States in which an entry still waits to leave by itself. */
const WAITING: ReadonlySet<string> = new Set(["pending", "failed", "inFlight"]);

/** Whether the writes of a layer carry the session's token. */
function _sendsToken(layerId: string): boolean {
    const write = declaredWriteBlock(coreProfileLayerConfig(layerId) ?? {});
    return write?.enabled === true && !!write.endpoint && write.auth === "bearer";
}

/**
 * Whether there is no session to write with.
 *
 * Asked of the session reader (`GeoLeaf.Sync.registerSessionReader`) — the one holding the
 * token tells, the core never reads it. `true` ONLY on a reader that answers `absent`:
 *
 * - no reader registered, or one that cannot say or fails — nobody can vouch that there is
 *   no session, and holding captures on a guess would strand them on a page whose host
 *   authenticates by its own means;
 * - `expired` — whether the token can still be renewed is the server's call, made on the
 *   way by whoever holds it.
 *
 * @returns `true` when what needs a session must wait.
 */
export async function sessionAbsent(): Promise<boolean> {
    const reader = SessionReaderContract._get();
    if (!reader) return false;
    try {
        return (await reader())?.state === "absent";
    } catch {
        return false;
    }
}

/**
 * Whether the session open now is the owner's, or nobody tells them apart.
 *
 * @param owner - Who made it (`OutboxEntry.owner`); `undefined` when nobody was named.
 */
export async function leavesUnderItsOwner(owner: string | undefined): Promise<boolean> {
    if (owner === undefined) return true;
    const subject = await SessionReaderContract.subject();
    return subject === null || subject === owner;
}

/**
 * Whether a photo may leave now — the rule its capture follows.
 *
 * A photo bound to no layer yet, or to one the active profile does not know, has no declaration to
 * read: one that names its owner is then treated as on a layer that sends the token.
 *
 * @param layerId - The layer of the entity that holds it, `null` while it is bound to none.
 * @param owner - Who took it; `undefined` when nobody was named.
 */
export async function photoMayLeave(
    layerId: string | null,
    owner: string | undefined
): Promise<boolean> {
    const isDeclared = layerId !== null && coreProfileLayerConfig(layerId) !== null;
    const isGuarded = isDeclared ? _sendsToken(layerId) : owner !== undefined;
    if (!isGuarded) return true;
    return !(await sessionAbsent()) && (await leavesUnderItsOwner(owner));
}

/**
 * Whether an entry is held for somebody else than `subject`: it waits to leave, and the drain
 * will not send it under this session.
 *
 * An entry SET ASIDE is not held: it waits for a person's gesture, whoever that is.
 *
 * @param entry - The queue entry.
 * @param subject - Who holds the session, `null` when nobody can be named — and then nothing is
 *   held, as for the drain.
 */
export function isHeldForAnother(
    entry: Pick<OutboxEntry, "layerId" | "owner" | "profileId"> & { readonly state?: string },
    subject: string | null
): boolean {
    return (
        subject !== null &&
        entry.owner !== undefined &&
        entry.owner !== subject &&
        WAITING.has(entry.state ?? "") &&
        belongsToActiveProfile(entry) &&
        _sendsToken(entry.layerId)
    );
}
