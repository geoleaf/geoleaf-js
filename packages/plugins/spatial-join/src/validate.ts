/*!
 * @geoleaf-plugins/spatial-join — Validating the declared joins
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Which declared joins can run, and why the others cannot.
 *
 * A join is refused — and reported as such, never dropped in silence — when its declaration is
 * incomplete, when it counts a layer's points into that same layer, or when its points are the
 * contours of another join. The last rule is what keeps the plugin out of a loop: a join only
 * writes its contours, so a chain is the one way a write could feed a computation that writes
 * again. Refusing chains outright is stricter than needed (a chain without a cycle terminates),
 * and it is the rule an integrator can read in one line.
 */

import type { JoinDeclaration } from "./config.js";

const OPS = new Set(["count", "sum", "mean"]);

const isName = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

/** Why one aggregate cannot run, or `null`. */
function aggregateFault(spec: unknown, seen: Set<string>): string | null {
    const a = (spec ?? {}) as Record<string, unknown>;
    if (!OPS.has(a["op"] as string)) return `unknown aggregate op "${String(a["op"])}"`;
    if (!isName(a["as"])) return "an aggregate has no `as` field name";
    if (seen.has(a["as"])) return `the field "${a["as"]}" is written twice`;
    seen.add(a["as"]);
    if (a["op"] !== "count" && !isName(a["field"])) return `"${a["op"]}" needs a \`field\``;
    return null;
}

/** Why one join cannot run, read on its own declaration, or `null`. */
function declarationFault(join: JoinDeclaration): string | null {
    if (!isName(join.points) || !isName(join.contours)) {
        return "`points` and `contours` must both name a layer";
    }
    if (join.points === join.contours) return "`points` and `contours` are the same layer";
    if (!Array.isArray(join.aggregates) || join.aggregates.length === 0) {
        return "no aggregate is declared";
    }
    const seen = new Set<string>();
    for (const spec of join.aggregates) {
        const fault = aggregateFault(spec, seen);
        if (fault) return fault;
    }
    return null;
}

/** The outcome of the validation. */
interface ValidatedJoins {
    /** The joins that can run, in the profile's order. */
    runnable: JoinDeclaration[];
    /** Per refused join id, the reason. A join without an id is keyed by its position, `#n`. */
    refused: Map<string, string>;
}

/**
 * Sorts the declared joins into those that can run and those that cannot.
 *
 * @param joins - The joins of the profile.
 * @returns The runnable joins, and the reason for each refused one.
 * @example
 * validateJoins([{ id: "a", points: "p", contours: "p", aggregates: [] }]).refused.get("a");
 * // → "`points` and `contours` are the same layer"
 */
export function validateJoins(joins: readonly JoinDeclaration[]): ValidatedJoins {
    const refused = new Map<string, string>();
    const candidates: JoinDeclaration[] = [];
    joins.forEach((join, index) => {
        const key = isName(join?.id) ? join.id : `#${index}`;
        if (!isName(join?.id)) refused.set(key, "the join has no `id`");
        else if (candidates.some((c) => c.id === join.id) || refused.has(join.id)) {
            refused.set(`${key}#${index}`, `the id "${join.id}" is declared twice`);
        } else {
            const fault = declarationFault(join);
            if (fault) refused.set(key, fault);
            else candidates.push(join);
        }
    });
    const runnable = candidates.filter((join) => {
        const feeder = candidates.find((other) => other.contours === join.points);
        if (feeder) {
            refused.set(join.id, `its points are the contours of the join "${feeder.id}"`);
        }
        return !feeder;
    });
    return { runnable, refused };
}
