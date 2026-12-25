#!/usr/bin/env node
/**
 * @fileoverview TYPING-RATCHETS — per-package counts of what the compiler accepts without
 * proof, frozen and allowed to go down only.
 *
 * ## What it catches that nothing else does
 *
 * Three deposits that strict mode does not close and that no gate counted:
 *
 *   - **unchecked assertions** — an `as T` that narrows is accepted without proof
 *     (`@typescript-eslint/no-unsafe-type-assertion`). The non-null gate freezes `!`,
 *     `as unknown` and `x[i] as T`; the plain `as T` could grow with no witness.
 *   - **reads through an index signature** — what `noPropertyAccessFromIndexSignature`
 *     would report. The option is enabled in no tracked tsconfig, on purpose: it would
 *     block every package's typecheck. Unwatched, the count grew by a fifth between two
 *     measurements. It is measured on the command line, by the probe.
 *   - **`any` written in the test suites** — the lint config exempts them from
 *     `no-explicit-any`, so an old package could keep adding some while a new one has none.
 *
 * And two counts of SHAPE, held by the same instrument because it already lints every
 * package once:
 *
 *   - **functions of a complexity above 10** — the lint gate refuses above 20; between the
 *     two, a function could grow, or be born complex, with no witness.
 *   - **signatures of more than three parameters** — existing ones are frozen at their
 *     count, a new one raises it: an options object says what each argument is.
 *
 * ## The rules
 *
 *   TYR-01  A package's count cannot RISE above its baseline.
 *   TYR-02  A count that went DOWN must be recorded (`--update-baseline`): a baseline left
 *           above the measure is a permit to come back up.
 *   TYR-03  A package the baseline does not know is an error: it enters the ratchet by a
 *           deliberate `--update-baseline`, never by default.
 *   TYR-04  The measure must be usable: the probe ran, it found packages, and `tsc` reports
 *           zero error without the extra option. Otherwise exit 2 — a gate that measured
 *           nothing agrees with any baseline.
 *
 * ## The instrument is the probe, not a second counter
 *
 * `probe-type-strictness.mjs` already measures all three, package by package, with the live
 * ESLint config and each package's tsconfig. This gate runs it and reads its JSON: two
 * counters of the same thing drift, and the drift stays invisible while both are green.
 *
 * ## Where it runs
 *
 * Workshop (`atelier:check`), by decision: it needs a type-aware lint pass over the whole
 * product plus one `tsc` per package, and the debt it holds down is instructed in the
 * workshop's debt register. Where that register does not exist the gate SKIPS, saying so.
 *
 * ⚠️ It reads `dist/` through the probe (imported types, level 6): build first.
 *
 * Usage : node scripts/check-typing-ratchets.cjs
 *         node scripts/check-typing-ratchets.cjs --update-baseline
 */

"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const docsPaths = require("./lib/docs-paths.cjs");
const registry = require("./lib/packages.cjs");

const ROOT = registry.ROOT;
const BASELINE = path.join(ROOT, "scripts", ".baselines", "typing-ratchets.json");
const UPDATE = process.argv.includes("--update-baseline");
const TAG = "TYPING-RATCHETS";

// Before anything else: `internalRootExists()` never throws, and nothing below needs the
// workshop root to be computed.
if (!docsPaths.internalRootExists()) {
    console.log(`⏭️  [${TAG}] SAUTÉ — la racine d'atelier est absente.`);
    console.log(
        "    Ce n'est pas un vert : rien n'a été mesuré. Le registre qui instruit ces deux\n" +
            "    gisements ne part pas sur le clone public ; la sonde, elle, y tourne à la demande."
    );
    process.exit(0);
}

/** The metrics held down, and how each reads the probe's report. */
const METRICS = [
    {
        key: "assertions",
        label: "assertions `as T` non vérifiées",
        read: (report, name) =>
            report.perPackage.find((p) => p.name === name)?.lint?.["no-unsafe-type-assertion"] ?? 0,
    },
    {
        key: "indexSignatureAccess",
        label: "lectures par signature d'index",
        read: (report, name) => report.l6[name]?.noPropertyAccessFromIndexSignature,
    },
    {
        // The lint config exempts the suites from `no-explicit-any` (a mock is allowed to be
        // loose), so nothing held this count: a suite written today could add as many as it
        // liked. Counted on the AST by the probe — comments and strings cannot be mistaken.
        key: "testsAny",
        label: "`any` écrits dans les tests",
        read: (report, name) => report.perPackage.find((p) => p.name === name)?.testsAny,
    },
    {
        // The lint gate refuses a complexity above 20; between 10 and 20 nothing held the
        // count. A function made more complex, or a new one born above 10, raises it.
        key: "complexity",
        label: "fonctions de complexité supérieure à 10",
        read: (report, name) =>
            report.perPackage.find((p) => p.name === name)?.lint?.["complexity"] ?? 0,
    },
    {
        // More than three parameters: an options object says what each one is. Existing
        // signatures are frozen at their count; a new one raises it.
        key: "maxParams",
        label: "signatures de plus de trois paramètres",
        read: (report, name) =>
            report.perPackage.find((p) => p.name === name)?.lint?.["max-params"] ?? 0,
    },
];

/**
 * Runs the probe and returns its report.
 *
 * @returns {{ perPackage: {name: string, lint?: Record<string, number>}[], l6: Record<string, {baseline: number, noPropertyAccessFromIndexSignature: number}> }}
 */
