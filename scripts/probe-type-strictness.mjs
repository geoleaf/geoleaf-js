#!/usr/bin/env node
/*!
 * GeoLeaf — sonde d'outillage
 * © 2026 Mattieu Pottier · MIT
 */
/**
 * @file probe-type-strictness.mjs
 * @description Measures how strictly the SHIPPED code is typed, level by level, package by
 * package — the instrument of the strict-typing audit.
 *
 * ## Why it is versioned although it guards nothing
 *
 * It is not a gate: it judges nothing and exits 0 on any count. It exists because an audit
 * carries numbers, and a number without the command that reprints it does not expire — it
 * fossilizes. Every figure of the audit is reprinted by this file.
 *
 * ## The six levels, and what each one sees that the previous cannot
 *
 *   1. Compiler options — `strict` and the stricter flags, read from each package's own tsconfig.
 *   2. Explicit `any` — counted on the AST (comments and strings cannot be mistaken for it).
 *   3. De-facto `any` — values typed `any` WITHOUT the keyword: `Array.isArray(unknown)` narrows
 *      to `any[]`, `JSON.parse` and `Response.json()` return `any`, a `.catch((e) => …)` callback
 *      receives `any`. Only the type-aware `no-unsafe-*` family sees them.
 *   4. Unchecked assertions — an `as T` that NARROWS is accepted by the compiler without proof.
 *      Each one is classified by the shape of its operand and by where its target type is
 *      declared (DOM, engine, repo, GeoJSON…), with the checker: never sampled.
 *   5. Types more optimistic than the runtime — `no-unnecessary-condition`: a guard the checker
 *      calls useless is either dead code or a type that lies about external data.
 *   6. Options not enabled — `noPropertyAccessFromIndexSignature`, `isolatedDeclarations`,
 *      measured on the command line, never in a tracked tsconfig.
 *
 * Plus what sits outside TypeScript: the JavaScript a package ships (checked here under
 * `checkJs`), the `any` of the test suites, and the `any` of the published declarations.
 *
 * ## Perimeter
 *
 * Derived from `scripts/lib/packages.cjs` — never a hard-coded package path. Which packages the
 * type-aware lint gate covers is READ from the live ESLint config (`calculateConfigForFile`),
 * not parsed out of the config's source: a list can drift, the computed config cannot.
 *
 * Usage : node scripts/probe-type-strictness.mjs              (tables)
 *         node scripts/probe-type-strictness.mjs --no-tsc     (skips level 6, the slow part)
 *         node scripts/probe-type-strictness.mjs --json       (also writes every site)
 *         PROBE_OUT=<dir> node scripts/probe-type-strictness.mjs --json
 *
 * ⚠️ Level 6 and the published declarations read `dist/`: build first (`npx turbo run build`).
 */

import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require_ = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const registry = require_(path.join(ROOT, "scripts/lib/packages.cjs"));
/** @type {typeof import("typescript")} */
const ts = require_("typescript");
const { ESLint } = require_("eslint");
const tsParser = require_("@typescript-eslint/parser");

const ARGS = new Set(process.argv.slice(2));
const TS_PREFIX = "@typescript-eslint/";

/** Level 3 — `any` that no keyword names. */
const LEVEL3 = [
    "no-unsafe-assignment",
    "no-unsafe-member-access",
    "no-unsafe-call",
    "no-unsafe-argument",
    "no-unsafe-return",
    "use-unknown-in-catch-callback-variable",
];
/** Level 4 — assertions. */
const LEVEL4 = ["no-unsafe-type-assertion", "no-unnecessary-type-assertion"];
/** Level 5 — guards the checker calls useless. */
const LEVEL5 = ["no-unnecessary-condition"];
/** Type hygiene that is not about `any` but about types saying less than they should. */
const HYGIENE = [
    "no-floating-promises",
    "no-misused-promises",
    "await-thenable",
    "no-base-to-string",
    "restrict-template-expressions",
    "no-redundant-type-constituents",
    "only-throw-error",
    "prefer-promise-reject-errors",
    "no-unsafe-function-type",
    "no-empty-object-type",
    "no-wrapper-object-types",
    "no-unsafe-enum-comparison",
    "no-unsafe-unary-minus",
    "no-unsafe-declaration-merging",
    "switch-exhaustiveness-check",
    "ban-ts-comment",
    "no-explicit-any",
];
const PROBE_RULES = [...LEVEL3, ...LEVEL4, ...LEVEL5, ...HYGIENE].map((r) => TS_PREFIX + r);
const CLASSIFY_RULE = "probe/assertion";

