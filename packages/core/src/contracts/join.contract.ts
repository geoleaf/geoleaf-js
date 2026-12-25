/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Contract — Join
 *
 * Pure type surface of the attribute join: a layer of outlines declares a table without
 * geometry, the column that carries a territory code on each side, and the columns to add to
 * its features. The runtime lives in the `join` capability (`capabilities/join/`), loaded on
 * demand; the kernel only knows the slot it fills (`kernel/shared/layer-data-enricher-slot.ts`).
 *
 * Every key here is closed in `profiles/schemas/layer-config.schema.json` (`join`): a typo is a
 * schema error, never a silently ignored option.
 */

/**
 * The `join` block of a layer definition — where the table is, what to link, which rows to keep,
 * how to bring both key forms together, and what to add.
 */
export interface JoinDeclaration {
    /** Where the table is, and how to read it. */
    table: JoinTableSource;
    /** The key on each side: a feature property, and a table column. */
    on: { feature: string; table: string };
    /**
     * Rows kept before the join, by equality on dimension columns — one admitted value, or a
     * list of them, per column. A long table (one row per territory, measure and period) is
     * the normal shape of a statistics source; without a selection, every key is a duplicate.
     */
    where?: Record<string, string | string[]>;
    /** Explicit key normalization, per side. Only surrounding spaces are trimmed implicitly. */
    keys?: { feature?: KeyNormalization; table?: KeyNormalization };
    /**
     * The fields added to each feature, named by the profile — never by the source header, so
     * that a renamed upstream column cannot silently break a style.
     */
    fields: Record<string, JoinedFieldDeclaration>;
    /**
     * A correspondence table between two vintages of codes — a merged territory, a renumbered
     * one — supplied by the integrator and applied after the key normalization, on one side.
     * Exact matches only: no pattern, no chain.
     */
    recode?: JoinRecodeDeclaration;
}

/**
 * The `recode` block of a join: a second table, read like the first, whose rows rewrite a code of
 * one vintage (`from`) into the code of the other (`to`).
 *
 * - A `from` cell is normalized by the rule of the side it rewrites (`keys[apply]`), a `to` cell
 *   by the rule of the other side, so that a rewritten key meets the other side's keys as they are
 *   compared.
 * - A row whose two codes are equal says the code did not change; it rewrites nothing.
 * - A source with two different targets (a split), and a target that is itself rewritten (a
 *   chain, a cycle), are refused and listed in the report: the key is left as it is.
 */
export interface JoinRecodeDeclaration {
    /**
     * Where the correspondence table is, and how to read it — the keys of `join.table` but
     * `decimal`: it carries codes, never a value to convert.
     */
    table: Omit<JoinTableSource, "decimal">;
    /** The column of the codes to rewrite. */
    from: string;
    /** The column of the codes they become. */
    to: string;
    /**
     * The side whose keys are rewritten. Defaults to `"feature"`: the outlines carry the old
     * codes. `"table"`: the table does. After a merge, several old codes reach one row on the
     * feature side — each former outline receives the merged territory's values, a count included
     * — and several old rows meet as duplicates on the table side, refused.
     */
    apply?: "feature" | "table";
}

/** The table of a join: an URL, a format, and the reading options of that format. */
export interface JoinTableSource {
    /**
     * `https:` URL, or a relative path read from the active profile's folder. A path beginning
     * with `profiles/<active profile>/` names that same folder; one beginning with `profiles/`
     * that names another folder is read from the page.
     */
    url: string;
    format: "csv" | "json";
    /** CSV only — the field separator. Defaults to `","`. */
    delimiter?: string;
    /**
     * JSON only — dot path to the array of rows; a numeric segment indexes an array (`"1"` for
     * a `[pagination, rows]` envelope). Absent: the document itself is the array.
     */
    itemsPath?: string;
    /** Decimal separator of the numeric cells. Defaults to `"."`. */
    decimal?: "." | ",";
    /** Per-layer override of the size limits. A limit can be moved, never switched off. */
    limits?: Partial<JoinLimits>;
}

/** The size limits enforced before and while a table is read. */
export interface JoinLimits {
    /** Bytes read from the network, counted on the stream itself. */
    maxBytes: number;
    /** Data rows, header excluded. */
    maxRows: number;
    /** Columns of the header. */
    maxColumns: number;
    /** Characters in one cell. */
    maxCellLength: number;
}

/** How one side's keys are rewritten before they are compared. Literal operations only. */
export interface KeyNormalization {
    /** Literal prefixes removed from the start of the key — the first that matches. */
    stripPrefix?: string[];
    /** Left padding, for the leading zeros a spreadsheet drops. `char` defaults to `"0"`. */
    padStart?: { length: number; char?: string };
    case?: "upper" | "lower";
    /** A one-element array becomes its element. */
    unwrap?: boolean;
    /** Sentinel keys that never join, and are counted apart. Compared after normalization. */
    ignore?: string[];
}

/** One field added to the features. */
export interface JoinedFieldDeclaration {
    /** The table column it is read from. */
    column: string;
    /** Converted once, when the table is read; an unreadable cell becomes `null`. */
    type: "number" | "string";
    /** What a number counts: a rate, or a raw count. */
    kind?: "rate" | "count";
}

