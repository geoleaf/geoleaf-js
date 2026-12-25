#!/usr/bin/env node
/**
 * @fileoverview NAMESPACE-TAIL-DEBT — the ratchet on the `[key: string]: unknown` tails of
 * the ambient `GeoLeaf` namespace, counted member by member.
 *
 * ## What it catches that nothing else does
 *
 * A member of `GeoLeafGlobal` that ends with an index signature accepts ANY name, typed
 * `unknown`: `GeoLeaf.Legend.hidLegend()` compiles, and so does an `@example` that teaches
 * a member which never existed. NAMESPACE-TYPING holds that every namespace KEY is typed;
 * it says nothing of what a typed member lets through by its tail. Nothing counted the
 * tails, so a new member could be born with one, and a removed tail could come back, with
 * every gate green.
 *
 * ## The three rules
 *
 *   NST-01  An index signature on a member that is not in the baseline is an error: a tail
 *           cannot be born.
 *   NST-02  The baseline only shrinks. An entry whose tail is gone is an error until the
 *           line is removed (`--update-baseline`).
 *   NST-03  The declaration file must be read and must declare `GeoLeafGlobal`. A gate that
 *           parsed nothing would agree with an empty baseline.
 *
 * ## Declarations, never comments
 *
 * The file's prose names the tail a dozen times ("the `[key: string]: unknown` tail is
 * REMOVED"). A text search counts those sentences; the AST visit counts
 * `IndexSignatureDeclaration` nodes only.
 *
 * ## Where it runs
 *
 * Product (`ci:local`): `global.d.ts` is published through `dist/types`, and the tail is a
 * property of the public type surface. Cost: one file parsed, no type-checker.
 *
 * Usage : node scripts/check-namespace-tail-debt.cjs
 *         node scripts/check-namespace-tail-debt.cjs --update-baseline
 *         node scripts/check-namespace-tail-debt.cjs --list     (one member per line)
 */

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const registry = require("./lib/packages.cjs");

const ROOT = registry.ROOT;
const CORE = registry.byName("@geoleaf/core");
if (!CORE) {
    console.error("ERROR [NAMESPACE-TAIL-DEBT/NST-03]: @geoleaf/core introuvable au registre.");
    process.exit(2);
}
const DECL = path.join(ROOT, CORE.dir, "src", "global.d.ts");
const BASELINE = path.join(ROOT, "scripts", ".baselines", "namespace-tail-debt.json");
const UPDATE = process.argv.includes("--update-baseline");
const LIST = process.argv.includes("--list");

/**
 * Dotted path of the declarations enclosing a node, outermost first.
 *
 * @param {import("typescript").Node} node
 * @param {import("typescript").SourceFile} sf
 * @returns {string}
 */
function ownerPath(node, sf) {
    const names = [];
    for (let cur = node.parent; cur; cur = cur.parent) {
        if (
            (ts.isPropertySignature(cur) ||
                ts.isInterfaceDeclaration(cur) ||
                ts.isTypeAliasDeclaration(cur) ||
                ts.isMethodSignature(cur)) &&
            cur.name
        ) {
            names.unshift(cur.name.getText(sf));
        }
    }
    return names.join(".");
}

/**
 * @returns {{ tails: string[], sawGlobal: boolean }} one entry per index signature, keyed
 *   by its owner member
 */
function scan() {
    if (!fs.existsSync(DECL)) {
        console.error(`ERROR [NAMESPACE-TAIL-DEBT/NST-03]: ${path.relative(ROOT, DECL)} absent.`);
        process.exit(2);
    }
    const sf = ts.createSourceFile(
        DECL,
        fs.readFileSync(DECL, "utf8"),
        ts.ScriptTarget.ES2022,
        true
    );
    const tails = [];
    let sawGlobal = false;
    const visit = (/** @type {import("typescript").Node} */ node) => {
        if (ts.isInterfaceDeclaration(node) && node.name.text === "GeoLeafGlobal") sawGlobal = true;
        if (ts.isIndexSignatureDeclaration(node)) tails.push(ownerPath(node, sf) || "<racine>");
        ts.forEachChild(node, visit);
    };
    visit(sf);
    return { tails: tails.sort(), sawGlobal };
}

const { tails, sawGlobal } = scan();
const bar = "─".repeat(72);

if (!sawGlobal) {
    console.error(
        "ERROR [NAMESPACE-TAIL-DEBT/NST-03]: `interface GeoLeafGlobal` introuvable dans " +
            `${path.relative(ROOT, DECL)}. La gate ne garde rien.`
    );
    process.exit(2);
}

const duplicated = tails.filter((t, i) => tails.indexOf(t) !== i);
if (duplicated.length > 0) {
    console.error(
        `ERROR [NAMESPACE-TAIL-DEBT/NST-03]: membre(s) portant deux traînes, clé ambiguë : ${[...new Set(duplicated)].join(", ")}`
    );
    process.exit(2);
}

if (LIST) {
    for (const t of tails) console.log(t);
    process.exit(0);
}

if (UPDATE) {
    fs.writeFileSync(
        BASELINE,
        JSON.stringify(
            {
                _comment:
                    "NAMESPACE-TAIL-DEBT — membres du namespace ambiant qui finissent par une " +
                    "signature d'index (`[key: string]: unknown`). Cette liste ne peut que " +
                    "RÉTRÉCIR (NST-02) : nommer les membres depuis la façade, retirer la " +
                    "traîne, puis régénérer. Une traîne neuve est refusée (NST-01).",
                _generated: "node scripts/check-namespace-tail-debt.cjs --update-baseline",
                count: tails.length,
                members: tails,
            },
            null,
            4
        ) + "\n"
    );
    console.log(`✅ [NAMESPACE-TAIL-DEBT] baseline régénérée — ${tails.length} membre(s).`);
    process.exit(0);
}

if (!fs.existsSync(BASELINE)) {
    console.error("ERROR [NAMESPACE-TAIL-DEBT]: baseline absente.");
    console.error("  Run: node scripts/check-namespace-tail-debt.cjs --update-baseline");
    process.exit(2);
}

const baseline = new Set(JSON.parse(fs.readFileSync(BASELINE, "utf8")).members);
const seen = new Set(tails);
const fresh = tails.filter((t) => !baseline.has(t));
const stale = [...baseline].filter((t) => !seen.has(t)).sort();

console.log(bar);
if (fresh.length === 0 && stale.length === 0) {
    console.log(
        `✅ [NAMESPACE-TAIL-DEBT] ${tails.length} traîne(s) gelée(s), aucune neuve — baseline à jour.`
    );
    console.log(bar);
    process.exit(0);
}

if (fresh.length > 0) {
    console.error(`❌ [NAMESPACE-TAIL-DEBT/NST-01] ${fresh.length} traîne(s) NOUVELLE(S) :`);
    for (const t of fresh) console.error(`     + ${t}`);
    console.error(
        "\n  Une signature d'index rend tout nom valide, typé `unknown` : un membre inventé\n" +
            "  compile. Nommer les membres que la façade porte, sans traîne."
    );
}
if (stale.length > 0) {
    console.error(
        `\n❌ [NAMESPACE-TAIL-DEBT/NST-02] ${stale.length} entrée(s) de baseline sans traîne :`
    );
    for (const t of stale) console.error(`     - ${t}`);
    console.error("\n  La traîne est partie : l'enregistrer par `--update-baseline`.");
}
console.log(bar);
process.exit(1);
