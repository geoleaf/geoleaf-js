"use strict";

/**
 * css-nontext-contrast.cjs — Non-text contrast (WCAG 1.4.11) of field borders and state signs.
 *
 * Read by `scripts/verify-css-accent-contrast.cjs`, which owns the verdict and the freeze. This
 * module only finds the rules and computes their ratios.
 *
 * ── The two classes judged, and why only these two ────────────────────────────
 * Most borders are decoration, and nothing in a stylesheet tells a decoration from a boundary
 * the user needs. Two places can be told apart by their selector alone:
 *
 *   · FIELD — a rule whose subject is a text-entry control (`input`, `select`, `textarea`, or a
 *     class naming an input, a field or a select). Its border is the only edge that says where
 *     to type: held to 3:1 against the surface it sits on;
 *   · STATE — a rule whose selector carries a state (`[aria-pressed="true"]`,
 *     `[aria-selected="true"]`, `[aria-checked="true"]`, `[aria-current]`, `:checked`,
 *     `.is-active`, a `--active`/`--selected`/`--on` modifier…, and keyboard focus, `:focus` and
 *     `:focus-visible`). The state must be perceivable by at least ONE sign that reaches 3:1:
 *     its fill, its border, its outline or its shadow — or a sign that is not a colour at all
 *     (a `font-weight` of 600 and above that departs from the rest rule by 200 at least, a
 *     `text-decoration`). A soft veil of the accent alone, the
 *     common case, is a state told by colour that nobody can see; a focus that removes the
 *     outline and paints a 14 % shadow in its place is a focus nobody can see.
 *
 * A focus rule that removes the outline and paints no sign at all is a finding of its own, at
 * 1:1: the class « `outline: none` without a replacement » is held here rather than by a gate of
 * its own.
 *
 * ── A state told by colour alone (WCAG 1.4.1) ─────────────────────────────────
 * A state whose only sign at 3:1 is its FILL is a state told by a colour: a fill that turns
 * from a veil to a solid tint changes hue and lightness, not shape. A state rule (focus
 * excepted: the focus floor draws an outline) must carry a CONTOUR at 3:1 — a border, an
 * outline, a shadow layer — or a sign that is not a colour (weight, decoration). These are
 * returned apart, as `colourOnly`, with no freeze: their floor is zero.
 * The weight is compared with the REST rule (same sheet, state marks removed): a 500 → 600 step
 * reads as no state at all. Limit, said rather than hidden: a border that is ALSO drawn at rest
 * in the same colour would pass while telling nothing — borders are not compared with the rest.
 *
 * ── `:hover` on a state inherits the state's signs ────────────────────────────
 * `.x--active:hover` that only changes the background keeps the contour `.x--active` drew: the
 * cascade does. A state rule carrying `:hover` or `:active` is judged on the signs of the rule
 * written without them in the same sheet, its own declarations overriding by property.
 *
 * Each rule is computed in every theme context (palette × none/light/dark), against the surface
 * and the muted surface; a selector written under `.gl-theme-dark` or `.gl-theme-light` is only
 * computed in that theme. A colour that does not resolve to a literal (`currentColor`,
 * `inherit`, `color-mix()`) is counted as unjudged, never guessed.
 */

const { resolveColor, over, contrast, rel } = require("./css-contrast.cjs");

const MIN_RATIO = 3;
const GROUNDS = ["--gl-color-bg-surface", "--gl-color-bg-surface-muted"];
/** A sign painted with the first token is only ever drawn on the header bar, the second. */
const ON_BAR = { token: "var(--gl-color-bar-on)", grounds: ["--gl-color-bar"] };

