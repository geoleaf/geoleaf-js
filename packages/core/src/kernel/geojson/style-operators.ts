/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Core — the comparison operators of conditional style rules.
 */
import { asPrimitive } from "../../utils/general/value-text.js";

// What a feature holds is compared through `asPrimitive`: an object of the source runs nothing.
const num = (v: unknown): number => Number(asPrimitive(v));
const low = (v: unknown): string => String(asPrimitive(v)).toLowerCase();

/**
 * Comparison operators available to conditional style rules (`styleRules[].when.operator`).
 *
 * **Single declaration**. This table used to exist twice — once as
 * `GeoJSONShared.STYLE_OPERATORS` (shared.ts) and once as a module-local
 * `DEFAULT_STYLE_OPERATORS` in style-resolver.ts, described there as a "fallback when
 * GeoJSONShared is not yet loaded". The two were byte-for-byte equivalent across all 16
 * operators, and the duplication was a real hazard: adding an operator to one silently
 * gave different behaviour depending on which one a call site resolved.
 *
 * The fallback itself is kept — `style-resolver.ts` reads
 * `GeoJSONShared?.STYLE_OPERATORS ?? STYLE_OPERATORS` — but both branches now point at
 * THIS object. The optional chain guards against a test that mocks `GeoJSONShared` with a
 * partial object, not against a load-order problem (style-resolver.ts imports shared.ts
 * statically, so it is always evaluated first).
 *
 * ⚠️ Weigh that sentence correctly: `style-resolver.ts` is outside every shipped graph
 * (its own header carries the measured verdict), so the reader described above exists in
 * the repository and its tests, never in a deliverable. THIS table, by contrast, is alive
 * in the bundle — the style schema's operator enum is checked against it.
 *
 * This module imports one leaf, which imports nothing: it is depended on by both sides, so any
 * other import here could reintroduce a cycle.
 */
export const STYLE_OPERATORS: Record<string, (a: unknown, b: unknown) => boolean> = {
    ">": (a, b) => num(a) > num(b),
    ">=": (a, b) => num(a) >= num(b),
    "<": (a, b) => num(a) < num(b),
    "<=": (a, b) => num(a) <= num(b),
    "==": (a, b) => asPrimitive(a) == asPrimitive(b),
    "===": (a, b) => a === b,
    eq: (a, b) => asPrimitive(a) == asPrimitive(b),
    "!=": (a, b) => asPrimitive(a) != asPrimitive(b),
    "!==": (a, b) => a !== b,
    neq: (a, b) => asPrimitive(a) != asPrimitive(b),
    contains: (a, b) => low(a).includes(low(b)),
    startsWith: (a, b) => low(a).startsWith(low(b)),
    endsWith: (a, b) => low(a).endsWith(low(b)),
    in: (a, b) => Array.isArray(b) && b.includes(a),
    notIn: (a, b) => Array.isArray(b) && !b.includes(a),
    between: (a, b) => {
        if (!Array.isArray(b) || b.length !== 2) return false;
        const n = num(a);
        return n >= num(b[0]) && n <= num(b[1]);
    },
};
