/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Size limits of a join table, and the error a table that cannot be read raises.
 *
 * A table comes from a third party: its size is not ours to trust. Every limit is enforced
 * BEFORE the content is parsed, or while it streams in — a missing or lying `Content-Length`
 * does not get around the byte limit. A profile can move a limit for one layer; it cannot
 * switch one off (the schema refuses anything but a positive integer).
 */

import type { JoinFailureCause, JoinLimits } from "../../contracts/join.contract.js";

/**
 * Defaults, sized on a table of every municipality of a country with a few dozen columns: such
 * a table weighs a few megabytes and well under a hundred thousand rows.
 */
const DEFAULT_JOIN_LIMITS: Readonly<JoinLimits> = Object.freeze({
    maxBytes: 20 * 1024 * 1024,
    maxRows: 200_000,
    maxColumns: 200,
    maxCellLength: 10_000,
});

/** How long a table may take to arrive before the read is aborted. */
export const TABLE_TIMEOUT_MS = 30_000;

/**
 * The limits a layer runs under: the defaults, overridden by the layer's own positive integers.
 *
 * @param override - The layer's `join.table.limits`, if any.
 * @returns A complete set of limits.
 * @example
 * resolveLimits({ maxRows: 500 }).maxRows;     // → 500
 * resolveLimits({ maxRows: 0 }).maxRows;       // → 200000 — a limit cannot be switched off
 */
export function resolveLimits(override?: Partial<JoinLimits>): JoinLimits {
    const pick = (key: keyof JoinLimits): number => {
        const value = override?.[key];
        return typeof value === "number" && Number.isInteger(value) && value > 0
            ? value
            : DEFAULT_JOIN_LIMITS[key];
    };
    return {
        maxBytes: pick("maxBytes"),
        maxRows: pick("maxRows"),
        maxColumns: pick("maxColumns"),
        maxCellLength: pick("maxCellLength"),
    };
}

/** A table that could not be read, and the category of the cause the report names. */
export class JoinTableError extends Error {
    readonly failure: JoinFailureCause;

    /**
     * @param failure - The category the join report names.
     * @param message - What happened, in English, for the console.
     */
    constructor(failure: JoinFailureCause, message: string) {
        super(message);
        this.name = "JoinTableError";
        this.failure = failure;
    }
}

/**
 * The category a join report names for a failed read.
 *
 * @param err - What the read threw.
 * @returns The table error's own category, or `"format"` for anything else.
 * @example
 * failureCause(new JoinTableError("limit", "too large")); // "limit"
 */
export function failureCause(err: unknown): JoinFailureCause {
    return err instanceof JoinTableError ? err.failure : "format";
}