/** A text-entry control named by its element. Checkbox-like inputs are excluded below. */
const FIELD_ELEMENT_RE = /(?:^|[\s>+~])(?:input|select|textarea)(?=$|[.:[\s])/;
const NON_TEXT_INPUT_RE = /input\[type="?(?:checkbox|radio|range|hidden|button|submit|color|file)/;
/** A text-entry control named by its class: the class ends in one of these suffixes. */
const FIELD_CLASS_SUFFIXES = ["__input", "__field", "__select", "-input", "-field", "-select"];

/**
 * Whether a selector targets a text-entry control, by element or by class name.
 * @param {string} selector
 */
function isFieldSelector(selector) {
    if (FIELD_ELEMENT_RE.test(selector) && !NON_TEXT_INPUT_RE.test(selector)) return true;
    const names = selector.match(/[.#][\w-]+/g) ?? [];
    return names.some((n) => FIELD_CLASS_SUFFIXES.some((suffix) => n.endsWith(suffix)));
}
/** Keyboard focus is a state like any other: its sign must be seen (WCAG 2.4.7, 1.4.11). */
const FOCUS_MARK = /:focus(?:-visible)?(?![\w-])/;
/** The marks of a state in a selector; one of them is enough. */
const STATE_MARKS = [
    /\[aria-(?:pressed|selected|checked)(?:="true"|="mixed")?\]/,
    /\[aria-current\b/,
    /:checked/,
    /\.is-(?:active|selected|on|checked|current)\b/,
    /--(?:active|selected|on|checked|current)\b/,
    /\.(?:active|selected)\b/,
    FOCUS_MARK,
];
/** @param {string} selector */
const isStateSelector = (selector) => STATE_MARKS.some((re) => re.test(selector));
const PSEUDO_ELEMENT_RE = /::/;
const BORDER_PROPS = [
    "border",
    "border-color",
    "border-top",
    "border-right",
    "border-bottom",
    "border-left",
    "border-top-color",
    "border-right-color",
    "border-bottom-color",
    "border-left-color",
];
const FILL_PROPS = ["background", "background-color"];
const OUTLINE_PROPS = ["outline", "outline-color"];
const SHADOW_PROPS = ["box-shadow"];
const SIMPLE_COLOR_RE = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/i;

/**
 * The first colour token of a value: a whole `var(…)` with its nested fallback, else a literal.
 * Parentheses are counted rather than matched by a pattern, which nested `var()` would defeat.
 * @param {string} v
 * @returns {string | null}
 */
function firstColorToken(v) {
    const start = v.indexOf("var(");
    if (start >= 0) {
        let depth = 0;
        for (let i = start + 3; i < v.length; i++) {
            if (v[i] === "(") depth++;
            else if (v[i] === ")" && --depth === 0) return v.slice(start, i + 1);
        }
        return null;
    }
    const m = SIMPLE_COLOR_RE.exec(v);
    return m ? m[0] : null;
}

/**
 * The colour a border, fill or outline declaration paints, or `null` when it paints none.
 * @param {string} prop
 * @param {string} value
 * @returns {string | null | undefined} `undefined` when it paints but its colour is not literal
 */
function paintedColor(prop, value) {
    const v = value.replace(/\s*!important\s*$/, "").trim();
    if (/^(?:none|0|transparent|inherit|initial|unset)$/i.test(v)) return null;
    if (
        /\b(?:none|hidden)\b/i.test(v) &&
        !prop.endsWith("-color") &&
        !prop.startsWith("background")
    ) {
        return null;
    }
    if (/url\(|gradient\(/i.test(v)) return undefined;
    return firstColorToken(v) ?? undefined;
}

/**
 * The layers of a `box-shadow`, split on the commas that are not inside parentheses.
 * @param {string} value
 */
function shadowLayers(value) {
    const layers = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < value.length; i++) {
        if (value[i] === "(") depth++;
        else if (value[i] === ")") depth--;
        else if (value[i] === "," && depth === 0) {
            layers.push(value.slice(start, i));
            start = i + 1;
        }
    }
    layers.push(value.slice(start));
    return layers.map((l) => l.trim()).filter(Boolean);
}

/**
 * The sign declarations of a rule, by property, as `[prop, value]` pairs in source order.
 * @param {import("postcss").Rule} rule
 * @param {string[]} props
 */
function signDecls(rule, props) {
    /** @type {Map<string, string>} */
    const out = new Map();
    rule.each((node) => {
        if (node.type === "decl" && props.includes(node.prop)) out.set(node.prop, node.value);
    });
    return out;
}

const HOVER_RE = /:(?:hover|active)(?![\w-])/g;

/**
 * The rule a `:hover`/`:active` state rule refines: same sheet, same selector without them.
 * @param {import("postcss").Root} root
 * @param {string} selector
 * @returns {import("postcss").Rule | null}
 */
function baseStateRule(root, selector) {
    if (!HOVER_RE.test(selector)) return null;
    HOVER_RE.lastIndex = 0;
    const bare = selector.replace(HOVER_RE, "");
    /** @type {import("postcss").Rule | null} */
    let found = null;
    root.walkRules((r) => {
        if (found) return;
        if (r.selectors.some((s) => s.trim().replace(/\s+/g, " ") === bare)) found = r;
    });
    return found;
}

/** @param {string} v */
function weightOf(v) {
    const t = v.replace(/\s*!important\s*$/, "").trim();
    if (/^bold\b/.test(t)) return 700;
    if (/^normal\b/.test(t)) return 400;
    if (/^bolder\b/.test(t)) return Infinity;
    const n = Number.parseInt(t, 10);
    return Number.isFinite(n) ? n : null;
}

/** The marks a state adds to its rest selector, removed to find that rest rule. */
const REST_STRIP = [
    /\[aria-(?:pressed|selected|checked)(?:="(?:true|mixed)")?\]/g,
    /\[aria-current[^\]]*\]/g,
    /:checked/g,
    /\.is-(?:active|selected|on|checked|current)\b/g,
    /--(?:active|selected|on|checked|current)\b/g,
    /\.(?:active|selected)\b/g,
    HOVER_RE,
];

/**
 * The weight of the rest rule a state departs from — same sheet, the selector with its state
 * marks removed (`.x--active` → `.x`, `.x.x--on` → `.x`). 400 when no rest rule sets one.
 * @param {import("postcss").Root} root
 * @param {string} selector
 */
function restWeight(root, selector) {
    let bare = selector;
    for (const re of REST_STRIP) bare = bare.replace(re, "");
    bare = bare.replace(/(\.[\w-]+)\1(?![\w-])/g, "$1").trim();
    let weight = 400;
    root.walkRules((r) => {
        if (!r.selectors.some((s) => s.trim().replace(/\s+/g, " ") === bare)) return;
        r.each((node) => {
            if (node.type !== "decl" || node.prop !== "font-weight") return;
            const w = weightOf(node.value);
            if (w !== null) weight = w;
        });
    });
    return weight;
}

/**
 * Whether a rule draws a sign that is not a colour. A weight counts only when it is bold (600
 * and above) AND departs from the rest rule by 200 at least: 500 → 600 is a weight nobody
 * reads as a state, and a state that keeps the rest's weight tells nothing by it.
 * @param {import("postcss").Rule} rule
 * @param {number} [rest] the rest rule's weight; 400 when unknown
 */
function hasNonColourSign(rule, rest = 400) {
    let found = false;
    rule.each((node) => {
        if (node.type !== "decl") return;
        if (node.prop === "font-weight") {
            const w = weightOf(node.value);
            if (w !== null && w >= 600 && w - rest >= 200) found = true;
        }
        if (node.prop.startsWith("text-decoration") && !/^none\b/.test(node.value.trim())) {
            found = true;
        }
    });
    return found;
}

/**
 * Whether a focus rule takes the outline away and leaves no sign that is not a colour either.
 * @param {import("postcss").Rule} rule
 * @param {string} selector
 */
function removesFocusRing(rule, selector) {
    if (!FOCUS_MARK.test(selector) || hasNonColourSign(rule)) return false;
    let removed = false;
    rule.each((node) => {
        if (node.type === "decl" && node.prop === "outline") {
            removed = /^(?:none|0)\b/.test(node.value.trim());
        }
    });
    return removed;
}

/**
 * Whether the sheets carry the accessibility FLOOR: a rule on every GeoLeaf element's
 * `:focus-visible` that draws an outline in the focus-ring token (`core/src/css/geoleaf-a11y.css`).
 *
 * 🛑 With the floor, a focus rule that does not take the outline away is NOT judged on its own
 * signs alone: the floor's outline is drawn too, in the lowest layer, and it is the sign a
 * keyboard user sees. Without this, the gate kept judging a background-only focus rule at
 * 1.39:1 while the browser drew a 3:1 ring around it — a defect the gate could no longer see
 * fixed. Detected in the sheets, never assumed: remove the floor and those rules are findings
 * again.
 * @param {Map<string, import("postcss").Root>} parsed
 */
function hasFocusFloor(parsed) {
    let found = false;
    for (const root of parsed.values()) {
        root.walkRules((rule) => {
            if (found || !rule.selector.includes('[class^="gl-"]')) return;
            if (!/:focus-visible/.test(rule.selector)) return;
            rule.each((node) => {
                if (
                    node.type === "decl" &&
                    node.prop === "outline" &&
                    /var\(--gl-color-focus-ring\b/.test(node.value) &&
                    rule.parent?.type !== "atrule"
                ) {
                    found = true;
                }
            });
        });
    }
    return found;
}

/**
 * Whether a rule takes the outline away — the one thing the focus floor cannot survive.
 * @param {import("postcss").Rule} rule
 */
function dropsOutline(rule) {
    let dropped = false;
    rule.each((node) => {
        if (node.type !== "decl") return;
        if (node.prop === "outline" || node.prop === "outline-style") {
            dropped = /^(?:none|0|hidden)\b/.test(node.value.trim());
        }
    });
    return dropped;
}

/**
 * The worst ratio of one colour against what it is drawn on, in one context.
 * @param {string} color
 * @param {import("./css-contrast.cjs").Tokens} tokens
 * @returns {number | null}
 */
function worstOnGrounds(color, tokens) {
    const fg = resolveColor(color, tokens);
    if (!fg) return null;
    let worst = Infinity;
    for (const g of color === ON_BAR.token ? ON_BAR.grounds : GROUNDS) {
        const bg = resolveColor(`var(${g})`, tokens);
        if (!bg) return null;
        worst = Math.min(worst, contrast(over(fg, bg), bg));
    }
    return worst;
}

/**
 * @typedef {{ key: string, where: string, cls: "field" | "state", ratio: number,
 *   context: string, detail: string }} NonTextFinding
 */

/**
 * Judge one rule's signs in every context; the rule fails in a context when its best sign is
 * under 3:1 there. Returns the worst failing context, `null` when it passes, or `"unjudged"`.
 * @param {Array<{ prop: string, color: string }>} signs
 * @param {string} selector
 * @param {import("./css-contrast.cjs").Context[]} contexts
 */
function judgeSigns(signs, selector, contexts) {
    const only = /\.gl-theme-dark\b/.test(selector)
        ? "dark"
        : /\.gl-theme-light\b/.test(selector)
          ? "light"
          : null;
    /** @type {{ ratio: number, context: string, sign: string } | null} */
    let worst = null;
    /** @type {string | null} */
    let fillOnlyIn = null;
    let judged = false;
    for (const ctx of contexts) {
        if (only && ctx.theme !== only) continue;
        let best = -1;
        let bestSign = "";
        let contour = false;
        for (const s of signs) {
            const r = worstOnGrounds(s.color, ctx.tokens);
            if (r === null) continue;
            judged = true;
            if (r >= MIN_RATIO && !FILL_PROPS.includes(s.prop)) contour = true;
            if (r > best) {
                best = r;
                bestSign = `${s.prop}: ${s.color}`;
            }
        }
        if (best >= 0 && best < MIN_RATIO && (!worst || best < worst.ratio)) {
            worst = { ratio: best, context: ctx.label, sign: bestSign };
        }
        if (best >= MIN_RATIO && !contour && !fillOnlyIn) fillOnlyIn = ctx.label;
    }
    if (!judged) return "unjudged";
    return { worst, fillOnlyIn };
}

/**
 * Find the field and state rules of every sheet and compute their non-text contrast.
 * @param {Map<string, import("postcss").Root>} parsed
 * @param {import("./css-contrast.cjs").Context[]} contexts
 * @returns {{ findings: NonTextFinding[], colourOnly: NonTextFinding[],
 *   judged: { field: number, state: number }, unjudged: string[] }}
 */
function judgeNonText(parsed, contexts) {
    /** @type {NonTextFinding[]} */
    const findings = [];
    /** @type {NonTextFinding[]} */
    const colourOnly = [];
    /** @type {string[]} */
    const unjudged = [];
    const judged = { field: 0, state: 0 };
    const floor = hasFocusFloor(parsed);

    for (const [file, root] of parsed) {
        root.walkRules((rule) => {
            const where = `${rel(file)}:${rule.source?.start?.line ?? 0}`;
            for (const raw of rule.selectors) {
                const selector = raw.trim().replace(/\s+/g, " ");
                if (PSEUDO_ELEMENT_RE.test(selector)) continue;
                const isState = isStateSelector(selector);
                const isField = !isState && isFieldSelector(selector);
                if (!isState && !isField) continue;

                const props = isState
                    ? [...FILL_PROPS, ...BORDER_PROPS, ...OUTLINE_PROPS, ...SHADOW_PROPS]
                    : BORDER_PROPS;
                /** @type {Array<{ prop: string, color: string }>} */
                const signs = [];
                let opaque = false;
                const base = isState ? baseStateRule(root, selector) : null;
                const decls = new Map([
                    ...(base ? signDecls(base, props) : []),
                    ...signDecls(rule, props),
                ]);
                for (const [prop, value] of decls) {
                    const values = SHADOW_PROPS.includes(prop) ? shadowLayers(value) : [value];
                    for (const v of values) {
                        const c = paintedColor(prop, v);
                        if (c === undefined) opaque = true;
                        else if (c !== null) signs.push({ prop, color: c });
                    }
                }
                // The floor's outline is drawn on this focus too, unless the rule takes it away.
                if (floor && FOCUS_MARK.test(selector) && !dropsOutline(rule)) {
                    signs.push({ prop: "outline (floor)", color: "var(--gl-color-focus-ring)" });
                }
                if (signs.length === 0) {
                    if (opaque) unjudged.push(`${where}  ${selector} — colour not a literal`);
                    else if (removesFocusRing(rule, selector)) {
                        judged.state++;
                        findings.push({
                            key: `${rel(file)} :: ${selector} :: state`,
                            where,
                            cls: "state",
                            ratio: 1,
                            context: "every context",
                            detail: "outline removed, no sign in its place",
                        });
                    }
                    continue;
                }
                const rest = isState ? restWeight(root, selector) : 400;
                if (
                    isState &&
                    (hasNonColourSign(rule, rest) || (base && hasNonColourSign(base, rest)))
                ) {
                    judged.state++;
                    continue;
                }
                const verdict = judgeSigns(signs, selector, contexts);
                if (verdict === "unjudged") {
                    unjudged.push(`${where}  ${selector} — colour not a literal`);
                    continue;
                }
                const cls = isState ? "state" : "field";
                judged[cls]++;
                const { worst, fillOnlyIn } = verdict;
                if (worst) {
                    findings.push({
                        key: `${rel(file)} :: ${selector} :: ${cls}`,
                        where,
                        cls,
                        ratio: worst.ratio,
                        context: worst.context,
                        detail: worst.sign,
                    });
                } else if (isState && fillOnlyIn && !FOCUS_MARK.test(selector)) {
                    colourOnly.push({
                        key: `${rel(file)} :: ${selector} :: colour`,
                        where,
                        cls: "state",
                        ratio: 0,
                        context: fillOnlyIn,
                        detail: "only its fill reaches 3:1 — no contour, weight or decoration",
                    });
                }
            }
        });
    }
    return { findings, colourOnly, judged, unjudged };
}

module.exports = { judgeNonText, NONTEXT_MIN_RATIO: MIN_RATIO };
