/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * A join table kept on the device, for a layer read from the offline store.
 *
 * Such a layer displays what the last offline pull wrote, and its table follows the same regime:
 * the pull keeps the table's text beside the features, and the join reads it there first — the
 * joined fields come from the same snapshot as the features, and a cold reload off the network
 * still has them. A layer no pull ever reached reads its features from the network, and its table
 * as well, since nothing is held for it.
 *
 * Kept in the `preferences` store, as the offline option lists are: the `layers` store is the one
 * the cache budget evicts first, and a key in an existing store needs no schema change. Reached
 * through the kernel's storage contract, never by importing the offline capability.
 *
 * 🛑 **What is read back is not trusted.** The device's storage is reachable by any script of the
 * origin, so the kept text passes the layer's byte limit here, then the same parse — rows,
 * columns, cell length — as a table read from the network.
 */

import { StorageContract } from "../../kernel/shared/index.js";
import { Log } from "../../utils/log/index.js";
import { JoinTableError } from "./table-limits.js";
import { errorMessage } from "../../utils/errors/error-message.js";

/** Prefix of every join-table key in the `preferences` store. */
const KEY_PREFIX = "offline.joinTable:";

/** What the store keeps under a table's key. */
interface KeptTable {
    text: string;
    /** When the pull read it, epoch ms. */
    keptAt: number;
}

/** The store key of a table — its URL made absolute against the page. */
function _key(url: string): string {
    const base = typeof document !== "undefined" ? document.baseURI : undefined;
    try {
        return KEY_PREFIX + new URL(url, base).href;
    } catch {
        return KEY_PREFIX + url;
    }
}

/**
 * The kept text of a table, checked against the byte limit — or `null` when none is kept or the
 * storage engine is not there.
 *
 * @param url - The table's address, as {@link tableAddress} gives it — not the declared
 *   `join.table.url`: another address is another key.
 * @param maxBytes - The layer's byte limit.
 * @returns The kept text, or `null`.
 * @throws {JoinTableError} `limit` when the kept text is over `maxBytes`.
 * @example
 * const text = await readKeptTable(tableAddress(decl.table.url), limits.maxBytes);
 */
export async function readKeptTable(url: string, maxBytes: number): Promise<string | null> {
    const db = StorageContract.DB;
    if (!db?.getPreference) return null;
    let kept: unknown;
    try {
        kept = await db.getPreference(_key(url), null);
    } catch {
        return null;
    }
    const text = (kept as Partial<KeptTable> | null)?.text;
    if (typeof text !== "string") return null;
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
        throw new JoinTableError("limit", `The kept table is over ${maxBytes} bytes`);
    }
    return text;
}

/**
 * Keeps a table's text on the device. Never rejects: a table not kept is said in the console,
 * and the layer then reads its table from the network.
 *
 * @param url - The table's address, as {@link tableAddress} gives it — not the declared
 *   `join.table.url`.
 * @param text - The table's text, as read from the network.
 * @returns Whether it was kept.
 * @example
 * await keepTable(tableAddress(decl.table.url), text);
 */
export async function keepTable(url: string, text: string): Promise<boolean> {
    const db = StorageContract.DB;
    if (!db?.setPreference) return false;
    try {
        const record: KeptTable = { text, keptAt: Date.now() };
        await db.setPreference(_key(url), record);
        return true;
    } catch (err) {
        Log.warn(`[GeoLeaf.Join] the table "${url}" was not kept:`, errorMessage(err));
        return false;
    }
}