/**
 * The outcome of one join.
 *
 * - `complete` — every feature with a key received a row;
 * - `partial` — some did, some did not;
 * - `empty` — none did: the usual sign of keys of another vintage, or of another form;
 * - `table-unavailable` — the table could not be read, see {@link JoinReport.cause}.
 */
export type JoinStatus = "complete" | "partial" | "empty" | "table-unavailable";

/**
 * Why a table could not be read.
 *
 * - `url` — the URL was refused before any request: a scheme other than `https:`, or a
 *   relative path that leaves the page's origin;
 * - `network` — no response: offline, timeout, or a refusal the browser does not tell apart
 *   from a network failure (a source without CORS headers lands here);
 * - `http-status` — a response that is not a success;
 * - `format` — the body is not the declared format, or `itemsPath` leads nowhere;
 * - `missing-columns` — a column the declaration names is absent (also what an error page
 *   served with a success status looks like);
 * - `limit` — a size limit was crossed.
 */
export type JoinFailureCause =
    "url" | "network" | "http-status" | "format" | "missing-columns" | "limit";

/** A count, and the first keys it counts. The count is exact; the sample is capped. */
export interface KeySample {
    count: number;
    sample: string[];
}

/**
 * What a join did, emitted as `geoleaf:join:report` and kept per layer. It cannot be switched
 * off: a join that loses territories without saying so draws a map that is wrong and credible.
 */
export interface JoinReport {
    layerId: string;
    status: JoinStatus;
    /** Set when `status` is `table-unavailable`. */
    cause?: JoinFailureCause;
    /** Data rows read from the table, malformed ones included. */
    rowsRead: number;
    /**
     * Rows set aside because they do not have the header's shape (a CSV row with too few or too
     * many cells, a JSON item that is not an object). Counted, never shifted into a neighbour.
     */
    malformedRows: number;
    /** Rows kept by `where`. */
    rowsSelected: number;
    /** Features that received a row. */
    joined: number;
    /** Features whose key found no row. */
    featuresWithoutRow: KeySample;
    /** Kept rows whose key found no feature — often aggregates, not an alarm in itself. */
    rowsWithoutFeature: KeySample;
    /** Keys carried by several kept rows: refused, never joined. */
    duplicateKeys: KeySample;
    /** Keys set aside by `ignore`, on both sides. */
    ignoredKeys: number;
    /** Cells converted to `null`, per joined field. */
    invalidValues: Record<string, number>;
    /** Feature properties replaced by a joined field of the same name. */
    overwrittenFields: string[];
    /** Set when a graduated style classifies a field in a misleading way; never blocking. */
    representationWarning?: RepresentationWarning;
    /** What the correspondence table did. Absent when the join declares no `recode`. */
    recode?: JoinRecodeReport;
}

/**
 * What a correspondence table did, in a join report.
 *
 * - `applied` — the table was read and its usable rows applied;
 * - `unavailable` — it could not be read, see {@link JoinRecodeReport.cause}: the join went on
 *   without rewriting any key, and its own status says what that cost.
 */
export interface JoinRecodeReport {
    status: "applied" | "unavailable";
    /** Set when `status` is `unavailable`. */
    cause?: JoinFailureCause;
    /** Data rows read from the correspondence table, malformed ones included. */
    rowsRead: number;
    /** Keys of the rewritten side that the table rewrote. */
    recoded: number;
    /**
     * Keys of the rewritten side found nowhere in the table, neither as a source nor as a target.
     * Normal when the table lists only the codes that changed.
     */
    notInTable: KeySample;
    /**
     * Source codes refused, never applied: a source with two different targets, a target that is
     * itself rewritten (a chain or a cycle), or a row without a usable code (counted, not sampled).
     */
    refused: KeySample;
    /**
     * Feature side only: features that received a row reached by several distinct original keys
     * — the former parts of a merged territory, each carrying its values.
     */
    sharedRows: number;
}

/**
 * A graduated style, declared by a style document's `classes` block: the bounds are computed on
 * the values the layer loaded, and the result is a list of ordinary style rules.
 */
export interface ClassesDeclaration {
    /** The numeric field classified — joined or not. */
    field: string;
    /** `quantile`, `jenks` (natural breaks) or `equal` (equal intervals). */
    method: "quantile" | "jenks" | "equal";
    /** Classes asked for, 2 to 9. Fewer are drawn when the values have fewer distinct values. */
    count: number;
    /**
     * Hex colours: one per class, or two or more stops interpolated into as many as needed.
     * They paint `fillColor` (polygon fill, point circle).
     */
    colors: string[];
    /** Hex colour of the features without a value. Default: a neutral grey. */
    noDataColor?: string;
    /** Decimals in the legend labels, 0 to 6. Default: 0 for whole bounds, else 2. */
    decimals?: number;
}

/**
 * Why a graduated style is suspect — it never blocks the map, it is said in the console and in
 * the layer's join report.
 *
 * - `count-field` — the classified field is declared `kind: "count"`: raw counts on areas make
 *   big areas look important because they are big; a rate, or proportional symbols, say it right;
 * - `kind-missing` — the classified field is a joined field that declares no `kind`, so nothing
 *   tells whether it is a rate or a count.
 */
export interface RepresentationWarning {
    code: "count-field" | "kind-missing";
    /** The classified field. */
    field: string;
}
