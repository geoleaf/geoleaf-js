#!/usr/bin/env node
/*!
 * GeoLeaf — Freshness of the MCP server's sources guide, at publication (SOURCES-FRESH)
 * © 2026 Mattieu Pottier — MIT
 *
 * The server ships a guide of data sources. A source is "recommended" only on a trial of ours,
 * and a trial keeps it recommended for `freshDays` days. The server already decides the level at
 * the moment of each call, so an old guide never CALLS a stale source recommended; what it would
 * do is ship with fewer recommendations than it claims to hold, and with a snapshot of the
 * external list of servers that nobody refreshed.
 *
 * This gate refuses to PUBLISH the server with such a guide:
 *
 *   SOURCES-FRESH-01  a recommended source whose trial is older than `freshDays` → try it again
 *                     and update its date in `packages/mcp/guide/sources.json`, or remove the date.
 *   SOURCES-FRESH-02  the snapshot of the external list was checked more than `freshDays` ago →
 *                     `node scripts/gen-sources-guide.cjs --fetch --sha <sha>`.
 *
 * ## Why at publication only
 *
 * A date ages without a commit. In `ci:local` this gate would turn red on the ninety-first day
 * for every change, related or not, and on the public nightly run — the shape that gets a gate
 * disarmed within the week (the same reasoning keeps DOCS-LIVE out of `ci:local`). At publication
 * the question is actionable: before these bytes leave, is the guide they carry still true?
 *
 * ## Why it asks the registry
 *
 * A publication of the core alone must not be held by the server's guide. When the registry
 * already serves the server at the version of this repository, the server is not part of this
 * publication: the gate says so and passes. Otherwise — a new version, or a package never
 * published — it judges. Network-bound, like DOCS-LIVE: acceptable at publication only.
 *
 * Usage:
 *   node scripts/check-sources-guide-fresh.cjs                  # judged today
 *   node scripts/check-sources-guide-fresh.cjs --now 2027-06-01 # judged on another day
 */

"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const registry = require("./lib/packages.cjs");

const PACKAGE = "@geoleaf/mcp";
const DAY_MS = 86_400_000;

/**
 * @param {string[]} argv
 * @returns {Date}
 */
function dayOfJudgement(argv) {
    const at = argv.indexOf("--now");
    if (at < 0) return new Date();
    const value = String(argv[at + 1]);
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) throw new Error("--now takes a YYYY-MM-DD day");
    return new Date(`${value}T12:00:00Z`);
}

/**
 * Whole days from a `YYYY-MM-DD` day to a date, in UTC.
 *
 * @param {string} day
 * @param {Date} now
 * @returns {number}
 */
function daysSince(day, now) {
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return Math.floor((today - Date.parse(`${day}T00:00:00Z`)) / DAY_MS);
}

/**
 * The version the registry serves, or `null` when the package was never published.
 *
 * @returns {string | null}
 * @throws {Error} When the registry cannot be asked — an unknown answer is not a "no".
 */
function publishedVersion() {
    const r = spawnSync("npm", ["view", PACKAGE, "version"], { encoding: "utf8" });
    if (r.status === 0) return r.stdout.trim();
    if (/E404|404 Not Found/.test(r.stderr)) return null;
    throw new Error(`npm view ${PACKAGE} failed: ${r.stderr.trim().split("\n")[0]}`);
}

/**
 * The faults of a guide on a day.
 *
 * @param {{ freshDays: number, list: { checked: string },
 *   entries: Array<{ id: string, level: string, tried?: string }> }} guide
 * @param {Date} now
 * @returns {string[]}
 */
function faultsOf(guide, now) {
    const faults = [];
    for (const e of guide.entries) {
        if (e.level !== "recommended" || e.tried === undefined) continue;
        const age = daysSince(e.tried, now);
        if (age > guide.freshDays) {
            faults.push(`[SOURCES-FRESH-01] ${e.id} : essai du ${e.tried}, il y a ${age} jours`);
        }
    }
    const listAge = daysSince(guide.list.checked, now);
    if (listAge > guide.freshDays) {
        faults.push(
            `[SOURCES-FRESH-02] liste externe vérifiée le ${guide.list.checked}, il y a ${listAge} jours`
        );
    }
    return faults;
}

function main() {
    const now = dayOfJudgement(process.argv.slice(2));
    const pkg = registry.byName(PACKAGE);
    if (pkg === undefined) throw new Error(`${PACKAGE} not found in the workspace registry`);
    const local = JSON.parse(
        fs.readFileSync(path.join(pkg.absDir, "package.json"), "utf8")
    ).version;
    const served = publishedVersion();
    if (served === local) {
        console.log(
            `✓ [SOURCES-FRESH] ${PACKAGE}@${local} est déjà servi par le registre : hors de cette publication.`
        );
        return;
    }
    const guide = JSON.parse(
        fs.readFileSync(path.join(pkg.absDir, "src", "generated", "sources-guide.json"), "utf8")
    );
    const faults = faultsOf(guide, now);
    const day = now.toISOString().slice(0, 10);
    if (faults.length > 0) {
        console.error(
            `✗ [SOURCES-FRESH] guide des sources périmé au ${day} (seuil ${guide.freshDays} jours) :`
        );
        for (const f of faults) console.error(`    - ${f}`);
        console.error(
            "  Rejouer l'essai et mettre sa date à jour dans packages/mcp/guide/sources.json, ou\n" +
                "  rafraîchir la liste (gen-sources-guide.cjs --fetch --sha <sha>), puis régénérer."
        );
        process.exit(1);
    }
    console.log(
        `✓ [SOURCES-FRESH] guide des sources frais au ${day} (seuil ${guide.freshDays} jours).`
    );
}

try {
    main();
} catch (err) {
    console.error(`✗ [SOURCES-FRESH] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
}
