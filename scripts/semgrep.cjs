#!/usr/bin/env node
/**
 * SG — the Semgrep rules of the repository, counted per rule and per file, under a ratchet.
 *
 * ## What this holds that nothing else holds
 *
 * Four patterns a type checker accepts and a linter rule does not name (`semgrep/regles.yml`):
 * parsed or fetched JSON cast to a type (`json-cast`) or bound to one
 * (`unvalidated-json-input`) — the type then describes data nobody checked —, a window
 * message listener that never reads the origin (`message-without-origin`), and a command
 * handed to a shell (`shell-command`). Each existing site is frozen; a NEW one reddens, and
 * the answer is to validate at the entry, or to raise the baseline on purpose, in a commit
 * that says why.
 *
 * ## How it runs
 *
 *   · In the Semgrep image, pinned by DIGEST (a tag is mutable), with `--network none` and
 *     `--metrics=off`: nothing leaves the machine, and the verdict does not depend on a
 *     registry being reachable. The tree is mounted read-only.
 *   · The rules' own test cases (`semgrep/regles.ts`) are replayed FIRST. A rule that an
 *     engine upgrade or an edit made mute would otherwise count zero and come out green.
 *   · Scanned: `src/` of every package of `scripts/lib/packages.cjs`, the application shell
 *     and `scripts/`. Not scanned: tests, mocks and fixtures — a test parses what it wrote.
 *
 *   SG-00  docker or the image is missing → refuse to conclude (never a green skip).
 *   SG-01  the rules' test cases fail → ERROR.
 *   SG-02  a (rule, file) count above its baseline → ERROR.
 *   SG-03  a (rule, file) count below its baseline → ERROR until tightened (--update-baseline).
 *   SG-04  a file Semgrep read only in part, absent from the frozen list → ERROR: what the
 *          engine cannot parse it does not check, and the run says so instead of hiding it.
 *   SG-05  fewer than 500 files scanned → refuse to conclude.
 *
 * ## What it does NOT see
 *
 *   · A cast written in two statements (`const raw = await r.json(); use(raw as T)`), or
 *     hidden behind a helper typed `Promise<T>`. The typing ratchets count every `as T`.
 *   · The parts of the files listed under `partiallyParsed` in the baseline.
 *
 * ## The registry rule sets — a diagnostic, not the gate
 *
 * `--registry` adds the sets the audit of the controls retained: `p/typescript`,
 * `p/javascript`, `p/nodejs`, `p/owasp-top-ten`, `p/security-audit`. It needs the network
 * (the sets are fetched), so it prints its findings and never gates. Read at laying, they
 * held no exploitable finding; the false positives then set aside were: the `onmessage` of
 * the dedicated GeoJSON worker (it only hears its own page), a form label taken for a
 * password, `Math.random()` used as a fallback for non-secret identifiers, the dynamic
 * imports of the preview page of the MCP server (paths it serves itself), and values
 * injected in a `<script>` by security tests, on purpose.
 *
 * Usage: node scripts/semgrep.cjs [--update-baseline] [--registry]
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const packages = require("./lib/packages.cjs");

const ROOT = path.resolve(__dirname, "..");
const BASELINE_PATH = path.join(__dirname, ".baselines", "semgrep.json");
const RULES_DIR = "scripts/semgrep";
const IMAGE =
    "semgrep/semgrep@sha256:2408c330d17e5454690bb878ecbe48161ca20dca131c763128f0dc4b01e27d40";
const REGISTRY_SETS = [
    "p/typescript",
    "p/javascript",
    "p/nodejs",
    "p/owasp-top-ten",
    "p/security-audit",
];
const EXCLUDES = [
    "node_modules",
    "dist",
    "__tests__",
    "__mocks__",
    "__fixtures__",
    "fixtures",
    "*.test.*",
    "*.spec.*",
    RULES_DIR,
];
const FLOOR = 500;
const UPDATE = process.argv.includes("--update-baseline");
const REGISTRY = process.argv.includes("--registry");

/** The directories handed to the scan: every package's `src/`, the shell, the tooling. */
function targets() {
    const out = [];
    for (const pkg of packages.all()) {
        const src = path.join(pkg.dir, "src");
        if (fs.existsSync(path.join(ROOT, src))) out.push(src);
        else if (pkg.dir.startsWith("apps/")) out.push(pkg.dir);
    }
    if (out.length < 10) {
        throw new Error(
            `[SG] ${out.length} source directories found — the package list is broken.`
        );
    }
    out.push("scripts");
    return out;
}

/** Runs Semgrep in its image; `network` is false for everything that gates. */
function semgrep(args, network) {
    const user =
        typeof process.getuid === "function"
            ? ["-u", `${process.getuid()}:${process.getgid()}`]
            : [];
    return spawnSync(
        "docker",
        [
            "run",
            "--rm",
            ...(network ? [] : ["--network", "none"]),
            ...user,
            "-e",
            "HOME=/tmp",
            "-v",
            `${ROOT}:/src:ro`,
            "-w",
            "/src",
            IMAGE,
            "semgrep",
            ...args,
        ],
        { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }
    );
}

function refuse(code, message) {
    console.error(`❌ [${code}] ${message}`);
    process.exit(1);
}

