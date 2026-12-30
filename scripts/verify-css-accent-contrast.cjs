#!/usr/bin/env node
"use strict";

/**
 * verify-css-accent-contrast.cjs — Text-on-accent contrast gate, for every published stylesheet.
 *
 * Fails when a rule paints its background with the theme accent (`--gl-color-accent`,
 * `--gl-color-accent-hover`) or the danger, and writes on it a text colour that does not reach 4.5:1 — in ANY
 * theme (none, light, dark) under ANY palette the core declares.
 *
 * ── What it catches that nothing else does ────────────────────────────────────
 * `verify-css-tokens.cjs` judges that a token EXISTS, not that it can be READ on its background.
 * The defect is a pairing: `--gl-color-text-inverse`, `--gl-color-bg-surface` or a literal `#fff`
 * on an accent that the light theme makes pale — 1.39:1 on the primary button of the offline
 * window, green through every other gate. The theme declares the colour that reads on its
 * accent, `--gl-color-accent-contrast`; this gate is what holds a sheet to it, by computing the
 * ratio rather than by naming a forbidden token — half the faulty rules wrote a literal.
 *
 * ── How a theme context is resolved ───────────────────────────────────────────
 * Custom properties INHERIT: a declaration on `<body>` wins over one on `<html>` whatever the
 * specificity of either selector. The token blocks therefore stack by ELEMENT, not by cascade
 * order: `:root` then `:root[data-gl-palette]` on the root element, then `.gl-theme-*` and
 * `:root[data-gl-palette] .gl-theme-*` on the body. That is why a dark palette that does not
 * redeclare `--gl-color-accent-contrast` reads the base dark theme's, not its own root's.
 *
 * ── The reverse pairing: the accent AS a text colour ──────────────────────────
 * The accent is a FILL. Written as a text colour on a surface it fails in seven theme contexts
 * out of nine — 1.46:1 in the light theme, 2.80:1 with no theme class at all. Two rules:
 *
 *   · no rule may write `color: var(--gl-color-accent…)`. The text counterpart is
 *     `--gl-color-accent-text`, which each theme sets to what reads on ITS surfaces;
 *   · that token is computed, in every context, against the three backgrounds an accent text
 *     sits on: the surface, the muted surface, and the accent's own soft veil over the
 *     surface (the « active item » look).
 *
 * ── The accent as an outline ──────────────────────────────────────────────────
 * A focus ring is a graphical object that IS the sign of a state: 3:1 against its ground
 * (WCAG 1.4.11), where the accent reaches 1.46:1 in the light theme. No rule may write
 * `outline: … var(--gl-color-accent…)`; the ring is `--gl-color-focus-ring`, computed in every
 * context against the surface and the muted surface. The accent may stay as the FALLBACK of
 * that read, for a sheet loaded under an older core.
 *
 * ── The status colours, danger and success ────────────────────────────────────
 * Both are written as TEXT on a surface. Declared once on the root they read on the light
 * surfaces only: 4.22:1 and 4.10:1 on the dark theme's black. Each is computed, in every
 * context, against the surface, the muted surface and, for the danger, its own veil over the
 * surface. A rule that FILLS with the danger is judged like one that fills with the accent.
 * The muted text colour, `--gl-color-text-muted`, is judged the same way: it is read by close
 * to a hundred declarations, and two palettes left it at 3.98:1 on their tinted surface.
 *
 * ── The placeholder ───────────────────────────────────────────────────────────
 * Text too, at 4.5:1 on the surfaces, its `opacity` multiplied into its colour: a muted grey
 * faded to 0.7 read at 2.7:1. See the section that judges it below.
 *
 * ── Non-text contrast: field borders and state signs ──────────────────────────
 * A border in general is a decoration as often as it is the only sign of a state, and nothing
 * in a stylesheet tells the two apart. Two places can be told apart by their SELECTOR: the
 * border of a text-entry control, and a rule that carries a state (`[aria-pressed="true"]`,
 * `:checked`, a `--active` modifier…). Both are held to 3:1 against the surfaces
 * (WCAG 1.4.11) by `scripts/lib/css-nontext-contrast.cjs`, which says what counts as a sign.
 * Any other border stays unjudged.
 *
 * ── What it does NOT judge, and prints ────────────────────────────────────────
 *   · a rule with an accent background and no text colour of its own, when the same selector
 *     without its state pseudo-classes declares none either — the text is carried by a child
 *     (a modal header and its title). An accessibility scan of the open surface covers that;
 *   · a text colour it cannot resolve to a literal (`inherit`, `currentColor`, `color-mix()`);
 *   · CSS written as a string in a `.ts` file — counted, not parsed.
 *
 * Two regimes. The text, focus-ring and accent-as-text classes have NO baseline: their floor is
 * a hard zero, a new violation is a new unreadable control. The non-text class was born with
 * its defects in place: they sit in `scripts/.baselines/css-nontext-contrast.json`, a freeze
 * that only shrinks (see the section that reads it below).
 *
 * Usage:  node scripts/verify-css-accent-contrast.cjs [--update-baseline]
 *         --update-baseline  rewrite the non-text freeze; it removes fixed keys, refuses new ones
 */

