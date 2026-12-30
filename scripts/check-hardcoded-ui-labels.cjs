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
 * A literal is judged wherever it is written, not only at the site itself. The value is followed
 * back through:
 *   - a constant (`const TEXT = "Lat"` then `el.textContent = TEXT`), in the file or imported from
 *     another file of the scope, and a member of a constant object (`TEXTS.lat`, `TEXTS[kind]`);
 *   - a parameter of a function of the file, to what its calls pass (`_buildButton("Scroll up")`);
 *   - both branches of a `a ? b : c`.
 * And a name laid down in data is a label before any site reads it: a property `label`, `title`,
 * `tooltip`, `placeholder`, `ariaLabel`, `alt` or `textContent` of an object literal.
 *
 * ⚠️ What it does NOT see: a value that goes through a class field, a returned value, a loop
 * variable, a call from another file. Following those is a type checker's job; a name laid down
 * in an object is caught by the property rule above, whatever reads it afterwards.
 *
 * A neutral literal — a number, a URL scheme, a file format's own name — is declared next to its
 * site by a comment `i18n-neutral: <why>` (colon glued to the word) on the same line or the line above. The reason is
 * mandatory: an exemption without one is refused, it would read as a forgotten label later.
 *
 * Three things are not labels, by their shape and with no marker: a dictionary's key, an entry of
 * the plugin or capability registry (its `label` reads in the console), and the MCP server.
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
const { all, requireByDirName, ROOT } = require("./lib/packages.cjs");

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
/** Properties of an object literal that hold a name shown on screen. */
const DATA_PROPS = new Set([...PROPS, "label", "tooltip"]);
const SKIP_DIRS = new Set(["node_modules", "dist", "coverage", "__tests__", "__mocks__", "lang"]);
const HTML_ATTR = /\b(aria-label|title|placeholder|alt)="([^"]*)"/g;
const NEUTRAL = /i18n-neutral:(.*)$/;
const LETTER = /\p{L}/u;
/** `a ?? "b"` and `a || "b"`. */
const FALLBACKS = new Set([ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken]);
/** A key of a dictionary, not a text: `storage.layers.cached`. */
const LABEL_KEY = /^[\w-]+\.[\w.-]+$/;
/** Packages with no page: their titles name the tools of a server, in the protocol's English. */
const OFF_SCREEN = [requireByDirName("mcp").absDir];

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
function literalText(node) {
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isTemplateExpression(node)) {
        return [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(" ");
    }
    return null;
}

/** The name a property is written under, or "" for a computed one. */
function propertyName(node) {
    return ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : "";
}

/** File → its syntax tree, its constants, its named imports, its functions and the calls it makes. */
const parsed = new Map();

function parse(file) {
    const known = parsed.get(file);
    if (known) return known;
    const code = fs.readFileSync(file, "utf8");
    const kind = file.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    const src = ts.createSourceFile(file, code, ts.ScriptTarget.ES2022, true, kind);
    const unit = { file, src, lines: code.split("\n"), imports: new Map(), calls: new Map() };
    const visit = (node) => {
        if (ts.isImportSpecifier(node)) {
            const from = literalText(node.parent.parent.parent.moduleSpecifier);
            unit.imports.set(node.name.text, { from, name: (node.propertyName ?? node.name).text });
        }
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
            const name = node.expression.text;
            unit.calls.set(name, [...(unit.calls.get(name) ?? []), node]);
        }
        ts.forEachChild(node, visit);
    };
    visit(src);
    parsed.set(file, unit);
    return unit;
}

/** The `const` or the parameter `name` stands for at `from`, looked up scope by scope. */
function declarationOf(name, from) {
    for (let scope = from.parent; scope; scope = scope.parent) {
        for (const param of ts.isFunctionLike(scope) ? scope.parameters : []) {
            if (ts.isIdentifier(param.name) && param.name.text === name) return param;
        }
        if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) continue;
        for (const statement of scope.statements) {
            if (!ts.isVariableStatement(statement)) continue;
            const found = statement.declarationList.declarations.find(
                (d) => ts.isIdentifier(d.name) && d.name.text === name
            );
            if (found) return found;
        }
    }
    return null;
}

/** The name a function is called by in its file: its own, or that of its constant. */
function functionName(fn) {
    if (fn.name && ts.isIdentifier(fn.name)) return fn.name.text;
    const holder = fn.parent;
    return ts.isVariableDeclaration(holder) && ts.isIdentifier(holder.name)
        ? holder.name.text
        : null;
}

/** The file of the scope a relative import names, or null. */
function importedFile(unit, from) {
    if (!from.startsWith(".")) return null;
    const target = path.resolve(path.dirname(unit.file), from);
    const candidates = [target.replace(/\.js$/, ".ts"), target, `${target}.ts`];
    return candidates.find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) ?? null;
}

/** Where an identifier takes its value: expressions, each with the file it is written in. */
function sourcesOf(node, unit) {
    const declared = declarationOf(node.text, node);
    if (declared && ts.isParameter(declared)) {
        const fn = declared.parent;
        const at = fn.parameters.indexOf(declared);
        const calls = unit.calls.get(functionName(fn) ?? "") ?? [];
        return calls.flatMap((call) => (call.arguments[at] ? [[call.arguments[at], unit]] : []));
    }
    if (declared) return declared.initializer ? [[declared.initializer, unit]] : [];
    const imported = unit.imports.get(node.text);
    const file = imported ? importedFile(unit, imported.from) : null;
    if (!file) return [];
    const other = parse(file);
    const at = other.src.statements.at(-1);
    const constant = at ? declarationOf(imported.name, at) : null;
    return constant?.initializer ? [[constant.initializer, other]] : [];
}

