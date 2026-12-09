/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Join capability declaration — the attribute join of a table without geometry onto a layer's
 * features, by a shared territory code.
 *
 * No profile gate: the capability acts on the layers that declare a `join` block, and on no other.
 * Its engine is a lazy chunk (`join-engine-entry.ts`), loaded by the `loader` below the first time
 * such a layer is prepared — a profile without a join never pays for it, nor for the CSV parser
 * it carries.
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

type JoinEngine = typeof import("./join-engine-entry.js");

let _engine: JoinEngine | null = null;

/** The join capability's declaration. */
export const JOIN_CAPABILITY: ICapabilityDeclaration = {
    id: "join",
    label: "Join",
    description:
        "Attribute join: a CSV or JSON table without geometry is joined to a layer's features " +
        "by a shared code, declared in the layer's `join` block. A join report says what was " +
        "joined and what was not (`geoleaf:join:report`, `GeoLeaf.Join.getReport`).",
    loader: async () => {
        _engine = await import("./join-engine-entry.js");
    },
};

/**
 * The engine, once the declaration's loader ran — else `null`.
 *
 * @returns The lazy engine module, or `null` before its load.
 */
export function loadedJoinEngine(): JoinEngine | null {
    return _engine;
}

type ClassesEngine = typeof import("./classes-entry.js");

/**
 * The graduated-styles chunk (`classes-entry.ts`), loaded on first need. Apart from the join
 * engine: classifying a field the GeoJSON already carries must not load the table reader.
 *
 * @returns The lazy module.
 * @example
 * const { classify } = await loadClassesEngine();
 */
export function loadClassesEngine(): Promise<ClassesEngine> {
    return import("./classes-entry.js");
}
