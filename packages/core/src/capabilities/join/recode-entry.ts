/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Reading a join's correspondence table — fetching it, checking its rows, keeping it offline.
 *
 * A chunk of its own: most joins declare no `recode`, and this is what they do not load. The
 * join engine imports it dynamically the first time a layer declares one; what the join loop
 * needs to APPLY a table stays in `code-recode.ts`, and checking its rows is `recode-build.ts`,
 * bundled here.
 */

import type { JoinDeclaration, JoinRecodeDeclaration } from "../../contracts/join.contract.js";
import { Log } from "../../utils/log/index.js";
import { errorMessage } from "../../utils/errors/error-message.js";
import type { RecodeRead } from "./code-recode.js";
import { buildRecodeTable } from "./recode-build.js";
import { fetchTableText, tableAddress } from "./table-fetch.js";
import { failureCause, resolveLimits } from "./table-limits.js";
import { parseTableSource } from "./table-parse.js";

/** The kept-table store: fetched only by a layer read from, or taken to, the offline store. */
const _keepChunk = (): Promise<typeof import("./table-keep.js")> => import("./table-keep.js");

function _isText(value: unknown): value is string {
    return typeof value === "string" && value.length > 0;
}

function _isRecodeDeclaration(value: unknown): value is JoinRecodeDeclaration {
    const recode = value as Partial<JoinRecodeDeclaration> | null;
    return (
        !!recode &&
        typeof recode === "object" &&
        _isText(recode.table?.url) &&
        (recode.table.format === "csv" || recode.table.format === "json") &&
        _isText(recode.from) &&
        _isText(recode.to)
    );
}

/**
 * Reads and checks the correspondence table a join declares.
 *
 * Never rejects: a table that cannot be read is an outcome, and the join goes on without
 * rewriting any key.
 *
 * @param decl - The layer's `join` block; its `recode` is declared.
 * @param layerId - The layer's id, for the console.
 * @param offline - Whether the layer reads from the offline store: a kept table is tried first.
 * @returns The table ready to apply, or why it could not be read.
 * @example
 * const read = await readRecode(decl, "communes", false);
 * if (read.ok) read.table.map.get("A1"); // → "B1"
 */
export async function readRecode(
    decl: JoinDeclaration,
    layerId: string,
    offline: boolean
): Promise<RecodeRead> {
    if (!_isRecodeDeclaration(decl.recode)) {
        Log.warn(`[GeoLeaf.Join] layer "${layerId}": the recode declaration is incomplete`);
        return { ok: false, cause: "format" };
    }
    const recode = decl.recode;
    try {
        const limits = resolveLimits(recode.table.limits);
        const kept = offline
            ? await (
                  await _keepChunk()
              ).readKeptTable(tableAddress(recode.table.url), limits.maxBytes)
            : null;
        const text = kept ?? (await fetchTableText(recode.table.url, limits.maxBytes));
        const parsed = parseTableSource(text, recode.table, [recode.from, recode.to], limits);
        return { ok: true, table: buildRecodeTable(parsed, recode, decl.keys) };
    } catch (err) {
        Log.warn(`[GeoLeaf.Join] layer "${layerId}": recode table — ${errorMessage(err)}`);
        return { ok: false, cause: failureCause(err) };
    }
}

/**
 * Keeps a declared correspondence table offline, beside the join table.
 *
 * Never rejects; a failure is logged and the join table stays kept.
 *
 * @param decl - The layer's `join` block.
 * @param layerId - The layer's id, for the console.
 * @example
 * await keepRecodeOffline(decl, "communes");
 */
export async function keepRecodeOffline(decl: JoinDeclaration, layerId: string): Promise<void> {
    if (!_isRecodeDeclaration(decl.recode)) return;
    const recode = decl.recode;
    try {
        const limits = resolveLimits(recode.table.limits);
        const text = await fetchTableText(recode.table.url, limits.maxBytes);
        parseTableSource(text, recode.table, [recode.from, recode.to], limits);
        if (await (await _keepChunk()).keepTable(tableAddress(recode.table.url), text)) return;
        Log.warn(`[GeoLeaf.Join] layer "${layerId}": recode table not kept offline`);
    } catch (err) {
        Log.warn(
            `[GeoLeaf.Join] layer "${layerId}": recode table not kept offline — ` +
                errorMessage(err)
        );
    }
}