function measure() {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "geoleaf-typing-ratchets-"));
    try {
        const run = spawnSync("node", ["scripts/probe-type-strictness.mjs", "--json"], {
            cwd: ROOT,
            encoding: "utf8",
            env: { ...process.env, PROBE_OUT: out },
            maxBuffer: 64 * 1024 * 1024,
        });
        const file = path.join(out, "probe-type-strictness.json");
        if (run.status !== 0 || !fs.existsSync(file)) {
            console.error(`ERROR [${TAG}/TYR-04]: la sonde n'a rien rendu (sortie ${run.status}).`);
            console.error((run.stderr || "").trim().split("\n").slice(-8).join("\n"));
            process.exit(2);
        }
        return JSON.parse(fs.readFileSync(file, "utf8"));
    } finally {
        fs.rmSync(out, { recursive: true, force: true });
    }
}

const report = measure();
const names = report.perPackage.map((p) => p.name).sort();

if (names.length === 0 || !report.l6) {
    console.error(`ERROR [${TAG}/TYR-04]: corpus vide — la sonde n'a placé aucun paquet.`);
    process.exit(2);
}
const broken = names.filter((n) => (report.l6[n]?.baseline ?? 1) !== 0);
if (broken.length > 0) {
    console.error(
        `ERROR [${TAG}/TYR-04]: \`tsc\` ne sort pas à zéro sans l'option pour : ${broken.join(", ")}.`
    );
    console.error(
        "  Le compte du niveau 6 n'est pas lisible. Bâtir (`npx turbo run build`), corriger."
    );
    process.exit(2);
}

/** @type {Record<string, Record<string, number>>} */
const measured = {};
for (const metric of METRICS) {
    measured[metric.key] = {};
    for (const name of names) {
        const value = metric.read(report, name);
        if (typeof value !== "number") {
            console.error(`ERROR [${TAG}/TYR-04]: ${metric.key} illisible pour ${name}.`);
            process.exit(2);
        }
        measured[metric.key][name] = value;
    }
}

const bar = "─".repeat(72);

if (UPDATE) {
    fs.writeFileSync(
        BASELINE,
        JSON.stringify(
            {
                _comment:
                    "TYPING-RATCHETS — comptes par paquet, à la baisse seulement. `assertions` : " +
                    "`as T` non vérifiés (no-unsafe-type-assertion). `indexSignatureAccess` : ce que " +
                    "`noPropertyAccessFromIndexSignature` rapporterait, option activée dans aucun " +
                    "tsconfig suivi. `complexity` : fonctions de complexité supérieure à 10. " +
                    "`maxParams` : signatures de plus de trois paramètres. " +
                    "Régénérer APRÈS avoir fait baisser un compte, ou pour inscrire " +
                    "un paquet neuf — jamais pour faire taire une hausse.",
                _generated: "node scripts/check-typing-ratchets.cjs --update-baseline",
                ...measured,
            },
            null,
            4
        ) + "\n"
    );
    console.log(`✅ [${TAG}] baseline régénérée — ${names.length} paquet(s).`);
    process.exit(0);
}

if (!fs.existsSync(BASELINE)) {
    console.error(`ERROR [${TAG}]: baseline absente.`);
    console.error("  Run: node scripts/check-typing-ratchets.cjs --update-baseline");
    process.exit(2);
}
const baseline = JSON.parse(fs.readFileSync(BASELINE, "utf8"));

const risen = [];
const fallen = [];
const unknown = [];
for (const metric of METRICS) {
    const frozen = baseline[metric.key];
    if (!frozen || typeof frozen !== "object") {
        console.error(`ERROR [${TAG}]: la baseline n'a pas de section \`${metric.key}\`.`);
        process.exit(2);
    }
    for (const name of names) {
        const now = measured[metric.key][name];
        const was = frozen[name];
        if (typeof was !== "number") unknown.push(`${name} — ${metric.label} : ${now}`);
        else if (now > was) risen.push(`${name} — ${metric.label} : ${was} → ${now}`);
        else if (now < was) fallen.push(`${name} — ${metric.label} : ${was} → ${now}`);
    }
}

console.log(bar);
if (risen.length === 0 && fallen.length === 0 && unknown.length === 0) {
    const total = (key) => Object.values(measured[key]).reduce((a, b) => a + b, 0);
    console.log(
        `✅ [${TAG}] ${names.length} paquet(s) — ${total("assertions")} assertion(s), ` +
            `${total("indexSignatureAccess")} lecture(s) par signature d'index, aucun compte en hausse.`
    );
    console.log(bar);
    process.exit(0);
}
if (risen.length > 0) {
    console.error(`❌ [${TAG}/TYR-01] ${risen.length} compte(s) en HAUSSE :`);
    for (const line of risen) console.error(`     ↑ ${line}`);
    console.error(
        "\n  Le cliquet ne remonte pas. Valider la donnée au lieu de l'affirmer (`as T`), ou\n" +
            "  nommer la propriété lue au lieu de passer par la signature d'index."
    );
}
if (unknown.length > 0) {
    console.error(`\n❌ [${TAG}/TYR-03] ${unknown.length} compte(s) d'un paquet hors baseline :`);
    for (const line of unknown) console.error(`     ? ${line}`);
    console.error("\n  Un paquet entre au cliquet par un `--update-baseline` délibéré.");
}
if (fallen.length > 0) {
    console.error(`\n❌ [${TAG}/TYR-02] ${fallen.length} compte(s) en baisse, non enregistré(s) :`);
    for (const line of fallen) console.error(`     ↓ ${line}`);
    console.error("\n  Bonne nouvelle, à enregistrer : `--update-baseline`.");
}
console.log(bar);
process.exit(1);
