/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Building a correspondence table from its parsed rows — no network, no store.
 *
 * Exact matches only: a code is rewritten when the table lists it, never by a pattern. What
 * would make a rewrite a guess is refused and listed, never applied:
 *
 * - a source with two different targets — a split: which part would receive the row?
 * - a target that is itself rewritten — a chain or a cycle: the table does not say which vintage
 *   it ends in.
 *
 * A row whose two codes are equal says the code did not change: it rewrites nothing, and it is no
 * chain. Loaded with `recode-entry.ts`, only by a layer that declares `join.recode`.
 */

import type { JoinDeclaration, JoinRecodeDeclaration } from "../../contracts/join.contract.js";
import type { RecodeTable } from "./code-recode.js";
import { normalizeKey } from "./key-normalization.js";
import { SampleCollector } from "./key-sample.js";
import type { ParsedTable } from "./table-parse.js";

/** A side of the join whose keys a correspondence table rewrites. */
type RecodeSide = "feature" | "table";

/** The side a declaration rewrites: `"table"` when declared so, `"feature"` otherwise. */
function _side(decl: JoinRecodeDeclaration): RecodeSide {
    return decl.apply === "table" ? "table" : "feature";
}

/** Source → target as the rows say, with the sources that name two different targets apart. */
function _readPairs(
    table: ParsedTable,
    decl: JoinRecodeDeclaration,
    keys: JoinDeclaration["keys"],
    refused: SampleCollector
): { targets: Map<string, string>; split: Set<string>; known: Set<string> } {
    const side = _side(decl);
    const other: RecodeSide = side === "feature" ? "table" : "feature";
    const targets = new Map<string, string>();
    const split = new Set<string>();
    const known = new Set<string>();
    for (const row of table.rows) {
        const from = normalizeKey(row[decl.from], keys?.[side]);
        const to = normalizeKey(row[decl.to], keys?.[other]);
        if (from.kind !== "key" || to.kind !== "key") {
            refused.add();
            continue;
        }
        known.add(from.key);
        known.add(to.key);
        const seen = targets.get(from.key);
        if (seen === undefined) targets.set(from.key, to.key);
        else if (seen !== to.key) split.add(from.key);
    }
    return { targets, split, known };
}

/**
 * Builds a correspondence table from its parsed rows: each code normalized by the rule of its
 * side, then the splits, chains and cycles refused.
 *
 * @param table - The parsed correspondence table; its rows carry the `from` and `to` columns.
 * @param decl - The join's `recode` block.
 * @param keys - The join's key normalization: `from` cells follow the rewritten side's rule, `to`
 *   cells the other side's.
 * @returns The table ready to apply, and the refused sources.
 * @example
 * const recode = buildRecodeTable(parsed, decl.recode, decl.keys);
 * recode.map.get("A1"); // → "B1"
 */
export function buildRecodeTable(
    table: ParsedTable,
    decl: JoinRecodeDeclaration,
    keys: JoinDeclaration["keys"]
): RecodeTable {
    const refused = new SampleCollector();
    const { targets, split, known } = _readPairs(table, decl, keys, refused);
    for (const key of split) refused.add(key);
    const map = new Map<string, string>();
    for (const [from, to] of targets) {
        if (from === to || split.has(from)) continue;
        const next = targets.get(to);
        // A target that is itself rewritten, or split: a chain, a cycle, or an ambiguous end.
        if (split.has(to) || (next !== undefined && next !== to)) {
            refused.add(from);
            continue;
        }
        map.set(from, to);
    }
    return {
        side: _side(decl),
        rowsRead: table.rowsRead,
        map,
        known,
        refused: refused.toSample(),
    };
}
