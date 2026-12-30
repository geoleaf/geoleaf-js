#!/usr/bin/env node
/**
 * LI — every registry entry of `package-lock.json` carries an `integrity` hash, under a
 * shrinking baseline.
 *
 * ## The defect this holds
 *
 * A lock entry installed from the registry but WITHOUT an `integrity` field is fetched by
 * `name@version` and never checked against a hash pinned in the repo. `npm ci` installs it
 * and exits 0 with no warning (measured). The registry's own HTTPS response still carries an
 * integrity for the bytes it serves, so this is not a live RCE — but the repo-pinned
 * guarantee (byte-for-byte reproducibility, detection of a re-publish or a mirror swap at an
 * EQUAL version) is gone for those entries. This gate freezes the current gap and refuses any
 * NEW one, so the coverage can only grow.
 *
 * ## What is measured, and what it deliberately is NOT
 *
 * A `packages` entry is IN SCOPE when its key is a `node_modules/…` path (a hoisted or nested
 * install), it is not a workspace symlink (`link: true`), and it is not resolved from a local
 * or git source (`file:` / `git+…`, for which no registry integrity exists). An in-scope entry
 * is a GAP when it has no `integrity`. The key is the lock PATH — stable across a version bump
 * that keeps the path, so a routine patch of a dependency does not churn the baseline; a NEW
 * package appearing without integrity does.
 *
 * The set was drained on 29/12/2026, by a lock written from nothing: the baseline is empty.
 *
 * ⚠️ A plain re-generation does not drain it. Measured on this repo, 31/08/2026: `npm install` (npm 10.9.8), a clean `rm -rf node_modules &&
 * npm install`, and `npm@11.6.2 install --package-lock-only` ALL leave the exact same set:
 * npm keeps what an existing lock says, and an entry without a hash stays without one.
 *
 * 🛑 **The gap is NOT a development-only matter.** The frozen set held PRODUCTION dependencies
 * too — code that is bundled into what this repository builds and ships. The run prints the
 * split (production, optional, development) on every pass.
 *
 * Draining the set takes a lock written from NOTHING (no `node_modules`, no lock), under the
 * declared `packageManager`. ⚠️ That resolution obeys the quarantine of `.npmrc`: it fails
 * (`ETARGET`) as long as a range of a manifest can only be met by a version younger than seven
 * days, and it resolves an OLDER version than the lock holds wherever the newest one is still
 * in quarantine (both measured 24/12/2026). Read the version diff before keeping the result.
 * Read also the MAJORS it lets in: a package that no manifest bounds takes its newest version
 * (`typescript` 6 at the root, measured 29/12/2026, until the root declared its own range).
 * This gate's job is to stop the gap from coming back.
 *
 *   LI-01  an in-scope entry absent from the baseline and lacking `integrity` → ERROR.
 *   LI-02  a baseline entry now carrying `integrity` (or whose path is gone) → ERROR until
 *          tightened (ratchet down via --update-baseline).
 *   LI-03  fewer than 500 in-scope entries found → refuse to conclude (broken/empty lock reads
 *          as a clean repository otherwise).
 *   LI-04  the quarantine of `.npmrc` (`min-release-age`, seven days at least) is declared
 *          AND the declared `packageManager` is an npm that honours it (11.10.0 or later).
 *          An older npm reads the setting and installs the fresh version anyway (measured
 *          with 11.6.2): lowering the version would switch the quarantine off in silence.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const LOCK_PATH = path.join(ROOT, "package-lock.json");
const BASELINE_PATH = path.join(__dirname, ".baselines", "lock-integrity.json");
const UPDATE = process.argv.includes("--update-baseline");
const FLOOR = 500;

/** True when the entry is installed from the registry and should therefore carry an integrity. */
function isRegistryEntry(key, meta) {
    if (key === "") return false; // the root project
    if (!key.includes("node_modules/")) return false; // a local workspace package
    if (meta.link === true) return false; // a symlink to a workspace
    if (typeof meta.version !== "string") return false; // not an installed package
    const resolved = meta.resolved;
    if (
        typeof resolved === "string" &&
        (resolved.startsWith("file:") || resolved.startsWith("git+"))
    ) {
        return false; // local or git source — no registry integrity exists for it
    }
    return true;
}

/** First npm that refuses a version younger than `min-release-age`. */
const QUARANTINE_NPM = [11, 10, 0];
const QUARANTINE_DAYS = 7;