/**
 * Two shape rules counted beside the typing ones, at a threshold the lint gate does not hold:
 * the gate refuses a complexity above 20, this counts every function above 10 and every
 * signature of more than three parameters, so that a ratchet can keep both from growing.
 */
const SHAPE_RULES = { complexity: ["warn", 10], "max-params": ["warn", 3] };

/** The rule whose computed severity tells whether a file is under the type-aware gate. */
const GATE_WITNESS = TS_PREFIX + "no-unsafe-assignment";

const TEST_PATH = /(^|\/)(__tests__|__mocks__|e2e)\/|\.(test|spec)\.[cm]?[jt]s$/;
const SKIP_DIRS = new Set(["node_modules", "dist", "coverage", "deploy"]);

// ─── Files ──────────────────────────────────────────────────────────────────────────────────

/**
 * Git-tracked files of a package directory.
 *
 * @param {string} dir repo-relative package directory
 * @returns {string[]} repo-relative paths
 */
function trackedFiles(dir) {
    const out = execFileSync("git", ["ls-files", "-z", "--", dir], { cwd: ROOT, encoding: "utf8" });
    return out.split("\0").filter(Boolean);
}

/**
 * @param {string} rel
 * @returns {boolean} true when no path segment is a skipped directory
 */
const outsideSkipped = (rel) => !rel.split("/").some((seg) => SKIP_DIRS.has(seg));

/**
 * Every registry package with its production TypeScript, test TypeScript and shipped JS.
 *
 * @returns {Array<{name: string, dir: string, src: string[], tests: string[], js: string[]}>}
 */
function packages() {
    return registry.all().map((pkg) => {
        const files = trackedFiles(pkg.dir).filter(outsideSkipped);
        const isTs = (f) => /\.tsx?$/.test(f) && !f.endsWith(".d.ts");
        const inSrc = (f) => f.startsWith(`${pkg.dir}/src/`);
        return {
            name: pkg.name,
            dir: pkg.dir,
            src: files.filter((f) => isTs(f) && inSrc(f) && !TEST_PATH.test(f)),
            tests: files.filter((f) => isTs(f) && TEST_PATH.test(f)),
            js: files.filter((f) => isShippedJs(pkg.dir, f)),
        };
    });
}

/**
 * A JavaScript file that ships with the package: not a test, not a build or tool config.
 *
 * @param {string} dir
 * @param {string} rel
 * @returns {boolean}
 */
function isShippedJs(dir, rel) {
    if (!/\.[cm]?js$/.test(rel) || TEST_PATH.test(rel)) return false;
    const base = path.basename(rel);
    if (/^(rollup|vitest|vite|eslint|postcss|playwright)\.config\./.test(base)) return false;
    const sub = rel.slice(dir.length + 1);
    return !sub.startsWith("tools/") && !sub.startsWith("examples/");
}

// ─── Level 1: compiler options ──────────────────────────────────────────────────────────────

const STRICT_FLAGS = [
    "strict",
    "exactOptionalPropertyTypes",
    "noUncheckedIndexedAccess",
    "noImplicitReturns",
    "noImplicitOverride",
    "noFallthroughCasesInSwitch",
    "noPropertyAccessFromIndexSignature",
    "isolatedDeclarations",
];

/**
 * The effective compiler options of every tsconfig of a package (extends resolved).
 *
 * @param {string} dir
 * @returns {Array<{config: string, flags: Record<string, boolean>, allowJs: boolean}>}
 */
function compilerOptions(dir) {
    const abs = path.join(ROOT, dir);
    const configs = fs
        .readdirSync(abs)
        .filter((f) => f.startsWith("tsconfig") && f.endsWith(".json"));
    return configs.map((config) => {
        const parsed = parseTsconfig(path.join(abs, config));
        const opts = parsed.options;
        const flags = Object.fromEntries(STRICT_FLAGS.map((f) => [f, opts[f] === true]));
        return { config, flags, allowJs: opts.allowJs === true };
    });
}

/**
 * @param {string} file absolute tsconfig path
 * @returns {import("typescript").ParsedCommandLine}
 */