const fs = require("fs");
const path = require("path");
const { ROOT } = require("./lib/packages.cjs");
const {
    loadThemeSheets,
    resolveColor,
    over,
    contrast,
    ownDecl,
    rel,
} = require("./lib/css-contrast.cjs");
const { judgeNonText, NONTEXT_MIN_RATIO } = require("./lib/css-nontext-contrast.cjs");

const MIN_RATIO = 4.5;
const ACCENT_BG_RE = /^var\(\s*(--gl-color-(?:accent(?:-hover)?|danger))\s*[,)]/;
const ACCENT_AS_TEXT_RE = /^var\(\s*--gl-color-accent\s*[,)]/;
const ACCENT_TEXT = "--gl-color-accent-text";
/**
 * The status colours written as text, and the veil of their own each is written on, if any;
 * the muted text colour with them, written as text on the same surfaces.
 */
const STATUS_TEXT = [
    { token: "--gl-color-danger", veil: "--gl-color-danger-alpha" },
    { token: "--gl-color-success", veil: null },
    { token: "--gl-color-warning", veil: null },
    { token: "--gl-color-info", veil: null },
    { token: "--gl-color-text-muted", veil: null },
];
/** WCAG 1.4.11 — a graphical object that conveys a state, against what it is drawn on. */
const MIN_GRAPHIC_RATIO = 3;
const FOCUS_RING = "--gl-color-focus-ring";
/**
 * The FIRST token an outline reads. The accent nested as the fallback of another read
 * (`var(--gl-color-focus-ring, var(--gl-color-accent))`) is not the colour the outline takes.
 */
const FIRST_VAR_RE = /var\(\s*(--[\w-]+)/;
const TS_ACCENT_BG_RE = /background(?:-color)?\s*:\s*var\(\s*--gl-color-accent(?:-hover)?\s*[,)]/;
const STATE_PSEUDO_RE =
    /:(?:hover|focus-visible|focus-within|focus|active|not\([^)]*\)|disabled|enabled)/g;

const { cssFiles, tsFiles, parsed, blocks, paletteNames, contexts } = loadThemeSheets();

/** @typedef {import("./lib/css-contrast.cjs").Rgba} Rgba */

if (!blocks.root["--gl-color-accent"] || !blocks.theme.dark["--gl-color-accent"]) {
    console.error(
        "❌ [CSS-ACCENT-CONTRAST] no theme block declares `--gl-color-accent` — the gate would judge nothing. The theme sheet moved or its selectors changed."
    );
    process.exit(1);
}
if (paletteNames.length === 0) {
    console.error(
        '❌ [CSS-ACCENT-CONTRAST] no `:root[data-gl-palette="…"]` block found — the palettes would go unjudged. Their selectors changed.'
    );
    process.exit(1);
}

// ── Judging ───────────────────────────────────────────────────────────────────
/** @type {string[]} */
const violations = [];
/** @type {string[]} */
const unjudged = [];
let judgedRules = 0;
let judgedPairs = 0;

