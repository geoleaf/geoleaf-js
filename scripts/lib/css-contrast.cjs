"use strict";

/**
 * css-contrast.cjs — Theme contexts and colour arithmetic for the contrast gate.
 *
 * Read by `scripts/verify-css-accent-contrast.cjs`. It parses every stylesheet under each
 * package's `src/`, stacks the theme token blocks into the contexts a page can be in (palette ×
 * none/light/dark), and resolves a CSS colour value to RGBA inside one context. It judges
 * nothing: the verdicts, and what each one counts, stay in the gate.
 *
 * ── How a theme context is resolved ───────────────────────────────────────────
 * Custom properties INHERIT: a declaration on `<body>` wins over one on `<html>` whatever the
 * specificity of either selector. The token blocks therefore stack by ELEMENT, not by cascade
 * order: `:root` then `:root[data-gl-palette]` on the root element, then `.gl-theme-*` and
 * `:root[data-gl-palette] .gl-theme-*` on the body. That is why a dark palette that does not
 * redeclare a token reads the base dark theme's, not its own root's.
 *
 * Literals and `color-mix(in srgb, …)` of literals resolve: `inherit`, `currentColor` and any other
 * function return `null`, and the caller counts them as unjudged rather than guessing.
 */

const fs = require("fs");
const path = require("path");
const postcss = require("postcss");
const { all, ROOT } = require("./packages.cjs");

const SKIP_DIR = new Set(["node_modules", "dist", "coverage", "docs", "__tests__", "__mocks__"]);

/**
 * Recursively collect the files with a given extension under a directory.
 * @param {string} dir
 * @param {string} ext
 * @param {string[]} out
 */
function walk(dir, ext, out) {
    /** @type {import("fs").Dirent[]} */
    let ents;
    try {
        ents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
        return;
    }
    for (const e of ents) {
        if (e.isDirectory()) {
            if (!SKIP_DIR.has(e.name)) walk(path.join(dir, e.name), ext, out);
        } else if (e.isFile() && e.name.endsWith(ext)) {
            out.push(path.join(dir, e.name));
        }
    }
}

/** @param {string} f */
const rel = (f) => path.relative(ROOT, f).split(path.sep).join("/");

/** @typedef {Record<string, string>} Tokens */
/** @typedef {{ label: string, theme: string, tokens: Tokens }} Context */
/** @typedef {[number, number, number, number]} Rgba */

const SEL_ROOT = /^:root$/;
const SEL_THEME = /^\.gl-theme-(light|dark)$/;
const SEL_PALETTE = /^:root\[data-gl-palette="([a-z0-9-]+)"\]$/;
const SEL_PALETTE_THEME = /^:root\[data-gl-palette="([a-z0-9-]+)"\]\s+\.gl-theme-(light|dark)$/;

/** @param {import("postcss").Rule} rule */
function insideMedia(rule) {
    /** @type {import("postcss").Node | undefined} */
    let p = rule.parent;
    while (p) {
        if (p.type === "atrule" && /** @type {import("postcss").AtRule} */ (p).name === "media") {
            return true;
        }
        p = p.parent;
    }
    return false;
}

/**
 * Parse every sheet and stack the theme token blocks into contexts.
 * @returns {{ cssFiles: string[], tsFiles: string[], parsed: Map<string, import("postcss").Root>,
 *   blocks: { root: Tokens, theme: Record<string, Tokens>, palettes: Record<string, { root: Tokens, theme: Record<string, Tokens> }> },
 *   paletteNames: string[], contexts: Context[] }}
 */
function loadThemeSheets() {
    /** @type {string[]} */
    const cssFiles = [];
    /** @type {string[]} */
    const tsFiles = [];
    for (const pkg of all()) {
        walk(path.join(pkg.absDir, "src"), ".css", cssFiles);
        walk(path.join(pkg.absDir, "src"), ".ts", tsFiles);
    }

    /** @type {{ root: Tokens, theme: Record<string, Tokens>, palettes: Record<string, { root: Tokens, theme: Record<string, Tokens> }> }} */
    const blocks = { root: {}, theme: { light: {}, dark: {} }, palettes: {} };
    /** @param {string} name */
    const paletteBlock = (name) => {
        if (!blocks.palettes[name]) {
            blocks.palettes[name] = { root: {}, theme: { light: {}, dark: {} } };
        }
        return blocks.palettes[name];
    };
    /** @param {string} selector @returns {Tokens | null} */
    const bagFor = (selector) => {
        let m;
        if (SEL_ROOT.test(selector)) return blocks.root;
        if ((m = SEL_THEME.exec(selector))) return blocks.theme[m[1]];
        if ((m = SEL_PALETTE.exec(selector))) return paletteBlock(m[1]).root;
        if ((m = SEL_PALETTE_THEME.exec(selector))) return paletteBlock(m[1]).theme[m[2]];
        return null;
    };

    /** @type {Map<string, import("postcss").Root>} */
    const parsed = new Map();
    for (const f of cssFiles) {
        const root = postcss.parse(fs.readFileSync(f, "utf8"), { from: f });
        parsed.set(f, root);
        root.walkRules((rule) => {
            if (insideMedia(rule)) return;
            for (const selector of rule.selectors) {
                const bag = bagFor(selector.trim());
                if (!bag) continue;
                rule.walkDecls(/^--gl-/, (d) => {
                    bag[d.prop] = d.value.trim();
                });
            }
        });
    }

    const paletteNames = Object.keys(blocks.palettes).sort();
    /** @type {Context[]} */
    const contexts = [];
    for (const palette of [null, ...paletteNames]) {
        for (const theme of ["none", "light", "dark"]) {
            const p = palette ? blocks.palettes[palette] : null;
            contexts.push({
                label: `${palette ?? "default"}/${theme}`,
                theme,
                tokens: {
                    ...blocks.root,
                    ...(p ? p.root : {}),
                    ...(theme === "none" ? {} : blocks.theme[theme]),
                    ...(p && theme !== "none" ? p.theme[theme] : {}),
                },
            });
        }
    }
    return { cssFiles, tsFiles, parsed, blocks, paletteNames, contexts };
}

