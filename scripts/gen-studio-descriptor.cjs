#!/usr/bin/env node
/*!
 * GeoLeaf — Generator of the studio's settings descriptor
 * © 2026 Mattieu Pottier — MIT
 *
 * The studio edits every parameter of a profile through forms generated from ONE descriptor.
 * That descriptor is built here from the sources that already state each parameter — the
 * configuration inventory, the profile schemas, the capabilities' `configSchema`, the plugins'
 * defaults tables — plus the studio's editorial table, the only hand-written input (which keys
 * apply live, which are advanced). The build logic is `lib/studio-descriptor-build.cjs`.
 *
 * ## Modes
 *
 *   node scripts/gen-studio-descriptor.cjs           # writes the descriptor
 *   node scripts/gen-studio-descriptor.cjs --check   # exit 1 if the committed one is stale
 *
 * ## Why it refuses instead of choosing
 *
 * A source that contradicts another — a default stated twice with two values, a type the
 * inventory and the schema disagree on, an editorial line naming a key that left — makes the
 * run fail (exit 1) with every contradiction listed. Picking one side would ship a form that
 * writes what the map does not read, and nobody would see it before an integrator did.
 *
 * The output is a pure function of its inputs (no date, keys in source order), which is what
 * makes `--check` possible.
 */

"use strict";

const fs = require("node:fs");
const path = require("node:path");

const registry = require("./lib/packages.cjs");
const docsPaths = require("./lib/docs-paths.cjs");
const { parseInventory, findUnparsedFamilyTables } = require("./lib/config-inventory-read.cjs");
const { readCapabilitySchemas, readPluginDefaults } = require("./lib/module-config-read.cjs");
const { TARGETS, buildDescriptor, serialise } = require("./lib/studio-descriptor-build.cjs");

const ROOT = registry.ROOT;
const CHECK = process.argv.includes("--check");
const STUDIO = registry.byName("@geoleaf-plugins/studio").absDir;
const OUT = path.join(STUDIO, "src", "generated", "descriptor.json");
const EDITORIAL = path.join(STUDIO, "src", "editorial.json");
const INVENTORY = docsPaths.reference("inventaire_config_parametres.md");
const SCHEMA_DIR = path.join(ROOT, "profiles", "schemas");

/**
 * @param {string} file
 * @returns {any}
 */
function readJson(file) {
    return JSON.parse(fs.readFileSync(file, "utf8"));
}

/**
 * Builds the descriptor from the repository's sources.
 *
 * @param {{ inventory?: string }} [opts] - `inventory` replaces the inventory document (the
 *   coverage gate passes the one it was pointed at).
 * @returns {{ text: string, errors: string[], unparsed: string[], count: number, outside: number,
 *   refused: number }}
 */
function render(opts = {}) {
    const md = fs.readFileSync(opts.inventory ?? INVENTORY, "utf8");
    const unparsed = findUnparsedFamilyTables(md).map(
        (o) => `l.${o.line} — [${o.family}] ${o.heading}`
    );
    const plugins = readPluginDefaults({ tag: "STUDIO-DESCRIPTOR" });
    const { descriptor, errors, refused } = buildDescriptor({
        records: parseInventory(md),
        schemas: Object.fromEntries(
            [...new Set(Object.values(TARGETS))].map((f) => [f, readJson(path.join(SCHEMA_DIR, f))])
        ),
        capabilities: readCapabilitySchemas({ tag: "STUDIO-DESCRIPTOR" }),
        pluginDefaults: plugins.defaults,
        plugins: plugins.ids,
        editorial: readJson(EDITORIAL),
    });
    const count =
        Object.values(descriptor.files).reduce((n, l) => n + l.length, 0) +
        Object.values(descriptor.modules).reduce((n, m) => n + m.params.length, 0);
    return {
        text: serialise(descriptor),
        errors,
        unparsed,
        count,
        outside: descriptor.outside.length,
        refused: refused.length,
    };
}

/**
 * Whether the committed descriptor is the one `render` builds now.
 *
 * @param {string} text
 * @returns {boolean}
 */
function isFresh(text) {
    return fs.existsSync(OUT) && fs.readFileSync(OUT, "utf8") === text;
}

function main() {
    const r = render();
    const rel = path.relative(ROOT, OUT);
    if (r.unparsed.length || r.errors.length) {
        console.error(`✗ [STUDIO-DESCRIPTOR] sources contradictoires ou illisibles :`);
        for (const e of [...r.unparsed, ...r.errors]) console.error(`    - ${e}`);
        console.error("  Corriger la source fautive ; le générateur ne choisit jamais un camp.");
        process.exit(1);
    }
    if (CHECK) {
        if (!isFresh(r.text)) {
            console.error(`ERROR [STUDIO-DESCRIPTOR]: ${rel} — PÉRIMÉ.`);
            console.error(
                "  Une source a bougé depuis la dernière génération (ou le générateur a changé)."
            );
            console.error("  Run: npm run gen:studio-descriptor — puis commiter le résultat.");
            process.exit(1);
        }
        console.log(
            `✅ [STUDIO-DESCRIPTOR] à jour — ${r.count} paramètres, ${r.outside} hors profil, ${r.refused} refusés par leur schéma.`
        );
        return;
    }
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, r.text, "utf8");
    console.log(
        `✓ ${r.count} paramètres → ${rel} (${r.outside} hors profil, ${r.refused} refusés par leur schéma)`
    );
}

if (require.main === module) main();

module.exports = { render, isFresh, OUT };