for (const [file, root] of parsed) {
    /** Text colour by exact selector, for the rules that inherit it from their resting state. */
    /** @type {Map<string, string>} */
    const colorBySelector = new Map();
    root.walkRules((rule) => {
        const color = ownDecl(rule, ["color"]);
        if (color === null) return;
        for (const s of rule.selectors) colorBySelector.set(s.trim(), color);
    });

    root.walkRules((rule) => {
        const bg = ownDecl(rule, ["background", "background-color"]);
        if (bg === null) return;
        const bgToken = ACCENT_BG_RE.exec(bg);
        if (!bgToken) return;
        const where = `${rel(file)}:${rule.source?.start?.line ?? 0}`;
        const ownColor = ownDecl(rule, ["color"]);

        for (const rawSelector of rule.selectors) {
            const selector = rawSelector.trim();
            const resting = selector.replace(STATE_PSEUDO_RE, "").trim();
            const color = ownColor ?? colorBySelector.get(resting) ?? null;
            if (color === null) {
                unjudged.push(`${where}  ${selector} — no text colour on the rule`);
                continue;
            }
            const only = /\.gl-theme-dark\b/.test(selector)
                ? "dark"
                : /\.gl-theme-light\b/.test(selector)
                  ? "light"
                  : null;
            let judged = false;
            for (const ctx of contexts) {
                if (only && ctx.theme !== only) continue;
                const bgRgba = resolveColor(`var(${bgToken[1]})`, ctx.tokens);
                const fgRgba = resolveColor(color, ctx.tokens);
                if (!bgRgba || !fgRgba) continue;
                judged = true;
                judgedPairs++;
                const ratio = contrast(fgRgba, bgRgba);
                if (ratio < MIN_RATIO) {
                    violations.push(
                        `${where}  ${selector}\n      ${color} on ${bgToken[1]} — ${ratio.toFixed(2)}:1 under ${ctx.label}`
                    );
                }
            }
            if (judged) judgedRules++;
            else unjudged.push(`${where}  ${selector} — text colour \`${color}\` is not a literal`);
        }
    });
}

// ── The accent as a text colour ───────────────────────────────────────────────
let accentTextReads = 0;
for (const [file, root] of parsed) {
    root.walkDecls("color", (d) => {
        const value = d.value.trim();
        if (value.startsWith(`var(${ACCENT_TEXT}`)) accentTextReads++;
        if (!ACCENT_AS_TEXT_RE.test(value)) return;
        const rule = /** @type {import("postcss").Rule} */ (d.parent);
        violations.push(
            `${rel(file)}:${d.source?.start?.line ?? 0}  ${rule.selector?.split("\n").join(" ") ?? "?"}\n      the accent is written as a TEXT colour — read \`var(${ACCENT_TEXT})\`, the accent is a fill`
        );
    });
}
let accentTextPairs = 0;
for (const ctx of contexts) {
    const fg = resolveColor(`var(${ACCENT_TEXT})`, ctx.tokens);
    if (!fg) {
        violations.push(
            `theme context ${ctx.label}\n      \`${ACCENT_TEXT}\` is not declared, or not a literal`
        );
        continue;
    }
    const surface = resolveColor("var(--gl-color-bg-surface)", ctx.tokens);
    const muted = resolveColor("var(--gl-color-bg-surface-muted)", ctx.tokens);
    const soft = resolveColor("var(--gl-color-accent-soft)", ctx.tokens);
    /** @type {Array<[string, Rgba | null]>} */
    const grounds = [
        ["--gl-color-bg-surface", surface],
        ["--gl-color-bg-surface-muted", muted],
        ["--gl-color-accent-soft over the surface", soft && surface ? over(soft, surface) : null],
    ];
    for (const [name, bg] of grounds) {
        if (!bg) {
            violations.push(`theme context ${ctx.label}\n      \`${name}\` does not resolve`);
            continue;
        }
        accentTextPairs++;
        const ratio = contrast(fg, bg);
        if (ratio < MIN_RATIO) {
            violations.push(
                `theme context ${ctx.label}\n      \`${ACCENT_TEXT}\` on ${name} — ${ratio.toFixed(2)}:1`
            );
        }
    }
}

// ── The header bar: its text, and the text of its open tab ───────────────────
for (const ctx of contexts) {
    for (const [text, ground] of [
        ["--gl-color-bar-text", "--gl-color-bar"],
        ["--gl-color-bar-on-text", "--gl-color-bar-on"],
    ]) {
        const fg = resolveColor(`var(${text})`, ctx.tokens);
        const bg = resolveColor(`var(${ground})`, ctx.tokens);
        const ratio = fg && bg ? contrast(fg, bg) : 0;
        if (ratio < MIN_RATIO) {
            violations.push(
                `theme context ${ctx.label}\n      \`${text}\` on ${ground} — ${ratio.toFixed(2)}:1`
            );
        }
    }
}

