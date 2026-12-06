#!/usr/bin/env node
/*!
 * GeoLeaf — hard-coded interface labels (HUL)
 * © 2026 Mattieu Pottier — MIT
 *
 * A word written straight into the interface — an `aria-label`, a `title`, a `placeholder`, an
 * `alt`, a visible `textContent` — is said in ONE language whatever the page's. A screen reader
 * then reads an English « Scroll up » under `lang="de"`, with German phonetics, and nothing
 * fails: the control is named, axe is satisfied, the label is simply wrong in five languages
 * out of six.
 *
 * Nothing else sees it. `check-comment-lang` strips the literals before reading the code, and
 * `check-i18n-dict-shape` reads only the dictionaries. This gate reads the code's literals.
 *
 * What counts as a hard-coded label — a string or template literal that holds a letter once its
 * `${…}` are removed, in one of these positions:
 *   - `el.setAttribute("aria-label" | "aria-description" | "aria-roledescription" | "title" |
 *     "placeholder" | "alt", <literal>)`;
 *   - `el.title | ariaLabel | placeholder | alt | textContent | innerText = <literal>`;
 *   - an HTML string carrying `aria-label="…"`, `title="…"`, `placeholder="…"` or `alt="…"`
 *     whose value holds a letter.
 * A label read from a dictionary with a literal FALLBACK (`t(key) ?? "Cancel"`) is not one: the
 * dictionary answers in every language, the literal only stands in for a missing key.
 *
 * ⚠️ What it does NOT see: a literal that reaches the attribute through a variable — a constant
 * (`const TEXT = "Lat: --"` then `el.textContent = TEXT`) or a parameter (`_buildNavBtn(…,
 * "Scroll up")` then `setAttribute("aria-label", label)`). Following values across names is
 * a type checker's job, not a syntactic gate's; the two such sites found when the gate was
 * written were fixed by hand. The gate holds the direct form, which is how the others were
 * written.
 *
 * A neutral literal — a number, a URL scheme, a file format's own name — is declared next to its
 * site by a comment `i18n-neutral: <why>` (colon glued to the word) on the same line or the line above. The reason is
 * mandatory: an exemption without one is refused, it would read as a forgotten label later.
 *
 *   HUL-01  a hard-coded label → ERROR (floor: zero, no baseline).
 *   HUL-02  an `i18n-neutral` marker without a reason → ERROR.
 *   HUL-03  fewer than FLOOR source files scanned → refuse to conclude (broken walk).
 *
 * Scope: each workspace's `src/` (from scripts/lib/packages.cjs, which throws on a missing
 * package) and the application's `init.js`, tests and dictionaries excluded.
 *
 * Exit codes: 0 green · 1 hard-coded label · 2 tooling error.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { all, ROOT } = require("./lib/packages.cjs");

const FLOOR = 800;
const ATTRS = new Set([
    "aria-label",
    "aria-description",
    "aria-roledescription",
    "title",
    "placeholder",
    "alt",
]);
const PROPS = new Set(["title", "ariaLabel", "placeholder", "alt", "textContent", "innerText"]);
const SKIP_DIRS = new Set(["node_modules", "dist", "coverage", "__tests__", "__mocks__", "lang"]);
const HTML_ATTR = /\b(aria-label|title|placeholder|alt)="([^"]*)"/g;
const NEUTRAL = /i18n-neutral:(.*)$/;
const LETTER = /\p{L}/u;

/** Relative path normalised to `/`. */
function rel(p) {
    return path.relative(ROOT, p).split(path.sep).join("/");
}

function walk(dir, out) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(e.name)) continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (/\.(ts|js|mjs)$/.test(e.name) && !/\.(test|spec|d)\.[mc]?[tj]s$/.test(e.name)) {
            out.push(p);
        }
    }
}

function collectFiles() {
    const out = [];
    for (const pkg of all()) {
        const src = path.join(pkg.absDir, "src");
        if (fs.existsSync(src)) walk(src, out);
    }
    const init = path.join(ROOT, "apps", "geoleaf-app", "init.js");
    if (!fs.existsSync(init)) throw new Error(`introuvable : ${rel(init)}`);
    out.push(init);
    return out.sort();
}