/** Why the quarantine is not in force, or `null` when it is. */
function quarantineDefect() {
    const npmrcPath = path.join(ROOT, ".npmrc");
    const npmrc = fs.existsSync(npmrcPath) ? fs.readFileSync(npmrcPath, "utf8") : "";
    const days = /^min-release-age\s*=\s*(\d+)\s*$/m.exec(npmrc);
    if (!days) return "`.npmrc` ne déclare pas `min-release-age`";
    if (Number(days[1]) < QUARANTINE_DAYS) {
        return `\`min-release-age=${days[1]}\` — sous les ${QUARANTINE_DAYS} jours`;
    }
    const manager = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
    const version = /^npm@(\d+)\.(\d+)\.(\d+)$/.exec(String(manager.packageManager));
    if (!version) return `\`packageManager\` illisible : ${manager.packageManager}`;
    const got = version.slice(1).map(Number);
    for (let i = 0; i < 3; i++) {
        if (got[i] > QUARANTINE_NPM[i]) return null;
        if (got[i] < QUARANTINE_NPM[i]) {
            return `\`packageManager\` vaut ${manager.packageManager}, qui ignore le réglage (il faut npm ${QUARANTINE_NPM.join(".")} au moins)`;
        }
    }
    return null;
}

const lock = JSON.parse(fs.readFileSync(LOCK_PATH, "utf8"));
const pkgs = lock.packages || {};

let inScope = 0;
const gaps = [];
// What an entry without a hash reaches: the code this repository builds and ships
// (production), or only its toolchain (development). npm writes the flags; no flag at all is
// a production dependency.
const split = { production: 0, optional: 0, development: 0 };
for (const [key, meta] of Object.entries(pkgs)) {
    if (!isRegistryEntry(key, meta)) continue;
    inScope++;
    if (meta.integrity) continue;
    gaps.push(key);
    if (meta.dev === true) split.development++;
    else if (meta.optional === true || meta.devOptional === true) split.optional++;
    else split.production++;
}
gaps.sort();

console.log(`\x1b[2m── LI — le lock pinne l'intégrité de chaque dépendance de registre ──\x1b[0m`);
console.log(
    `  ${inScope} entrée(s) de registre · ${gaps.length} SANS \`integrity\` (chemin du lock)`
);
console.log(
    `  dont ${split.production} de PRODUCTION, ${split.optional} optionnelle(s), ${split.development} de développement`
);

if (inScope < FLOOR) {
    console.error(
        `❌ [LI-03] ${inScope} entrées de registre — sous le plancher de ${FLOOR} : lock cassé, refus de conclure.`
    );
    process.exit(1);
}

if (UPDATE) {
    fs.mkdirSync(path.dirname(BASELINE_PATH), { recursive: true });
    fs.writeFileSync(
        BASELINE_PATH,
        JSON.stringify(
            {
                _comment:
                    "LI-01/02 — entrées de registre de package-lock.json SANS `integrity`, gelées à la pose. Liste DÉCROISSANTE : peupler l'intégrité (régénération délibérée du lock sous le packageManager déclaré) puis resserrer via --update-baseline. Clé = chemin du lock (stable au patch de version). Le gel ne prouve PAS que le reste est trivialement drainable, et il porte aussi des dépendances de PRODUCTION : la répartition s'imprime à chaque passage. Ce que la gate empêche, c'est la CROISSANCE de l'écart.",
                _generated: "node scripts/check-lock-integrity.cjs --update-baseline",
                count: gaps.length,
                entries: gaps,
            },
            null,
            4
        ) + "\n"
    );
    console.log(`\x1b[32m✓\x1b[0m baseline écrite — ${gaps.length} entrée(s).`);
    process.exit(0);
}

if (!fs.existsSync(BASELINE_PATH)) {
    console.error(`❌ [LI] baseline absente — première pose : --update-baseline`);
    process.exit(1);
}
const baseline = new Set(JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8")).entries);
const observed = new Set(gaps);
const neuf = gaps.filter((k) => !baseline.has(k));
const gueris = [...baseline].filter((k) => !observed.has(k)).sort();

let failed = false;
if (neuf.length) {
    failed = true;
    console.error(`❌ [LI-01] ${neuf.length} entrée(s) SANS integrity nouvelle(s) :`);
    for (const k of neuf.slice(0, 20)) console.error(`   + ${k}`);
    console.error(`   Régénérer le lock pour pinner l'intégrité — ne pas élargir la baseline.`);
}
if (gueris.length) {
    failed = true;
    console.error(`❌ [LI-02] ${gueris.length} entrée(s) désormais couverte(s) — resserrer :`);
    for (const k of gueris.slice(0, 20)) console.error(`   − ${k}`);
    console.error(`   \x1b[2mnode scripts/check-lock-integrity.cjs --update-baseline\x1b[0m`);
}
const quarantine = quarantineDefect();
if (quarantine) {
    failed = true;
    console.error(
        `❌ [LI-04] la quarantaine des dépendances n'est pas en vigueur : ${quarantine}.`
    );
}
if (failed) process.exit(1);
console.log(
    `\x1b[32m✓ LI\x1b[0m — aucune entrée sans integrity nouvelle (${baseline.size} gelée(s)) ; quarantaine de ${QUARANTINE_DAYS} jours en vigueur.`
);