function parseTsconfig(file) {
    const read = ts.readConfigFile(file, ts.sys.readFile);
    return ts.parseJsonConfigFileContent(read.config, ts.sys, path.dirname(file));
}

// ─── Levels 2 and AST counts ────────────────────────────────────────────────────────────────

/**
 * AST counts of one file: explicit `any`, `!`, `as unknown as`, type predicates.
 *
 * @param {string} rel
 * @returns {{any: number, nonNull: number, asUnknownAs: number, predicates: number}}
 */
function astCounts(rel) {
    const text = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.ES2022, true);
    const c = { any: 0, nonNull: 0, asUnknownAs: 0, predicates: 0 };
    const visit = (node) => {
        if (node.kind === ts.SyntaxKind.AnyKeyword) c.any++;
        else if (ts.isNonNullExpression(node)) c.nonNull++;
        else if (ts.isTypePredicateNode(node) && node.type) c.predicates++;
        else if (
            ts.isAsExpression(node) &&
            ts.isAsExpression(node.expression) &&
            node.expression.type.kind === ts.SyntaxKind.UnknownKeyword
        )
            c.asUnknownAs++;
        ts.forEachChild(node, visit);
    };
    visit(sf);
    return c;
}

/**
 * @param {string[]} files
 * @returns {{any: number, nonNull: number, asUnknownAs: number, predicates: number}}
 */
function sumAst(files) {
    const total = { any: 0, nonNull: 0, asUnknownAs: 0, predicates: 0 };
    for (const f of files) {
        const c = astCounts(f);
        for (const k of Object.keys(total)) total[k] += c[k];
    }
    return total;
}

/**
 * Explicit `any` in the published declarations (`dist/types`), on the AST.
 *
 * @param {string} dir
 * @returns {number | null} null when the package publishes no declarations
 */
function publishedAny(dir) {
    const types = path.join(ROOT, dir, "dist", "types");
    if (!fs.existsSync(types)) return null;
    let n = 0;
    for (const f of fs.readdirSync(types, { recursive: true })) {
        if (!String(f).endsWith(".d.ts")) continue;
        n += astCounts(path.relative(ROOT, path.join(types, String(f)))).any;
    }
    return n;
}

// ─── Levels 3 to 5: one type-aware ESLint pass ──────────────────────────────────────────────

/**
 * Leftmost identifier of a type node, unwrapping arrays, unions and parentheses.
 *
 * @param {import("typescript").TypeNode} node
 * @returns {import("typescript").Node | null}
 */
function rootTypeIdentifier(node) {
    if (ts.isTypeReferenceNode(node)) {
        let name = node.typeName;
        while (ts.isQualifiedName(name)) name = name.left;
        return name;
    }
    if (ts.isArrayTypeNode(node)) return rootTypeIdentifier(node.elementType);
    if (ts.isParenthesizedTypeNode(node)) return rootTypeIdentifier(node.type);
    if (ts.isUnionTypeNode(node) || ts.isIntersectionTypeNode(node)) {
        const first = node.types.find((t) => t.kind !== ts.SyntaxKind.NullKeyword);
        return first ? rootTypeIdentifier(first) : null;
    }
    return null;
}

/**
 * Where a type is declared: `dom`, `es`, `node`, `geojson`, `repo`, or the npm package name.
 *
 * @param {import("typescript").TypeChecker} checker
 * @param {import("typescript").TypeNode} typeNode
 * @returns {string}
 */