/** @type {Record<string, Rgba>} */
const NAMED = { white: [255, 255, 255, 1], black: [0, 0, 0, 1], transparent: [0, 0, 0, 0] };

/**
 * Split `var(--x, fallback)` into its name and its fallback, honouring nested parentheses.
 * @param {string} value
 * @returns {{ name: string, fallback: string | null } | null}
 */
function parseVar(value) {
    const m = /^var\(\s*(--[a-z0-9-]+)\s*/i.exec(value);
    if (!m || !value.endsWith(")")) return null;
    const rest = value.slice(m[0].length, -1).trim();
    if (rest === "") return { name: m[1], fallback: null };
    if (!rest.startsWith(",")) return null;
    return { name: m[1], fallback: rest.slice(1).trim() };
}

/**
 * Resolve `color-mix(in srgb, <a> [p%], <b> [q%])`, alpha premultiplied as the browser does.
 * @param {string} value @param {Tokens} tokens @param {number} depth
 * @returns {Rgba | null}
 */
function resolveMix(value, tokens, depth) {
    const m = /^color-mix\(\s*in srgb\s*,([^]*)\)$/i.exec(value);
    if (!m) return null;
    const sides = m[1].split(/,(?![^(]*\))/).map((side) => {
        const text = side.trim();
        const share = /\s([\d.]+)%$/.exec(text);
        const color = resolveColor(share ? text.slice(0, share.index) : text, tokens, depth + 1);
        return color && { color, share: share ? Number(share[1]) / 100 : null };
    });
    const [a, b] = sides;
    if (sides.length !== 2 || !a || !b) return null;
    const shareA = a.share ?? (b.share === null ? 0.5 : 1 - b.share);
    const shareB = b.share ?? 1 - shareA;
    const total = shareA + shareB;
    const wa = (shareA / total) * a.color[3];
    const wb = (shareB / total) * b.color[3];
    const alpha = wa + wb;
    if (alpha === 0) return [0, 0, 0, 0];
    const mix = (/** @type {0 | 1 | 2} */ i) => (a.color[i] * wa + b.color[i] * wb) / alpha;
    return [mix(0), mix(1), mix(2), alpha * Math.min(total, 1)];
}

/**
 * Resolve a CSS colour value to RGBA in a theme context, or `null` when it is not a literal.
 * @param {string} raw
 * @param {Tokens} tokens
 * @param {number} [depth]
 * @returns {Rgba | null}
 */
function resolveColor(raw, tokens, depth = 0) {
    const value = raw.replace(/\s*!important\s*$/, "").trim();
    if (depth > 8) return null;
    const lower = value.toLowerCase();
    if (NAMED[lower]) return NAMED[lower];
    let m;
    if ((m = /^#([0-9a-f]{3,8})$/.exec(lower))) {
        let h = m[1];
        if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
        if (h.length !== 6 && h.length !== 8) return null;
        const n = (/** @type {number} */ i) => parseInt(h.slice(i, i + 2), 16);
        return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
    }
    if ((m = /^rgba?\(([^)]+)\)$/.exec(lower))) {
        const parts = m[1].split(/[\s,/]+/).filter(Boolean);
        if (parts.length < 3 || parts.some((p) => !/^[\d.]+%?$/.test(p))) return null;
        const alpha =
            parts[3] === undefined
                ? 1
                : parts[3].endsWith("%")
                  ? parseFloat(parts[3]) / 100
                  : parseFloat(parts[3]);
        return [parseFloat(parts[0]), parseFloat(parts[1]), parseFloat(parts[2]), alpha];
    }
    if (lower.startsWith("color-mix(")) return resolveMix(value, tokens, depth);
    const v = parseVar(value);
    if (v) {
        const hit = tokens[v.name];
        if (hit !== undefined) return resolveColor(hit, tokens, depth + 1);
        if (v.fallback !== null) return resolveColor(v.fallback, tokens, depth + 1);
    }
    return null;
}

/** @param {Rgba} fg @param {Rgba} bg @returns {Rgba} */
function over(fg, bg) {
    const a = fg[3];
    return [
        fg[0] * a + bg[0] * (1 - a),
        fg[1] * a + bg[1] * (1 - a),
        fg[2] * a + bg[2] * (1 - a),
        1,
    ];
}

/** @param {Rgba} c */
function luminance(c) {
    const ch = (/** @type {number} */ v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]);
}

/**
 * WCAG contrast ratio of a colour composited over an opaque ground.
 * @param {Rgba} fg @param {Rgba} bg
 */
function contrast(fg, bg) {
    const a = luminance(over(fg, bg));
    const b = luminance(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * The value of a rule's own declaration of one of `props` (last one wins), or `null`.
 * @param {import("postcss").Rule} rule
 * @param {string[]} props
 * @returns {string | null}
 */
function ownDecl(rule, props) {
    /** @type {string | null} */
    let found = null;
    rule.each((node) => {
        if (node.type === "decl" && props.includes(node.prop)) found = node.value.trim();
    });
    return found;
}

module.exports = { loadThemeSheets, resolveColor, over, contrast, ownDecl, rel };