// ── The status colours as text ────────────────────────────────────────────────
let statusPairs = 0;
for (const ctx of contexts) {
    const surface = resolveColor("var(--gl-color-bg-surface)", ctx.tokens);
    const muted = resolveColor("var(--gl-color-bg-surface-muted)", ctx.tokens);
    for (const { token, veil } of STATUS_TEXT) {
        const fg = resolveColor(`var(${token})`, ctx.tokens);
        const soft = veil ? resolveColor(`var(${veil})`, ctx.tokens) : null;
        /** @type {Array<[string, Rgba | null]>} */
        const grounds = [
            ["--gl-color-bg-surface", surface],
            ["--gl-color-bg-surface-muted", muted],
        ];
        if (veil) {
            grounds.push([
                `${veil} over the surface`,
                soft && surface ? over(soft, surface) : null,
            ]);
        }
        for (const [name, bg] of grounds) {
            if (!fg || !bg) {
                violations.push(
                    `theme context ${ctx.label}\n      \`${token}\` on ${name} does not resolve`
                );
                continue;
            }
            statusPairs++;
            const ratio = contrast(fg, bg);
            if (ratio < MIN_RATIO) {
                violations.push(
                    `theme context ${ctx.label}\n      \`${token}\` on ${name} — ${ratio.toFixed(2)}:1`
                );
            }
        }
    }
}

// ── The accent as an outline ────────────────────────────────────────────────
// An outline is the ring a focused or targeted control is drawn with: a graphical object that
// IS the sign of a state, held to 3:1 against what it is drawn on. The accent, a fill, reaches
// 1.46:1 on the light theme's surface. `--gl-color-focus-ring` is the token every theme sets
// for that job; a sheet may keep the accent as the FALLBACK of that read, for an older core.
let focusRingReads = 0;
for (const [file, root] of parsed) {
    root.walkDecls(/^outline(-color)?$/, (d) => {
        const value = d.value.trim();
        if (value.includes(`var(${FOCUS_RING}`)) focusRingReads++;
        if (FIRST_VAR_RE.exec(value)?.[1] !== "--gl-color-accent") return;
        const rule = /** @type {import("postcss").Rule} */ (d.parent);
        violations.push(
            `${rel(file)}:${d.source?.start?.line ?? 0}  ${rule.selector?.split("\n").join(" ") ?? "?"}\n      the accent is written as an OUTLINE — read \`var(${FOCUS_RING}, …)\`, the ring each theme sets to be seen on its surfaces`
        );
    });
}
let focusRingPairs = 0;
for (const ctx of contexts) {
    const ring = resolveColor(`var(${FOCUS_RING})`, ctx.tokens);
    if (!ring) {
        violations.push(
            `theme context ${ctx.label}\n      \`${FOCUS_RING}\` is not declared, or not a literal`
        );
        continue;
    }
    for (const name of ["--gl-color-bg-surface", "--gl-color-bg-surface-muted"]) {
        const bg = resolveColor(`var(${name})`, ctx.tokens);
        if (!bg) {
            violations.push(`theme context ${ctx.label}\n      \`${name}\` does not resolve`);
            continue;
        }
        focusRingPairs++;
        const ratio = contrast(ring, bg);
        if (ratio < MIN_GRAPHIC_RATIO) {
            violations.push(
                `theme context ${ctx.label}\n      \`${FOCUS_RING}\` on ${name} — ${ratio.toFixed(2)}:1, under ${MIN_GRAPHIC_RATIO}:1`
            );
        }
    }
}