function typeOrigin(checker, typeNode) {
    const id = rootTypeIdentifier(typeNode);
    if (!id) return "structural";
    let sym = checker.getSymbolAtLocation(id);
    if (sym && sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
    const file = sym?.declarations?.[0]?.getSourceFile().fileName ?? "";
    if (!file) return "unresolved";
    if (/typescript\/lib\/lib\.(dom|webworker)/.test(file)) return "dom";
    if (/typescript\/lib\/lib\./.test(file)) return "es";
    const at = file.lastIndexOf("node_modules/");
    if (at < 0) return "repo";
    const segs = file.slice(at + "node_modules/".length).split("/");
    const mod = segs[0]?.startsWith("@") ? `${segs[0]}/${segs[1]}` : (segs[0] ?? "");
    if (mod === "@types/geojson") return "geojson";
    if (mod === "@types/node") return "node";
    if (mod.startsWith("@geoleaf")) return "repo";
    return mod;
}

/**
 * Shape of the asserted operand: where the value comes from.
 *
 * @param {import("typescript").Expression} expr
 * @returns {string}
 */
function operandShape(expr) {
    let e = expr;
    while (ts.isParenthesizedExpression(e) || ts.isAwaitExpression(e) || ts.isAsExpression(e))
        e = e.expression;
    const text = e.getText();
    if (/^JSON\.parse\(/.test(text)) return "json-parse";
    if (/\.json\(\)$/.test(text)) return "response-json";
    if (/^structuredClone\(|\.getItem\(|\.result$/.test(text)) return "storage";
    if (/\.detail$/.test(text)) return "event-detail";
    if (/\.data$/.test(text)) return "message-data";
    if (/^(globalThis|window|self)\b|getGeoLeaf\(|\bGeoLeaf\b/.test(text)) return "namespace";
    if (
        /\.(querySelector(All)?|closest|getElementById|createElement|cloneNode|getContext)\(/.test(
            text
        )
    )
        return "dom-query";
    if (/\.(target|currentTarget|parentElement|firstElementChild|lastElementChild)$/.test(text))
        return "dom-query";
    if (/^Object\.(keys|entries|values|fromEntries|assign)\(/.test(text)) return "object-keys";
    if (ts.isStringLiteralLike(e) || ts.isNumericLiteral(e) || ts.isTemplateExpression(e))
        return "literal";
    if (ts.isObjectLiteralExpression(e) || ts.isArrayLiteralExpression(e)) return "literal";
    return "expr";
}

/**
 * Facts about the asserted operand's type.
 *
 * @param {import("typescript").TypeChecker} checker
 * @param {import("typescript").Type} src
 * @param {import("typescript").Type} tgt
 * @returns {{unknown: boolean, any: boolean, record: boolean, dropsNull: boolean}}
 */
function sourceFacts(checker, src, tgt) {
    const nullish = (t) =>
        t.isUnion()
            ? t.types.some((u) => u.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined))
            : (t.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined)) !== 0;
    const indexed = checker
        .getIndexInfosOfType(src)
        .some((i) => i.keyType.flags & ts.TypeFlags.String);
    return {
        unknown: (src.flags & ts.TypeFlags.Unknown) !== 0,
        any: (src.flags & ts.TypeFlags.Any) !== 0,
        record: indexed && src.getProperties().length === 0,
        dropsNull: nullish(src) && !nullish(tgt),
    };
}

/** The inline rule: one report per assertion, carrying its classification as JSON. */
const classifyRule = {
    meta: { type: "suggestion", schema: [] },
    create(context) {
        const services = context.sourceCode.parserServices;
        if (!services?.program) return {};
        const checker = services.program.getTypeChecker();
        const report = (node) => {
            const tsNode = services.esTreeNodeToTSNodeMap.get(node);
            const typeNode = tsNode.type;
            if (typeNode.kind === ts.SyntaxKind.UnknownKeyword) return;
            if (ts.isTypeReferenceNode(typeNode) && typeNode.typeName.getText() === "const") return;
            const src = checker.getTypeAtLocation(tsNode.expression);
            const tgt = checker.getTypeFromTypeNode(typeNode);
            const facts = {
                shape: operandShape(tsNode.expression),
                origin: typeOrigin(checker, typeNode),
                ...sourceFacts(checker, src, tgt),
                src: checker.typeToString(src).slice(0, 100),
                tgt: typeNode.getText().replace(/\s+/g, " ").slice(0, 100),
            };
            context.report({ node, message: JSON.stringify(facts) });
        };
        return { TSAsExpression: report, TSTypeAssertion: report };
    },
};

/**
 * Lints the production sources with the probe rules, type-aware.
 *
 * @param {string[]} files repo-relative
 * @param {object} [parserOptions] overrides the project service (second pass)
 * @returns {Promise<import("eslint").ESLint.LintResult[]>}
 */
async function lint(files, parserOptions = { projectService: true, tsconfigRootDir: ROOT }) {
    const severity = (r) =>
        r.endsWith("switch-exhaustiveness-check")
            ? ["warn", { considerDefaultExhaustiveForUnions: true }]
            : "warn";
    const eslint = new ESLint({
        cwd: ROOT,
        errorOnUnmatchedPattern: false,
        ruleFilter: ({ ruleId }) =>
            PROBE_RULES.includes(ruleId) || ruleId === CLASSIFY_RULE || ruleId in SHAPE_RULES,
        overrideConfig: [
            {
                files: files,
                plugins: { probe: { rules: { assertion: classifyRule } } },
                languageOptions: { parser: tsParser, parserOptions },
                rules: {
                    ...Object.fromEntries(PROBE_RULES.map((r) => [r, severity(r)])),
                    [CLASSIFY_RULE]: "warn",
                    ...SHAPE_RULES,
                },
            },
        ],
    });
    return eslint.lintFiles(files);
}

/**
 * Files the project service could not place (a package's second tsconfig, such as a page
 * bundled apart) are linted again against the tsconfig of their package that includes them.
 *
 * @param {import("eslint").ESLint.LintResult[]} results
 * @param {ReturnType<typeof packages>} pkgs
 * @returns {Promise<{results: import("eslint").ESLint.LintResult[], unplaced: string[]}>}
 */
async function relintUnplaced(results, pkgs) {
    const fatal = results.filter((r) => r.messages.some((m) => m.fatal));
    const kept = results.filter((r) => !fatal.includes(r));
    const unplaced = [];
    for (const r of fatal) {
        const rel = path.relative(ROOT, r.filePath);
        const pkg = pkgs.find((p) => rel.startsWith(p.dir + "/"));
        const project = pkg && findOwningTsconfig(pkg.dir, r.filePath);
        if (!project) {
            unplaced.push(rel);
            continue;
        }
        kept.push(...(await lint([rel], { project, tsconfigRootDir: ROOT })));
    }
    return { results: kept, unplaced };
}

/**
 * @param {string} dir repo-relative package directory
 * @param {string} abs absolute file path
 * @returns {string | null} absolute path of a tsconfig of the package that includes the file
 */
function findOwningTsconfig(dir, abs) {
    const pkgAbs = path.join(ROOT, dir);
    for (const f of fs.readdirSync(pkgAbs).filter((n) => /^tsconfig.*\.json$/.test(n))) {
        const parsed = parseTsconfig(path.join(pkgAbs, f));
        if (parsed.fileNames.map((n) => path.resolve(n)).includes(abs)) return path.join(pkgAbs, f);
    }
    return null;
}

/**
 * Which packages the repo's own lint config holds to the type-aware gate.
 *
 * @param {ReturnType<typeof packages>} pkgs
 * @returns {Promise<Record<string, boolean>>}
 */
async function gateCoverage(pkgs) {
    const eslint = new ESLint({ cwd: ROOT });
    /** @type {Record<string, boolean>} */
    const out = {};
    for (const p of pkgs) {
        if (p.src.length === 0) continue;
        const files = await Promise.all(p.src.map((f) => eslint.calculateConfigForFile(f)));
        const sev = files.map((c) => [].concat(c?.rules?.[GATE_WITNESS] ?? [0])[0]);
        out[p.name] = sev.every((s) => s === 2 || s === "error");
    }
    return out;
}

// ─── Assertion families ─────────────────────────────────────────────────────────────────────

const EXTERNAL_SHAPES = new Set(["json-parse", "response-json", "storage", "message-data"]);
const ENGINE_ORIGINS = new Set([
    "dom",
    "es",
    "node",
    "repo",
    "geojson",
    "structural",
    "unresolved",
]);

/**
 * The family of an unsafe assertion — where the unchecked claim is made. The first match wins,
 * from the shape of the value (its provenance) to the type it is forced into.
 *
 * @param {{shape: string, origin: string, unknown: boolean, any: boolean, record: boolean, dropsNull: boolean}} f
 * @param {string} messageId the rule's own verdict
 * @returns {string}
 */
function family(f, messageId) {
    if (messageId === "unsafeToUnconstrainedTypeAssertion") return "generic";
    if (messageId === "unsafeTypeAssertionAssignableToConstraint") return "generic";
    if (EXTERNAL_SHAPES.has(f.shape)) return "external-data";
    if (f.shape === "event-detail") return "event-detail";
    if (f.shape === "namespace") return "namespace";
    if (f.origin === "dom" || f.shape === "dom-query")
        return f.dropsNull ? "dom-null-dropped" : "dom";
    if (!ENGINE_ORIGINS.has(f.origin)) return "third-party";
    if (f.unknown || f.any) return "from-unknown";
    if (f.origin === "geojson") return "geojson";
    if (f.record) return "from-record";
    if (f.shape === "object-keys") return "object-keys";
    if (f.shape === "literal") return "literal";
    if (f.dropsNull) return "null-dropped";
    return "narrowing";
}

/** Review priority of a family: where an unchecked claim can meet a value it does not describe. */
const FAMILY_RISK = {
    "external-data": "high",
    "from-unknown": "high",
    "event-detail": "high",
    "null-dropped": "high",
    "dom-null-dropped": "high",
    namespace: "medium",
    "from-record": "medium",
    geojson: "medium",
    narrowing: "medium",
    generic: "medium",
    literal: "low",
    "object-keys": "low",
    dom: "low",
    "third-party": "low",
};

// ─── Assembly ───────────────────────────────────────────────────────────────────────────────

/**
 * Folds the lint results into per-package counts and the site list.
 *
 * @param {import("eslint").ESLint.LintResult[]} results
 * @param {ReturnType<typeof packages>} pkgs
 * @returns {{byPkg: Record<string, Record<string, number>>, sites: object[]}}
 */
function fold(results, pkgs) {
    /** @type {Record<string, Record<string, number>>} */
    const byPkg = {};
    const sites = [];
    for (const r of results) {
        const rel = path.relative(ROOT, r.filePath);
        const pkg = pkgs.find((p) => rel.startsWith(p.dir + "/"))?.name ?? "?";
        const facts = new Map();
        for (const m of r.messages) {
            if (m.ruleId === CLASSIFY_RULE)
                facts.set(`${m.line}:${m.column}`, JSON.parse(m.message));
        }
        for (const m of r.messages) {
            if (!m.ruleId || m.ruleId === CLASSIFY_RULE) continue;
            const rule = m.ruleId.startsWith(TS_PREFIX)
                ? m.ruleId.slice(TS_PREFIX.length)
                : m.ruleId;
            byPkg[pkg] ??= {};
            byPkg[pkg][rule] = (byPkg[pkg][rule] ?? 0) + 1;
            const site = {
                pkg,
                file: rel,
                line: m.line,
                column: m.column,
                rule,
                messageId: m.messageId,
            };
            if (rule === "no-unsafe-type-assertion") {
                const f = facts.get(`${m.line}:${m.column}`);
                if (f) Object.assign(site, f, { family: family(f, m.messageId ?? "") });
            }
            sites.push(site);
        }
    }
    return { byPkg, sites };
}

/**
 * Level 6: errors a stricter option would raise, per package, on the command line only.
 *
 * @param {ReturnType<typeof packages>} pkgs
 * @returns {Record<string, Record<string, number>>}
 */
function level6(pkgs) {
    const tsc = path.join(ROOT, "node_modules", ".bin", "tsc");
    const runs = {
        baseline: [],
        noPropertyAccessFromIndexSignature: ["--noPropertyAccessFromIndexSignature"],
        isolatedDeclarations: ["--isolatedDeclarations", "--declaration"],
    };
    /** @type {Record<string, Record<string, number>>} */
    const out = {};
    for (const p of pkgs) {
        if (p.src.length === 0) continue;
        out[p.name] = {};
        for (const [label, flags] of Object.entries(runs)) {
            const args = ["-p", path.join(ROOT, p.dir, "tsconfig.json"), "--noEmit", ...flags];
            out[p.name][label] = countTscErrors(tsc, args);
        }
    }
    return out;
}

/**
 * @param {string} tsc
 * @param {string[]} args
 * @returns {number}
 */
function countTscErrors(tsc, args) {
    try {
        execFileSync(tsc, args, { cwd: ROOT, encoding: "utf8", stdio: "pipe" });
        return 0;
    } catch (err) {
        const text = String(/** @type {{stdout?: string}} */ (err).stdout ?? "");
        return (text.match(/error TS\d+/g) ?? []).length;
    }
}

/**
 * The shipped JavaScript: is any tsconfig covering it, and how many errors would `checkJs`
 * raise, loose and strict.
 *
 * @param {ReturnType<typeof packages>} pkgs
 * @returns {object[]}
 */
function shippedJs(pkgs) {
    const out = [];
    for (const p of pkgs) {
        for (const rel of p.js) {
            const abs = path.join(ROOT, rel);
            const text = fs.readFileSync(abs, "utf8");
            const role = jsRole(p.name, rel);
            const env = jsEnvironment(rel, text, role);
            out.push({
                pkg: p.name,
                file: rel,
                role,
                lines: text.split("\n").length,
                env,
                tsCheck: /^\s*\/\/\s*@ts-check/m.test(text),
                covered: findOwningTsconfig(p.dir, abs) !== null,
                checkJsLoose: checkJsErrors(abs, env, false),
                checkJsStrict: checkJsErrors(abs, env, true),
            });
        }
    }
    return out;
}

/**
 * What a JavaScript file is to the product: run by the integrator's page or server (`shipped`),
 * run by the build (`build`), or a template copied by hand (`template`).
 *
 * @param {string} pkgName
 * @param {string} rel
 * @returns {"shipped" | "build" | "template"}
 */
function jsRole(pkgName, rel) {
    if (/\.example\.[cm]?js$/.test(rel)) return "template";
    if (pkgName === "@geoleaf/build-config" || /\/rollup\.[\w.-]+\.mjs$/.test(rel)) return "build";
    return "shipped";
}

/**
 * @param {string} rel
 * @param {string} text
 * @param {string} role
 * @returns {"node" | "worker" | "dom"}
 */
function jsEnvironment(rel, text, role) {
    if (role === "build" || text.startsWith("#!") || rel.includes("/bin/")) return "node";
    if (/addEventListener\(\s*["'](install|fetch|activate)["']/.test(text)) return "worker";
    return "dom";
}

/**
 * @param {string} abs
 * @param {"node" | "worker" | "dom"} env
 * @param {boolean} strict
 * @returns {number}
 */
function checkJsErrors(abs, env, strict) {
    const lib = { node: ["lib.es2022.d.ts"], worker: ["lib.es2022.d.ts", "lib.webworker.d.ts"] };
    const program = ts.createProgram([abs], {
        allowJs: true,
        checkJs: true,
        noEmit: true,
        strict,
        skipLibCheck: true,
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        lib: lib[env] ?? ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
        types: env === "node" ? ["node"] : [],
    });
    const sf = program.getSourceFile(abs);
    return [...program.getSyntacticDiagnostics(sf), ...program.getSemanticDiagnostics(sf)].length;
}

// ─── Output ─────────────────────────────────────────────────────────────────────────────────

/**
 * @param {string[]} head
 * @param {Array<Array<string | number>>} rows
 */
function table(head, rows) {
    const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
    const line = (cells) =>
        cells
            .map((c, i) => (i === 0 ? String(c).padEnd(w[i]) : String(c).padStart(w[i])))
            .join("  ");
    console.log(line(head));
    for (const r of rows) console.log(line(r));
}

/**
 * @param {Record<string, number>} counts
 * @param {string[]} rules
 * @returns {number}
 */
const sumRules = (counts, rules) => rules.reduce((a, r) => a + (counts?.[r] ?? 0), 0);

/**
 * @param {object} report
 */
function print(report) {
    const { perPackage, sites, families, conditions, l6, js, unplaced, head } = report;
    console.log(`Sonde du typage strict — HEAD ${head}`);
    console.log("\n── Niveaux 2 à 5, par paquet (sources de production, hors tests) ──\n");
    const rows = perPackage.map((p) => [
        p.name.replace(/^@geoleaf(-plugins)?\//, ""),
        p.files,
        p.gated ? "oui" : "NON",
        p.ast.any,
        sumRules(p.lint, LEVEL3),
        p.lint["no-unsafe-type-assertion"] ?? 0,
        p.lint["no-unnecessary-type-assertion"] ?? 0,
        p.ast.asUnknownAs,
        p.ast.nonNull,
        p.lint["no-unnecessary-condition"] ?? 0,
        sumRules(p.lint, HYGIENE),
        p.files ? ((p.lint["no-unsafe-type-assertion"] ?? 0) / p.files).toFixed(2) : "-",
    ]);
    table(
        [
            "paquet",
            "fich.",
            "gate",
            "any",
            "N3",
            "as T",
            "as inut.",
            "as?as",
            "!",
            "N5",
            "hyg.",
            "as T/f",
        ],
        rows
    );
    console.log(`\nN3 = ${LEVEL3.join(", ")}`);
    console.log("\n── Niveau 4 : familles des assertions non vérifiées ──\n");
    table(
        ["famille", "risque", "sites", "dont null retiré"],
        Object.entries(families)
            .sort((a, b) => b[1].n - a[1].n)
            .map(([k, v]) => [k, FAMILY_RISK[k] ?? "?", v.n, v.dropsNull])
    );
    console.log("\n── Niveau 5 : conditions inutiles, par verdict ──\n");
    table(
        ["verdict", "sites"],
        Object.entries(conditions).sort((a, b) => b[1] - a[1])
    );
    if (l6) {
        console.log("\n── Niveau 6 : erreurs qu'une option stricte ajouterait ──\n");
        table(
            ["paquet", "tsc", "noPropertyAccessFromIndexSignature", "isolatedDeclarations"],
            Object.entries(l6).map(([k, v]) => [
                k,
                v.baseline,
                v.noPropertyAccessFromIndexSignature,
                v.isolatedDeclarations,
            ])
        );
    }
    console.log("\n── Hors TypeScript : JavaScript des paquets (hors tests) ──\n");
    table(
        ["fichier", "rôle", "lignes", "env", "@ts-check", "tsconfig", "checkJs", "checkJs strict"],
        js.map((j) => [
            j.file,
            j.role,
            j.lines,
            j.env,
            j.tsCheck ? "oui" : "non",
            j.covered ? "oui" : "non",
            j.checkJsLoose,
            j.checkJsStrict,
        ])
    );
    console.log("\n── Tests (inventaire, hors revue) et déclarations publiées ──\n");
    table(
        ["paquet", "tests .ts", "any (tests)", "any (.d.ts publiés)"],
        perPackage.map((p) => [p.name, p.testFiles, p.testsAny, p.publishedAny ?? "-"])
    );
    console.log(
        `\nSites relevés : ${sites.length} · fichiers non placés : ${unplaced.length ? unplaced.join(", ") : "0"}`
    );
}

/**
 * @param {object[]} sites
 * @returns {{families: Record<string, {n: number, dropsNull: number}>, conditions: Record<string, number>}}
 */
function summarize(sites) {
    /** @type {Record<string, {n: number, dropsNull: number}>} */
    const families = {};
    /** @type {Record<string, number>} */
    const conditions = {};
    for (const s of sites) {
        if (s.rule === "no-unsafe-type-assertion") {
            const k = s.family ?? "unclassified";
            families[k] ??= { n: 0, dropsNull: 0 };
            families[k].n++;
            if (s.dropsNull) families[k].dropsNull++;
        } else if (s.rule === "no-unnecessary-condition") {
            conditions[s.messageId] = (conditions[s.messageId] ?? 0) + 1;
        }
    }
    return { families, conditions };
}

async function main() {
    const pkgs = packages();
    const withSrc = pkgs.filter((p) => p.src.length > 0);
    const first = await lint(withSrc.flatMap((p) => p.src));
    const { results, unplaced } = await relintUnplaced(first, pkgs);
    const { byPkg, sites } = fold(results, pkgs);
    const gated = await gateCoverage(withSrc);
    const perPackage = withSrc.map((p) => ({
        name: p.name,
        dir: p.dir,
        files: p.src.length,
        gated: gated[p.name] ?? false,
        compiler: compilerOptions(p.dir),
        ast: sumAst(p.src),
        testsAny: sumAst(p.tests).any,
        testFiles: p.tests.length,
        publishedAny: publishedAny(p.dir),
        lint: byPkg[p.name] ?? {},
    }));
    const report = {
        head: execFileSync("git", ["rev-parse", "--short", "HEAD"], {
            cwd: ROOT,
            encoding: "utf8",
        }).trim(),
        perPackage,
        sites,
        ...summarize(sites),
        l6: ARGS.has("--no-tsc") ? null : level6(withSrc),
        js: shippedJs(pkgs),
        unplaced,
    };
    print(report);
    if (ARGS.has("--json")) {
        const dir = process.env.PROBE_OUT || os.tmpdir();
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, "probe-type-strictness.json");
        fs.writeFileSync(file, JSON.stringify(report, null, 1) + "\n", "utf8");
        console.log(`JSON : ${path.relative(ROOT, file) || file}`);
    }
}

await main();
