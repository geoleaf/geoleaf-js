/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The correspondence table of a join — codes of one vintage rewritten into the codes of the other,
 * after the key normalization, on the one side the declaration names.
 *
 * Exact matches only, like the normalization: a code is rewritten when the table lists it, never
 * by a pattern. What would make a rewrite a guess is refused and listed, never applied:
 *
 * - a source with two different targets — a split: which part would receive the row?
 * - a target that is itself rewritten — a chain or a cycle: the table does not say which vintage
 *   it ends in.
 *
 * A row whose two codes are equal says the code did not change: it rewrites nothing, and it is no
 * chain — a published correspondence table lists every unchanged code that way.
 *
 * This module holds what the join loop needs to APPLY a table (its shape, the counter, the
 * rewrite of one key). Reading and checking one lives in `recode-entry.ts`, a chunk of its own
 * that loads only when a layer declares `recode`.
 */

import type { JoinFailureCause, KeySample } from "../../contracts/join.contract.js";
import { SampleCollector } from "./key-sample.js";

/** A correspondence table, read and checked, ready to apply. */
export interface RecodeTable {
    /** The side whose keys it rewrites. */
    side: "feature" | "table";
    /** Data rows read from the table, malformed ones included. */
    rowsRead: number;
    /** Source → target, without the unchanged codes and the refused sources. */
    map: Map<string, string>;
    /** Every usable code the table names, as a source or as a target. */
    known: Set<string>;
    refused: KeySample;
}

/**
 * The outcome of reading a declared correspondence table: the table, or why it could not be read
 * — in which case the join goes on without rewriting any key.
 */
export type RecodeRead = { ok: true; table: RecodeTable } | { ok: false; cause: JoinFailureCause };

/** What applying a correspondence table did, counted while the join runs. */
export class RecodeCounter {
    recoded = 0;
    readonly notInTable = new SampleCollector();
}

/**
 * Rewrites one normalized key through a correspondence table, and counts what happened.
 *
 * @param key - A normalized key of the rewritten side.
 * @param recode - The correspondence table.
 * @param counter - Where the rewritten keys, and the keys the table does not name, are counted.
 * @returns The target code, or the key itself when the table does not rewrite it.
 * @example
 * recodeKey("A1", recode, counter); // → "B1"
 */
export function recodeKey(key: string, recode: RecodeTable, counter: RecodeCounter): string {
    const to = recode.map.get(key);
    if (to !== undefined) {
        counter.recoded++;
        return to;
    }
    if (!recode.known.has(key)) counter.notInTable.add(key);
    return key;
}
