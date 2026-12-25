#!/usr/bin/env node
/*!
 * GeoLeaf — gate d'outillage
 * © 2026 Mattieu Pottier · MIT
 */

/**
 * @file check-shipped-js-typecheck.cjs
 * @description SHIPPED-JS — the two JavaScript files shipped as written, under a type checker.
 *
 * The service worker (`sw-core.js`) and the application's bootstrap (`init.js`) are not
 * compiled from TypeScript: they are copied into every deployed variant. No tsconfig saw them,
 * so a call the namespace does not carry, or a member read on the wrong event, was found in a
 * browser. Each now has a strict `checkJs` configuration of its own — one in a worker scope,
 * the other in the DOM and against the ambient types the core publishes.
 *
 * ## What it refuses
 *
 *   SJT-01  An error count that rises, per file and per error code.
 *   SJT-02  A count that fell and was not recorded (`--update-baseline`).
 *   SJT-03  A file that is not in its program — the configuration no longer reaches it, and a
 *           zero would prove nothing. So is a core that is not built: the bootstrap is checked
 *           against `dist/types`, and without them every call would be an error of its own.
 *
 * ## What is frozen, and why it is not fixed
 *
 * `init.js` reads the bare global `GeoLeaf`, which the core declares possibly undefined: the
 * namespace is assembled across the boot. The bootstrap is a module script placed after the
 * core's, a load order no compiler sees, and it is the file an integrator copies — a cast on
 * each call would be noise in a template. Those "possibly undefined" are frozen by code.
 * `sw-core.js` keeps one, on declarations read back from IndexedDB through an untyped helper.
 *
 * A count per CODE, not a list of lines: line numbers drift at the first edit and would
 * produce reds that designate nothing.
 *
 * Usage :
 *   node scripts/check-shipped-js-typecheck.cjs
 *   node scripts/check-shipped-js-typecheck.cjs --update-baseline
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const registry = require("./lib/packages.cjs");

const ROOT = path.resolve(__dirname, "..");
const BASELINE = path.join(ROOT, "scripts/.baselines/shipped-js-typecheck.json");
const UPDATE = process.argv.includes("--update-baseline");

const CORE_DIR = path.resolve(ROOT, registry.byName("@geoleaf/core").dir);
const APP_DIR = path.resolve(ROOT, registry.byName("@geoleaf/app").dir);

/** Each shipped file and the configuration that checks it. */
const TARGETS = [
    {
        file: path.join(CORE_DIR, "src/kernel/storage/sw-core.js"),
        project: "tsconfig.service-worker.json",
    },
    {
        file: path.join(APP_DIR, "init.js"),
        project: "tsconfig.app-init.json",
        needs: path.join(CORE_DIR, "dist/types/global.d.ts"),
    },
    {
        file: path.join(APP_DIR, "boot-guard.js"),
        project: "tsconfig.app-guard.json",
    },
];

/**
 * @param {string} message
 * @returns {never}
 */
function refuse(message) {
    console.error(`ERROR [SHIPPED-JS/SJT-03]: ${message}\n   La gate refuse de conclure.`);
    process.exit(2);
}

/**
 * Compiles one target and counts its errors by code.
 *
 * @param {{ file: string, project: string, needs?: string }} target
 * @returns {Record<string, number>}
 */
function measure(target) {
    const rel = path.relative(ROOT, target.file);
    if (!fs.existsSync(target.file)) refuse(`${rel} est introuvable.`);
    if (target.needs && !fs.existsSync(target.needs)) {
        refuse(
            `${path.relative(ROOT, target.needs)} est absent — bâtir le cœur ` +
                "(`npx turbo run build`)."
        );
    }
    const run = spawnSync("npx", ["tsc", "-p", target.project, "--listFiles"], {
        cwd: ROOT,
        encoding: "utf8",
    });
    const lines = `${run.stdout || ""}${run.stderr || ""}`.split("\n");
    if (!lines.some((l) => l.trim() === target.file)) {
        refuse(`${target.project} ne compile pas ${rel}.`);
    }
    /** @type {Record<string, number>} */
    const counts = {};
    for (const line of lines) {
        const code = /error (TS\d+)/.exec(line)?.[1];
        if (!code) continue;
        // An error outside the target is a broken configuration, not a debt of the file.
        if (!line.startsWith(`${rel}(`)) refuse(`${target.project} — ${line.trim()}`);
        counts[code] = (counts[code] ?? 0) + 1;
    }
    return counts;
}

/** @type {Record<string, Record<string, number>>} */
const measured = {};
for (const target of TARGETS) measured[path.relative(ROOT, target.file)] = measure(target);

/**
 * @param {Record<string, number>} counts
 * @returns {number}
 */
const total = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);

if (UPDATE) {
    fs.writeFileSync(
        BASELINE,
        JSON.stringify(
            {
                _comment:
                    "Erreurs de typage strict des deux fichiers JavaScript livrés tels " +
                    "qu'écrits, par fichier et par code (SHIPPED-JS). Ne peut que décroître.",
                _generated: "node scripts/check-shipped-js-typecheck.cjs --update-baseline",
                files: measured,
            },
            null,
            4
        ) + "\n"
    );
    console.log("✅ [SHIPPED-JS] baseline écrite.");
    process.exit(0);
}

if (!fs.existsSync(BASELINE)) {
    console.error("ERROR [SHIPPED-JS]: baseline absente — relancer avec --update-baseline.");
    process.exit(2);
}

/** @type {{ files: Record<string, Record<string, number>> }} */
const { files: frozen } = JSON.parse(fs.readFileSync(BASELINE, "utf8"));
const rises = [];
const falls = [];
for (const [file, counts] of Object.entries(measured)) {
    const before = frozen[file] ?? {};
    for (const code of new Set([...Object.keys(counts), ...Object.keys(before)])) {
        const now = counts[code] ?? 0;
        const then = before[code] ?? 0;
        if (now > then) rises.push(`     ↑ ${file} — ${code} : ${then} → ${now}`);
        if (now < then) falls.push(`     ↓ ${file} — ${code} : ${then} → ${now}`);
    }
}

if (rises.length > 0) {
    console.error(
        `\n❌ [SHIPPED-JS/SJT-01] ${rises.length} compte(s) en HAUSSE :\n${rises.join("\n")}\n\n` +
            "   Le détail : `npx tsc -p <le tsconfig du fichier>`. Le cliquet ne remonte pas.\n"
    );
    process.exit(1);
}
if (falls.length > 0) {
    console.error(
        `\n❌ [SHIPPED-JS/SJT-02] ${falls.length} compte(s) en baisse, non enregistré(s) :\n` +
            `${falls.join("\n")}\n\n   Bonne nouvelle, à enregistrer : \`--update-baseline\`.\n`
    );
    process.exit(1);
}

console.log(
    "✅ [SHIPPED-JS] " +
        Object.entries(measured)
            .map(([file, counts]) => `${path.basename(file)} : ${total(counts)} erreur(s) gelée(s)`)
            .join(" · ") +
        " — aucune neuve."
);