// ── The placeholder as text ─────────────────────────────────────────────────
// A placeholder is text, held to 4.5:1 (WCAG 1.4.3) on the field it sits in — a surface. A
// sheet that fades it with `opacity` fades the ratio with it: `--gl-color-text-muted` at 0.7
// fell to about 2.9:1 on white. The opacity multiplies the colour's alpha before it is laid
// over the ground. Limit: a field with no placeholder rule of its own takes the floor's
// (`geoleaf-a11y.css`), which is judged here like any other.
let placeholderPairs = 0;
for (const [file, root] of parsed) {
    root.walkRules((rule) => {
        if (!rule.selector.includes("::placeholder")) return;
        const color = ownDecl(rule, ["color"]);
        if (color === null) return;
        const opacity = Number.parseFloat(ownDecl(rule, ["opacity"]) ?? "1");
        const where = `${rel(file)}:${rule.source?.start?.line ?? 0}`;
        const selector = rule.selector.split("\n").join(" ");
        const only = /\.gl-theme-dark\b/.test(selector)
            ? "dark"
            : /\.gl-theme-light\b/.test(selector)
              ? "light"
              : null;
        for (const ctx of contexts) {
            if (only && ctx.theme !== only) continue;
            const fg = resolveColor(color, ctx.tokens);
            if (!fg) {
                unjudged.push(
                    `${where}  ${selector} — placeholder colour \`${color}\` is not a literal`
                );
                return;
            }
            for (const name of ["--gl-color-bg-surface", "--gl-color-bg-surface-muted"]) {
                const bg = resolveColor(`var(${name})`, ctx.tokens);
                if (!bg) continue;
                placeholderPairs++;
                const ratio = contrast(over([fg[0], fg[1], fg[2], fg[3] * opacity], bg), bg);
                if (ratio < MIN_RATIO) {
                    violations.push(
                        `${where}  ${selector}\n      placeholder ${color}${opacity < 1 ? ` at opacity ${opacity}` : ""} on ${name} — ${ratio.toFixed(2)}:1 under ${ctx.label}`
                    );
                }
            }
        }
    });
}

const tsOutOfScope = tsFiles.filter((f) => TS_ACCENT_BG_RE.test(fs.readFileSync(f, "utf8")));

// ── Non-text contrast: field borders and state signs, under a shrinking freeze ──
// The classes above have a hard zero floor. This one was born with defects in place, so its
// findings are frozen by key (file :: selector :: class, no line number) with their ratio. A key
// that is not frozen is a new defect; a frozen key whose ratio drops is a worse one; a frozen key
// that no longer fires must leave the freeze — `--update-baseline` removes it and refuses to add.
const NONTEXT_FREEZE = path.join(ROOT, "scripts", ".baselines", "css-nontext-contrast.json");
const nonText = judgeNonText(parsed, contexts);
/** @type {Record<string, number> | null} */
let frozen = null;
if (fs.existsSync(NONTEXT_FREEZE)) {
    frozen = JSON.parse(fs.readFileSync(NONTEXT_FREEZE, "utf8")).entries;
}
/** @type {Record<string, number>} */
const current = {};
for (const f of nonText.findings) {
    current[f.key] = Math.min(current[f.key] ?? Infinity, Number(f.ratio.toFixed(2)));
}
if (process.argv.includes("--update-baseline")) {
    const grown = frozen ? Object.keys(current).filter((k) => !(k in frozen)) : [];
    if (grown.length > 0) {
        console.error(
            `❌ [CSS-NONTEXT-CONTRAST] refusing to freeze ${grown.length} new defect(s) — the freeze only shrinks:\n${grown.map((k) => `  ❌ ${k}`).join("\n")}`
        );
        process.exit(1);
    }
    /** @type {Record<string, number>} */
    const entries = {};
    for (const k of Object.keys(current).sort()) entries[k] = current[k];
    fs.writeFileSync(
        NONTEXT_FREEZE,
        `${JSON.stringify(
            {
                _comment:
                    "Contraste non textuel (WCAG 1.4.11) des bordures de champ et des signes d'état, à 3:1 contre la surface et la surface atténuée, dans chaque contexte de thème. Gel DÉCROISSANT, clé fichier :: sélecteur :: classe, valeur = pire ratio mesuré. Une clé neuve rougit, un ratio qui baisse rougit, une clé corrigée doit sortir du gel : --update-baseline la retire et refuse toute entrée neuve. Ce que le gel ne prouve PAS : qu'un état signalé par un autre élément que la règle (icône, texte) est perçu — seule la relecture du rendu le dit.",
                _generated: "node scripts/verify-css-accent-contrast.cjs --update-baseline",
                count: Object.keys(entries).length,
                entries,
            },
            null,
            4
        )}\n`,
        "utf8"
    );
    console.log(
        `✅ [CSS-NONTEXT-CONTRAST] freeze written: ${Object.keys(entries).length} entr(y/ies) — ${rel(NONTEXT_FREEZE)}`
    );
    process.exit(0);
}
if (!frozen) {
    violations.push(
        `${rel(NONTEXT_FREEZE)} is missing — the non-text freeze would judge against nothing`
    );
    frozen = {};
}
for (const f of nonText.findings) {
    const was = frozen[f.key];
    if (was === undefined) {
        violations.push(
            `${f.where}  ${f.key.split(" :: ")[1]}\n      ${f.cls === "field" ? "field border" : "state sign"} \`${f.detail}\` — ${f.ratio.toFixed(2)}:1 under ${f.context}, under ${NONTEXT_MIN_RATIO}:1 (new, not in the freeze)`
        );
    } else if (current[f.key] < was - 0.005) {
        violations.push(
            `${f.where}  ${f.key.split(" :: ")[1]}\n      ${f.cls} sign fell from ${was}:1 to ${current[f.key]}:1 under ${f.context}`
        );
    }
}
for (const k of Object.keys(frozen)) {
    if (!(k in current)) {
        violations.push(
            `${k}\n      fixed, still frozen — run \`node scripts/verify-css-accent-contrast.cjs --update-baseline\` to shrink the freeze`
        );
    }
}

