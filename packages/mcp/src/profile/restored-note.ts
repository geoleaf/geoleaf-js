/*!
 * @geoleaf/mcp — a folder put back, said in the answer
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What an answer says of a folder put back after a write that was stopped between the moment it
 * set the previous folder aside and the moment it put the new one there. The user may have seen it
 * missing: a refusal says it as well as a result does.
 */

import type { Outcome, ToolJson } from "../tool.js";

/** What happened, for the client to pass on. */
const NOTE =
    "a write stopped midway had set this folder aside: it was put back, as it was, before this change — tell the user";

function isList(value: ToolJson | undefined): value is readonly ToolJson[] {
    return Array.isArray(value);
}

function isObject(value: ToolJson): value is { readonly [key: string]: ToolJson } {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Adds to an answer that a folder was put back first.
 *
 * @param outcome - The answer of the change that followed.
 * @param folder - The folder, relative to the root.
 * @param others - The names of the other folders still set aside for it, beside it.
 * @returns The same answer: a result with one more entry under `restored`, or a refusal whose
 *   reason says it.
 */
export function saidRestored(outcome: Outcome, folder: string, others: readonly string[]): Outcome {
    if (!outcome.ok) {
        return {
            ...outcome,
            reason: `${outcome.reason} (a write stopped midway had set the folder aside: it was put back, as it was)`,
        };
    }
    if (!isObject(outcome.data)) return outcome;
    const entry = { folder, note: NOTE, ...(others.length > 0 ? { stillAside: others } : {}) };
    const before = outcome.data["restored"];
    const restored = [...(isList(before) ? before : []), entry];
    return { ...outcome, data: { ...outcome.data, restored } };
}