/** The literal's text with its `${…}` removed, or null when the node is not a literal. */
function literalText(node, src) {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (ts.isTemplateExpression(node)) {
        return [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(" ");
    }
    if (ts.isParenthesizedExpression(node)) return literalText(node.expression, src);
    return null;
}

/** `{ ok, reason }` — whether the site carries an `i18n-neutral` marker, and its reason. */
function neutralMarker(lines, line) {
    for (const l of [lines[line - 1], lines[line - 2]]) {
        const m = l === undefined ? null : NEUTRAL.exec(l);
        if (m) return { marked: true, reason: (m[1] ?? "").trim() };
    }
    return { marked: false, reason: "" };
}

function siteFor(node, src) {
    if (ts.isCallExpression(node)) {
        const callee = node.expression;
        if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== "setAttribute") {
            return null;
        }
        const [attr, value] = node.arguments;
        if (!attr || !value || !ts.isStringLiteral(attr) || !ATTRS.has(attr.text)) return null;
        const text = literalText(value, src);
        return text !== null && LETTER.test(text) ? { what: attr.text, text } : null;
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        const left = node.left;
        if (!ts.isPropertyAccessExpression(left) || !PROPS.has(left.name.text)) return null;
        const text = literalText(node.right, src);
        return text !== null && LETTER.test(text) ? { what: `.${left.name.text}`, text } : null;
    }
    return null;
}

function htmlSites(node) {
    if (!ts.isStringLiteral(node) && !ts.isNoSubstitutionTemplateLiteral(node)) {
        if (!ts.isTemplateHead(node) && !ts.isTemplateMiddle(node) && !ts.isTemplateTail(node)) {
            return [];
        }
    }
    const out = [];
    for (const m of node.text.matchAll(HTML_ATTR)) {
        if (LETTER.test(m[2])) out.push({ what: `${m[1]}="…"`, text: m[2] });
    }
    return out;
}

function scanFile(file) {
    const code = fs.readFileSync(file, "utf8");
    const lines = code.split("\n");
    const kind = file.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    const src = ts.createSourceFile(file, code, ts.ScriptTarget.ES2022, true, kind);
    const found = [];
    const visit = (node) => {
        const sites = [siteFor(node, src), ...htmlSites(node)].filter(Boolean);
        for (const s of sites) {
            const line = src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1;
            found.push({ file: rel(file), line, ...s, ...neutralMarker(lines, line) });
        }
        ts.forEachChild(node, visit);
    };
    visit(src);
    return found;
}

function main() {
    let files;
    try {
        files = collectFiles();
    } catch (err) {
        console.error(`✗ HUL : périmètre illisible — ${err.message}`);
        process.exit(2);
    }
    if (files.length < FLOOR) {
        console.error(
            `✗ HUL-03 : ${files.length} fichiers scannés, moins que le plancher ${FLOOR} — ` +
                "le parcours est cassé, la gate refuse de conclure."
        );
        process.exit(2);
    }
    const sites = files.flatMap(scanFile);
    const hard = sites.filter((s) => !s.marked);
    const bare = sites.filter((s) => s.marked && s.reason === "");
    for (const s of hard) {
        console.error(`✗ HUL-01 ${s.file}:${s.line} — ${s.what} en dur : « ${s.text.trim()} »`);
    }
    for (const s of bare) {
        console.error(`✗ HUL-02 ${s.file}:${s.line} — marqueur i18n-neutral sans motif`);
    }
    const neutral = sites.length - hard.length - bare.length;
    if (hard.length + bare.length > 0) {
        console.error(
            `\n${hard.length} libellé(s) en dur, ${bare.length} exemption(s) sans motif ` +
                "— passer par le dictionnaire du paquet (six langues), ou déclarer un littéral " +
                "neutre par « i18n-neutral: <motif> »."
        );
        process.exit(1);
    }
    console.log(
        `✔ HUL : aucun libellé d'interface en dur — ${files.length} fichiers, ` +
            `${neutral} littéral(aux) neutre(s) déclaré(s).`
    );
}

main();
