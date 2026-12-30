#!/usr/bin/env node
/*!
 * GeoLeaf — gate d'outillage
 * © 2026 Mattieu Pottier · MIT
 */

/**
 * @file check-tooling-typecheck.cjs
 * @description TOOLING-TS — decreasing ratchet on the typing of `scripts/`,
 * `e2e/` and the root configs.
 *
 * ## 🛑 WHY A RATCHET AND NOT A GREEN
 *
 * These three corpora were covered by **no** tsconfig — neither editor nor
 * compiler. `tsconfig.tooling.json` now covers them with `checkJs: true`, and
 * the first run renders **301 errors**. Requiring zero right away would amount
 * to not laying the coverage at all; accepting a tsconfig without `checkJs`
 * would amount to laying a **decorative** perimeter — the exact defect being
 * removed.
 *
 * The ratchet is the third way, and it is this repo's idiom: the debt is
 * **numbered**, it can only **shrink**, and any regression reddens the same day.
 *
 * ## ⚠️ WHAT THIS GATE DOES NOT SAY
 *
 * A count that does not rise does not prove no error appeared: one fixed and one
 * introduced cancel out. The ratchet guards an **envelope**, not a list. A
 * choice — a `tsc` error list anchors on line numbers, and those drift at the
 * first reformat, producing reds that designate nothing.
 *
 * ## The E2E files written in TypeScript: strict, and no ratchet
 *
 * `tsconfig.e2e.json` compiles `e2e/**\/*.ts` in strict mode, and ONE error is enough to
 * redden. They are new files: nothing justifies a debt there. Every `.ts` on disk must be in
 * the program, otherwise the zero would prove nothing.
 *
 * ## The build scripts of the packages: strict too, and every JavaScript file is covered
 *
 * `tsconfig.build-scripts.json` compiles the Rollup configurations, the shared build
 * configuration, the libraries' tools, the Claude plugin's start-up files and the fixture
 * generators. No error is tolerated there. Then every JavaScript file of the repository must be
 * in one of the checked programs, or in `UNCHECKED` with its reason: a file outside them all is
 * typed by nothing, and nothing else says so.
 *
 * Usage :
 *   node scripts/check-tooling-typecheck.cjs
 *   node scripts/check-tooling-typecheck.cjs --update-baseline
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const ts = require("typescript");

const { isInternal } = require("./lib/public-partition.cjs");

const ROOT = path.resolve(__dirname, "..");
const BASELINE = path.join(ROOT, "scripts/.baselines/tooling-typecheck.json");
const PROJECT = "tsconfig.tooling.json";
const UPDATE = process.argv.includes("--update-baseline");

const E2E_PROJECT = "tsconfig.e2e.json";

/**
 * Compiles the TypeScript E2E files in strict mode and exits on the first defect.
 *
 * @returns {number} How many `.ts` files of `e2e/` were compiled.
 */