// A state told by its fill alone (WCAG 1.4.1): no freeze, the floor is zero.
for (const f of nonText.colourOnly) {
    violations.push(
        `${f.where}  ${f.key.split(" :: ")[1]}\n      state told by colour alone under ${f.context}: ${f.detail}`
    );
}

const line = "─".repeat(72);
console.log(line);
if (judgedRules === 0) {
    console.error(
        "❌ [CSS-ACCENT-CONTRAST] no rule with an accent background was judged — the gate reads nothing. Check the accent token names."
    );
    console.log(line);
    process.exit(1);
}
const scope = `${cssFiles.length} sheet(s), ${judgedRules} accent surface(s), ${contexts.length} theme context(s) (${contexts.map((c) => c.label).join(", ")}), ${judgedPairs} pair(s) computed`;
if (violations.length > 0) {
    console.error(
        `❌ [CSS-ACCENT-CONTRAST] ${violations.length} defect(s) — a text under ${MIN_RATIO}:1, the accent used as a text colour, or a non-text sign under ${NONTEXT_MIN_RATIO}:1 outside the freeze`
    );
    for (const v of violations) console.error(`  ❌ ${v}`);
    console.error(
        "\n    Pair an accent background with `var(--gl-color-accent-contrast)`, a danger one with\n    `var(--gl-color-danger-contrast)`. If the pair fails in ONE\n    context only, the theme block of that context is missing the token."
    );
} else {
    console.log(
        `✅ [CSS-ACCENT-CONTRAST] every text on an accent or danger background, the accent's text colour, the status and muted colours and the placeholders on every surface reach ${MIN_RATIO}:1, every focus ring ${MIN_GRAPHIC_RATIO}:1, and no field border or state sign is under ${NONTEXT_MIN_RATIO}:1 beyond the freeze`
    );
}
console.log(
    `    non-text (${NONTEXT_MIN_RATIO}:1) : ${nonText.judged.field} field rule(s) and ${nonText.judged.state} state rule(s) computed, ${nonText.findings.length} under the floor, ${nonText.colourOnly.length} told by colour alone, ${Object.keys(frozen).length} frozen, ${nonText.unjudged.length} not a literal`
);
console.log(`    ${scope}`);
console.log(
    `    \`${ACCENT_TEXT}\` : read by ${accentTextReads} declaration(s), computed on ${accentTextPairs} ground(s) across the contexts`
);
console.log(
    `    \`${FOCUS_RING}\` : read by ${focusRingReads} outline(s), computed on ${focusRingPairs} ground(s) at ${MIN_GRAPHIC_RATIO}:1`
);
console.log(
    `    placeholders : computed on ${placeholderPairs} ground(s) as text at ${MIN_RATIO}:1\n    status colours (${STATUS_TEXT.map((t) => t.token).join(", ")}) : computed on ${statusPairs} ground(s) as text`
);
if (unjudged.length > 0) {
    console.log(`    ↳ not judged (${unjudged.length}) — text carried elsewhere than the rule:`);
    for (const u of unjudged) console.log(`        ${u}`);
}
if (tsOutOfScope.length > 0) {
    console.log(
        `    ↳ out of scope: ${tsOutOfScope.length} \`.ts\` file(s) write an accent background in a CSS string — ${tsOutOfScope.map(rel).join(", ")}`
    );
}
console.log(line);
process.exit(violations.length > 0 ? 1 : 0);