/** `{ "rule|file": count }` and the sorted list of partially parsed files. */
function scan(configs, network) {
    const args = ["scan", "--metrics=off", "--disable-version-check", "--json", "--quiet"];
    for (const config of configs) args.push("--config", config);
    for (const exclude of EXCLUDES) args.push("--exclude", exclude);
    const run = semgrep([...args, ...targets()], network);
    if (run.status !== 0 || !run.stdout) {
        refuse(
            "SG-00",
            `le balayage n'a pas rendu de résultat (code ${run.status}).\n${run.stderr}`
        );
    }
    const report = JSON.parse(run.stdout);
    const counts = {};
    for (const result of report.results) {
        const rule = String(result.check_id).split(".").pop();
        const key = `${rule}|${result.path}`;
        counts[key] = (counts[key] ?? 0) + 1;
    }
    const partial = new Set();
    for (const error of report.errors) {
        if (typeof error.path === "string") partial.add(error.path);
    }
    return { counts, partial: [...partial].sort(), scanned: report.paths.scanned.length };
}

function perRule(counts) {
    const totals = {};
    for (const [key, n] of Object.entries(counts)) {
        const rule = key.split("|")[0];
        totals[rule] = (totals[rule] ?? 0) + n;
    }
    return Object.entries(totals)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([rule, n]) => `${rule} ${n}`)
        .join(" · ");
}

console.log(`\x1b[2m── SG — règles Semgrep du dépôt, cliquet par règle et par fichier ──\x1b[0m`);

const probe = spawnSync("docker", ["image", "inspect", IMAGE], { encoding: "utf8" });
if (probe.error || probe.status !== 0) {
    refuse(
        "SG-00",
        `docker ou l'image Semgrep manque : la gate refuse de conclure.\n   docker pull ${IMAGE}`
    );
}

if (REGISTRY) {
    const { counts } = scan(REGISTRY_SETS, true);
    console.log(
        `  jeux du registre (diagnostic, hors gate) : ${perRule(counts) || "aucun constat"}`
    );
    for (const key of Object.keys(counts).sort()) console.log(`   · ${key} ×${counts[key]}`);
    process.exit(0);
}

const cases = semgrep(
    ["--test", "--metrics=off", "--disable-version-check", `/src/${RULES_DIR}`],
    false
);
if (cases.status !== 0) {
    refuse("SG-01", `les cas de test des règles échouent.\n${cases.stdout}${cases.stderr}`);
}

const { counts, partial, scanned } = scan([`/src/${RULES_DIR}/regles.yml`], false);
console.log(`  ${scanned} fichier(s) lus · ${perRule(counts) || "aucun constat"}`);
if (partial.length) console.log(`  lus en partie seulement : ${partial.join(", ")}`);
if (scanned < FLOOR) {
    refuse("SG-05", `${scanned} fichiers lus — sous le plancher de ${FLOOR} : refus de conclure.`);
}

if (UPDATE) {
    const sorted = {};
    for (const key of Object.keys(counts).sort()) sorted[key] = counts[key];
    fs.writeFileSync(
        BASELINE_PATH,
        JSON.stringify(
            {
                _comment:
                    "SG-02/03 — constats Semgrep gelés, clé « règle|fichier ». Liste DÉCROISSANTE : valider la donnée à l'entrée, puis resserrer. `partiallyParsed` : fichiers que le moteur ne lit qu'en partie, donc ne vérifie qu'en partie.",
                _generated: "node scripts/semgrep.cjs --update-baseline",
                counts: sorted,
                partiallyParsed: partial,
            },
            null,
            4
        ) + "\n"
    );
    console.log(`\x1b[32m✓\x1b[0m baseline écrite — ${Object.keys(sorted).length} clé(s).`);
    process.exit(0);
}

if (!fs.existsSync(BASELINE_PATH))
    refuse("SG", "baseline absente — première pose : --update-baseline");
const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));
let failed = false;
for (const key of Object.keys(counts).sort()) {
    const frozen = baseline.counts[key] ?? 0;
    if (counts[key] > frozen) {
        failed = true;
        console.error(`❌ [SG-02] ${key} : ${frozen} → ${counts[key]}`);
    }
}
for (const key of Object.keys(baseline.counts).sort()) {
    const now = counts[key] ?? 0;
    if (now < baseline.counts[key]) {
        failed = true;
        console.error(`❌ [SG-03] ${key} : ${baseline.counts[key]} → ${now} — resserrer.`);
    }
}
const frozenPartial = new Set(baseline.partiallyParsed);
for (const file of partial) {
    if (!frozenPartial.has(file)) {
        failed = true;
        console.error(`❌ [SG-04] ${file} n'est plus lu qu'en partie par le moteur.`);
    }
}
if (failed) {
    console.error(
        `   Valider la donnée à l'entrée (SG-02), ou \x1b[2mnode scripts/semgrep.cjs --update-baseline\x1b[0m (SG-03).`
    );
    process.exit(1);
}
console.log(
    `\x1b[32m✓ SG\x1b[0m — aucun constat neuf (${Object.keys(baseline.counts).length} clé(s) gelée(s)).`
);