function checkE2eStrict() {
    const onDisk = /** @type {string[]} */ (
        fs.readdirSync(path.join(ROOT, "e2e"), { recursive: true, encoding: "utf8" })
    )
        .filter((f) => /\.[cm]?ts$/.test(f))
        .map((f) => path.join(ROOT, "e2e", f));
    if (onDisk.length === 0) return 0; // `tsc` refuses an empty `include`

    const run = spawnSync("npx", ["tsc", "-p", E2E_PROJECT, "--listFiles"], {
        cwd: ROOT,
        encoding: "utf8",
    });
    const output = `${run.stdout || ""}${run.stderr || ""}`.split("\n");
    // A helper still in `.js` and marked `@ts-check` is judged here too, in strict mode, whatever
    // `checkJs` says. Its errors are not this program's: the ratchet below counts them.
    const errors = output.filter((l) => /error TS\d+/.test(l) && !/^[^(]+\.[cm]?js\(/.test(l));
    const compiled = new Set(output.map((l) => l.trim()));
    const missed = onDisk.filter((f) => !compiled.has(f));

    if (errors.length > 0) {
        console.error(
            `\n❌ [TOOLING-TS] ${errors.length} erreur(s) de typage strict dans les E2E en ` +
                `TypeScript (${E2E_PROJECT}) — aucune n'est tolérée :\n\n${errors.join("\n")}\n`
        );
        process.exit(1);
    }
    if (missed.length > 0) {
        console.error(
            `ERROR [TOOLING-TS]: ${E2E_PROJECT} ne compile pas tous les E2E en TypeScript :\n` +
                missed.map((f) => `     ${path.relative(ROOT, f)}`).join("\n") +
                "\n   Un fichier hors du programme n'est pas typé : la gate refuse de conclure."
        );
        process.exit(2);
    }
    return onDisk.length;
}

const BUILD_PROJECT = "tsconfig.build-scripts.json";

/** Every program that judges JavaScript: the two of this gate, and those of SHIPPED-JS. */
const JS_PROJECTS = [
    PROJECT,
    BUILD_PROJECT,
    "tsconfig.app-init.json",
    "tsconfig.app-guard.json",
    "tsconfig.service-worker.json",
];

/** The JavaScript files no program checks, each with its reason. */
const UNCHECKED = new Map([
    [
        "packages/mcp/bin/geoleaf-mcp.js",
        "une ligne qui importe le `dist/` du paquet : la compiler jugerait le code produit",
    ],
]);

/**
 * The repository files a project names, by their path from the root. Read from its configuration:
 * no program is built for it.
 *
 * @param {string} project
 * @returns {string[]}
 */
function filesOf(project) {
    const { config } = ts.readConfigFile(path.join(ROOT, project), ts.sys.readFile);
    return ts
        .parseJsonConfigFileContent(config, ts.sys, ROOT)
        .fileNames.map((f) => path.relative(ROOT, f).split(path.sep).join("/"));
}

/**
 * Compiles the build scripts in strict mode and exits on the first defect.
 *
 * The scripts they import belong to the ratchet below: their errors are counted there.
 */
function checkBuildScriptsStrict() {
    const run = spawnSync("npx", ["tsc", "-p", BUILD_PROJECT], { cwd: ROOT, encoding: "utf8" });
    const errors = `${run.stdout || ""}${run.stderr || ""}`
        .split("\n")
        .filter((l) => /error TS\d+/.test(l) && !l.startsWith("scripts/"));
    if (errors.length === 0) return;
    console.error(
        `\n❌ [TOOLING-TS] ${errors.length} erreur(s) de typage strict dans les scripts de ` +
            `construction (${BUILD_PROJECT}) — aucune n'est tolérée :\n\n${errors.join("\n")}\n`
    );
    process.exit(1);
}

/**
 * Refuses a JavaScript file that no program checks, and an exemption without an object.
 *
 * @returns {number} How many JavaScript files the repository holds.
 */
function checkEveryJsIsCovered() {
    const listing = spawnSync(
        "git",
        ["ls-files", "-co", "--exclude-standard", "--", "*.js", "*.mjs", "*.cjs"],
        { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
    );
    const onDisk = [...new Set((listing.stdout || "").split("\n"))].filter(
        (f) => f !== "" && !isInternal(f) && fs.existsSync(path.join(ROOT, f))
    );
    const checked = new Set(JS_PROJECTS.flatMap(filesOf));
    const missed = onDisk.filter((f) => !checked.has(f) && !UNCHECKED.has(f));
    const stale = [...UNCHECKED.keys()].filter((f) => checked.has(f) || !onDisk.includes(f));
    if (onDisk.length === 0 || missed.length > 0 || stale.length > 0) {
        console.error(
            `\n❌ [TOOLING-TS] ${missed.length} fichier(s) JavaScript sans contrôle de type, ` +
                `${stale.length} exemption(s) sans objet, sur ${onDisk.length} fichier(s) :\n` +
                [...missed, ...stale].map((f) => `     ${f}`).join("\n") +
                "\n\n   L'écrire en TypeScript, ou l'ajouter à l'`include` de " +
                `${BUILD_PROJECT} et corriger ses types.\n`
        );
        process.exit(1);
    }
    return onDisk.length;
}

const e2eStrict = checkE2eStrict();
console.log(`✅ [TOOLING-TS] ${e2eStrict} fichier(s) E2E en TypeScript, strict, 0 erreur.`);

checkBuildScriptsStrict();
const jsFiles = checkEveryJsIsCovered();
console.log(
    `✅ [TOOLING-TS] ${jsFiles} fichier(s) JavaScript, tous contrôlés ` +
        `(${UNCHECKED.size} exempté) — scripts de construction : strict, 0 erreur.`
);

const res = spawnSync("npx", ["tsc", "-p", PROJECT], { cwd: ROOT, encoding: "utf8" });
const out = `${res.stdout || ""}${res.stderr || ""}`;
const lines = out.split("\n").filter((l) => /error TS\d+/.test(l));

// 🛑 ANTI-EMPTY-GATE FLOOR. A `tsc` that renders NOTHING can mean "zero errors"
// or "the project compiled no file" — an `include` that no longer matches
// produces silence both times. The two are told apart by counting the files
// actually seen.
const listed = spawnSync("npx", ["tsc", "-p", PROJECT, "--listFiles"], {
    cwd: ROOT,
    encoding: "utf8",
});
const ours = (listed.stdout || "")
    .split("\n")
    .filter((f) => f.startsWith(ROOT) && !f.includes("node_modules")).length;

if (ours === 0) {
    console.error(
        `ERROR [TOOLING-TS]: 0 fichier du dépôt compilé par ${PROJECT}.\n` +
            "   L'`include` ne matche plus rien — l'instrument est cassé, pas le code.\n" +
            "   La gate refuse de conclure."
    );
    process.exit(2);
}

const count = lines.length;

if (UPDATE) {
    fs.mkdirSync(path.dirname(BASELINE), { recursive: true });
    fs.writeFileSync(
        BASELINE,
        JSON.stringify(
            {
                _comment:
                    "Nombre d'erreurs `tsc --checkJs` sur scripts/, e2e/ et les configs " +
                    "racine. Ce nombre ne peut que DÉCROÎTRE (TOOLING-TS). Ne jamais le remonter " +
                    "à la main : corrigez, ou expliquez pourquoi la hausse est légitime dans le " +
                    "commit qui la porte.",
                _generated: "node scripts/check-tooling-typecheck.cjs --update-baseline",
                maxErrors: count,
                filesCompiled: ours,
            },
            null,
            4
        ) + "\n"
    );
    console.log(`✅ [TOOLING-TS] baseline écrite — ${count} erreur(s), ${ours} fichier(s).`);
    process.exit(0);
}

if (!fs.existsSync(BASELINE)) {
    console.error("ERROR [TOOLING-TS]: baseline absente.");
    console.error("Lancer : node scripts/check-tooling-typecheck.cjs --update-baseline");
    process.exit(2);
}

const { maxErrors } = JSON.parse(fs.readFileSync(BASELINE, "utf8"));

if (count > maxErrors) {
    console.error(
        `\n❌ [TOOLING-TS] ${count} erreur(s) de typage pour un plafond de ${maxErrors}.\n\n` +
            lines.slice(0, 15).join("\n") +
            (lines.length > 15 ? `\n   … ${lines.length - 15} de plus` : "") +
            `\n\n   Le cliquet ne remonte pas. Corrigez, ou — si la hausse est délibérée —\n` +
            `   motivez-la dans le commit et régénérez avec --update-baseline.\n`
    );
    process.exit(1);
}

if (count < maxErrors) {
    console.log(
        `✅ [TOOLING-TS] ${count} erreur(s) — le cliquet DESCEND (plafond ${maxErrors}).\n` +
            `   Resserrez-le : node scripts/check-tooling-typecheck.cjs --update-baseline`
    );
    process.exit(0);
}

console.log(
    `✅ [TOOLING-TS] ${count} erreur(s), plafond tenu — ${ours} fichier(s) compilés ` +
        `(scripts/, e2e/, configs racine).`
);
process.exit(0);