/** The values a member of a constant object may hold: the one named, or all when it is computed. */
function membersOf(node, unit) {
    const wanted = ts.isPropertyAccessExpression(node)
        ? node.name.text
        : literalText(node.argumentExpression);
    if (!ts.isIdentifier(node.expression)) return [];
    return sourcesOf(node.expression, unit).flatMap(([value, home]) => {
        const object = unwrap(value);
        if (!ts.isObjectLiteralExpression(object)) return [];
        return object.properties
            .filter(ts.isPropertyAssignment)
            .filter((p) => wanted === null || propertyName(p) === wanted)
            .map((p) => [p.initializer, home]);
    });
}

/** Without its parentheses, `as const` and `satisfies`, nor the `Object.freeze()` around it. */
function unwrap(node) {
    if (
        ts.isParenthesizedExpression(node) ||
        ts.isAsExpression(node) ||
        ts.isNonNullExpression(node) ||
        ts.isSatisfiesExpression(node)
    ) {
        return unwrap(node.expression);
    }
    const isFreeze = ts.isCallExpression(node) && node.expression.getText() === "Object.freeze";
    return isFreeze && node.arguments[0] ? unwrap(node.arguments[0]) : node;
}

/** Every literal `node` may take its text from, each with the place it is written. */
function literalsOf(node, unit, seen = new Set()) {
    const value = unwrap(node);
    if (seen.has(value)) return [];
    seen.add(value);
    const text = literalText(value);
    if (text !== null) return [{ text, node: value, unit }];
    const follow = (pairs) => pairs.flatMap(([next, home]) => literalsOf(next, home, seen));
    if (ts.isConditionalExpression(value)) {
        return follow([
            [value.whenTrue, unit],
            [value.whenFalse, unit],
        ]);
    }
    // The left side only: a literal on the right stands in for a missing text.
    if (ts.isBinaryExpression(value) && FALLBACKS.has(value.operatorToken.kind)) {
        return follow([[value.left, unit]]);
    }
    if (ts.isIdentifier(value)) return follow(sourcesOf(value, unit));
    if (ts.isPropertyAccessExpression(value) || ts.isElementAccessExpression(value)) {
        return follow(membersOf(value, unit));
    }
    return [];
}

/** `{ ok, reason }` — whether the site carries an `i18n-neutral` marker, and its reason. */
function neutralMarker(lines, line) {
    for (const l of [lines[line - 1], lines[line - 2]]) {
        const m = l === undefined ? null : NEUTRAL.exec(l);
        if (m) return { marked: true, reason: (m[1] ?? "").trim() };
    }
    return { marked: false, reason: "" };
}

/**
 * An entry of a registry, whose `label` reads in the console and never on screen: a capability's
 * declaration (`ICapabilityDeclaration`), and what `plugins.register(name, {…})` is handed.
 */
function isRegistryEntry(object) {
    const holder = object.parent;
    if (ts.isVariableDeclaration(holder)) {
        return holder.type?.getText() === "ICapabilityDeclaration";
    }
    return (
        ts.isCallExpression(holder) &&
        ts.isPropertyAccessExpression(holder.expression) &&
        /\bplugins\??\.register$/.test(holder.expression.getText().replace(/\?\.$/, ""))
    );
}

/** The value a node puts on screen, and by what: `null` when it is not such a place. */
function shownBy(node) {
    if (ts.isCallExpression(node)) {
        const callee = node.expression;
        if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== "setAttribute") {
            return null;
        }
        const [attr, value] = node.arguments;
        if (!attr || !value || !ts.isStringLiteral(attr) || !ATTRS.has(attr.text)) return null;
        return { what: attr.text, value };
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        const left = node.left;
        if (!ts.isPropertyAccessExpression(left) || !PROPS.has(left.name.text)) return null;
        return { what: `.${left.name.text}`, value: node.right };
    }
    if (
        ts.isPropertyAssignment(node) &&
        DATA_PROPS.has(propertyName(node)) &&
        !isRegistryEntry(node.parent)
    ) {
        return { what: `${propertyName(node)}:`, value: node.initializer };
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

/** The line a node starts on. */
function lineOf(node, unit) {
    return unit.src.getLineAndCharacterOfPosition(node.getStart(unit.src)).line + 1;
}

function scanFile(file) {
    const unit = parse(file);
    const found = [];
    const isPage = !OFF_SCREEN.some((dir) => file.startsWith(dir + path.sep));
    const visit = (node) => {
        const line = lineOf(node, unit);
        const shown = isPage ? shownBy(node) : null;
        for (const { text, node: at, unit: home } of shown ? literalsOf(shown.value, unit) : []) {
            if (!LETTER.test(text) || LABEL_KEY.test(text)) continue;
            // The reason may stand where the text is written, or where it is shown.
            const where = lineOf(at, home);
            const written = neutralMarker(home.lines, where);
            const marker = written.marked ? written : neutralMarker(unit.lines, line);
            found.push({ file: rel(home.file), line: where, what: shown.what, text, ...marker });
        }
        for (const site of htmlSites(node)) {
            found.push({ file: rel(file), line, ...site, ...neutralMarker(unit.lines, line) });
        }
        ts.forEachChild(node, visit);
    };
    visit(unit.src);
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
    // One text may be shown in several places: it is one label to fix, or one reason to give.
    const byPlace = new Map();
    for (const s of files.flatMap(scanFile)) byPlace.set(`${s.file}:${s.line} ${s.text}`, s);
    const sites = [...byPlace.values()];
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
