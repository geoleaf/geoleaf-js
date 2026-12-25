/**
 * The style rules no feature can reach: a rule before them takes every value they ask for.
 *
 * The first matching rule wins. A rule set after a wider one — « score ≥ 5 », then « 10 to 20 » —
 * paints nothing, and its legend entry names a colour the map never shows. No schema sees it: each
 * rule is valid on its own.
 *
 * ## What is decided, and what is not
 *
 * One earlier rule against one later rule, on the same field: numeric comparisons (`>`, `>=`, `<`,
 * `<=`, `between`), equalities and lists (`in`), alone or joined by `all`. Every other operator —
 * text, negations — makes the pair undecidable: nothing is said of it. A rule that several earlier
 * ones cover only TOGETHER is not reported either. What is reported is therefore certain.
 */
"use strict";

const EQUALITIES = new Set(["==", "===", "eq"]);

/**
 * The values a condition accepts: a finite list, or an interval of numbers.
 *
 * @typedef {{values: unknown[]} | {low: number, high: number, isLowOpen: boolean, isHighOpen: boolean}} Accepted
 */

/**
 * Reads one condition, or `null` when its operator or its value cannot be decided on.
 *
 * @param {{operator?: string, value?: unknown}} condition
 * @returns {Accepted | null}
 */
function accepted({ operator, value }) {
    if (EQUALITIES.has(operator)) return { values: [value] };
    if (operator === "in") return Array.isArray(value) ? { values: value } : null;
    const [low, high] = operator === "between" && Array.isArray(value) ? value : [value, value];
    if (typeof low !== "number" || typeof high !== "number") return null;
    const closed = { low, high, isLowOpen: false, isHighOpen: false };
    if (operator === "between") return closed;
    if (operator === ">=") return { ...closed, high: Infinity };
    if (operator === ">") return { ...closed, high: Infinity, isLowOpen: true };
    if (operator === "<=") return { ...closed, low: -Infinity };
    if (operator === "<") return { ...closed, low: -Infinity, isHighOpen: true };
    return null;
}

/**
 * Whether a set accepts everything another one does.
 *
 * @param {Accepted} wide
 * @param {Accepted} narrow
 * @returns {boolean}
 */
function covers(wide, narrow) {
    if ("values" in narrow) {
        return narrow.values.length > 0 && narrow.values.every((value) => accepts(wide, value));
    }
    if ("values" in wide) return false;
    const isLowHeld =
        wide.low < narrow.low || (wide.low === narrow.low && (!wide.isLowOpen || narrow.isLowOpen));
    const isHighHeld =
        wide.high > narrow.high ||
        (wide.high === narrow.high && (!wide.isHighOpen || narrow.isHighOpen));
    return isLowHeld && isHighHeld;
}

/**
 * @param {Accepted} set
 * @param {unknown} value
 * @returns {boolean}
 */
function accepts(set, value) {
    if ("values" in set) return set.values.includes(value);
    if (typeof value !== "number") return false;
    return covers(set, { low: value, high: value, isLowOpen: false, isHighOpen: false });
}

/**
 * The conditions of a rule, joined by « and »; `null` when it declares none.
 *
 * @param {{when?: any}} rule
 * @returns {{field: string, accepted: Accepted | null}[] | null}
 */
function conditionsOf(rule) {
    const flat = (when) => (Array.isArray(when?.all) ? when.all.flatMap(flat) : [when]);
    const conditions = flat(rule?.when);
    if (conditions.length === 0 || conditions.some((c) => typeof c?.field !== "string"))
        return null;
    return conditions.map((condition) => ({
        field: condition.field.replace(/^properties\./, ""),
        accepted: accepted(condition),
    }));
}

/**
 * The rules of a style that an earlier rule makes unreachable.
 *
 * @param {unknown} rules - `styleRules`, in order.
 * @returns {{rank: number, by: number}[]} The rank of each, from 0, and that of the rule that
 *   takes all it asks for.
 * @example
 * unreachableRules([
 *     { when: { field: "score", operator: ">=", value: 5 } },
 *     { when: { field: "score", operator: "between", value: [10, 20] } },
 * ]); // → [{ rank: 1, by: 0 }]
 */
function unreachableRules(rules) {
    if (!Array.isArray(rules)) return [];
    const read = rules.map(conditionsOf);
    const found = [];
    read.forEach((later, rank) => {
        if (!later) return;
        // Each condition of the earlier rule must follow from one of the later rule's.
        const by = read
            .slice(0, rank)
            .findIndex((earlier) =>
                earlier?.every((wide) =>
                    later.some(
                        (narrow) =>
                            wide.field === narrow.field &&
                            wide.accepted !== null &&
                            narrow.accepted !== null &&
                            covers(wide.accepted, narrow.accepted)
                    )
                )
            );
        if (by !== -1) found.push({ rank, by });
    });
    return found;
}

module.exports = { unreachableRules };
