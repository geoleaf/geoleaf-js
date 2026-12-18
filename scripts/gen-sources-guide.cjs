#!/usr/bin/env node
/*!
 * GeoLeaf — Generator of the MCP server's sources guide
 * © 2026 Mattieu Pottier — MIT
 *
 * The MCP server tells a model where to find data through a guide it ships in two forms: a
 * Markdown document served as a resource, and a JSON file its `recommend_sources` tool reads.
 * Both are generated here — written by hand, the guide would date without anyone seeing it, and
 * it would copy what a third party wrote. The selection and the rendering are
 * `lib/sources-guide.cjs`; this file reads, fetches and writes.
 *
 * ## Modes
 *
 *   node scripts/gen-sources-guide.cjs                      # renders the guide from its inputs
 *   node scripts/gen-sources-guide.cjs --check              # exit 1 if the committed guide is stale
 *   node scripts/gen-sources-guide.cjs --fetch --sha <sha>  # snapshots the external list, renders
 *
 * ## Why the network is a separate gesture
 *
 * `--fetch` reads the external list of geospatial MCP servers at ONE commit, given by its full
 * sha, and keeps only fields of a closed shape in `packages/mcp/guide/list-snapshot.json`. It
 * runs when the editor decides to refresh the list, never in a gate: a gate that reads the
 * network turns red when a third party pushes. Rendering reads only files of the repository and
 * no clock, so `--check` compares like with like.
 *
 * ## Why it refuses instead of choosing
 *
 * A theme outside the closed list, a category of the external list with no theme, a preset of the
 * studio without metadata (or metadata for a preset that left), an identifier given twice: the
 * run fails (exit 1) and names each one. A guide that silently dropped them would still be
 * "fresh".
 */

"use strict";

const fs = require("node:fs");
const path = require("node:path");

const Ajv = require("ajv").default;
const YAML = require("yaml");

const registry = require("./lib/packages.cjs");
const guideLib = require("./lib/sources-guide.cjs");

const ARGS = process.argv.slice(2);
const CHECK = ARGS.includes("--check");
const FETCH = ARGS.includes("--fetch");

/** The external list: a repository on GitHub, read raw at a pinned commit. */
const LIST_REPO = "https://github.com/sparkgeo/geo-mcp-servers";
const LIST_RAW = "https://raw.githubusercontent.com/sparkgeo/geo-mcp-servers";

/**
 * A package's directory, by manifest name.
 *
 * @param {string} name
 * @returns {string}
 * @throws {Error} When the registry does not know the package — a missing input must not read as
 *   an empty one.
 */
function packageDir(name) {
    const pkg = registry.byName(name);
    if (pkg === undefined) throw new Error(`package ${name} not found in the workspace registry`);
    return pkg.absDir;
}

const MCP = packageDir("@geoleaf/mcp");
const STUDIO = packageDir("@geoleaf-plugins/studio");
const SOURCES = path.join(MCP, "guide", "sources.json");
const SCHEMA = path.join(MCP, "guide", "sources.schema.json");
const SNAPSHOT = path.join(MCP, "guide", "list-snapshot.json");
const PROVIDERS = path.join(STUDIO, "src", "providers", "providers.json");
const OUT_MD = path.join(MCP, "docs", "SOURCES_GUIDE.md");
const OUT_JSON = path.join(MCP, "src", "generated", "sources-guide.json");

/**
 * @param {string} file
 * @returns {any}
 */
function readJson(file) {
    return JSON.parse(fs.readFileSync(file, "utf8"));
}

/**
 * @param {string} file
 * @returns {string}
 */
function rel(file) {
    return path.relative(registry.ROOT, file);
}

/**
 * Reads a file of the external list at a commit.
 *
 * @param {string} sha
 * @param {string} file
 * @returns {Promise<string>}
 */
async function fetchListFile(sha, file) {
    const res = await fetch(`${LIST_RAW}/${sha}/${file}`, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`${file} at ${sha}: HTTP ${res.status}`);
    return res.text();
}

/**
 * Snapshots the external list at a commit, closed-shape fields only.
 *
 * @param {string} sha - The full commit sha.
 * @returns {Promise<void>}
 */
async function snapshotList(sha) {
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("--sha takes a full 40-character commit sha");
    const [yamlText, healthText, licenceText] = await Promise.all([
        fetchListFile(sha, "servers.yaml"),
        fetchListFile(sha, "health.json"),
        fetchListFile(sha, "LICENSE"),
    ]);
    const licence = /^MIT License/m.test(licenceText) ? "MIT" : null;
    const notice = (licenceText.match(/^Copyright \(c\) [^\n]{1,80}$/m) ?? [null])[0];
    if (licence === null || notice === null) {
        throw new Error("the external list is no longer under the MIT licence: read it before use");
    }
    const { snapshot, setAside } = guideLib.takeSnapshot(
        YAML.parse(yamlText),
        JSON.parse(healthText),
        { repo: LIST_REPO, sha, licence, notice }
    );
    fs.writeFileSync(SNAPSHOT, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
    console.log(`✓ ${rel(SNAPSHOT)} — ${snapshot.servers.length} serveurs au commit ${sha}`);
    for (const s of setAside) console.log(`  écarté : ${s.name} (${s.reason})`);
}

/**
 * Builds the guide from the files of the repository.
 *
 * @returns {{ md: string, json: string, errors: string[], count: number }}
 */
function render() {
    const sources = readJson(SOURCES);
    const ajv = new Ajv({ allErrors: true, strict: true });
    const valid = ajv.validate(readJson(SCHEMA), sources);
    if (!valid) {
        const errors = (ajv.errors ?? []).map((e) => `sources.json${e.instancePath} ${e.message}`);
        return { md: "", json: "", errors, count: 0 };
    }
    const { guide, errors } = guideLib.buildGuide(sources, readJson(PROVIDERS), readJson(SNAPSHOT));
    return {
        md: guideLib.renderMarkdown(guide),
        json: guideLib.renderJson(guide),
        errors,
        count: guide.entries.length,
    };
}

/**
 * @param {string} file
 * @param {string} text
 * @returns {boolean} Whether the file on disk holds exactly this text.
 */
function same(file, text) {
    return fs.existsSync(file) && fs.readFileSync(file, "utf8") === text;
}

async function main() {
    if (FETCH) {
        const at = ARGS.indexOf("--sha");
        await snapshotList(at >= 0 ? String(ARGS[at + 1]) : "");
    }
    const r = render();
    if (r.errors.length > 0) {
        console.error("✗ [SOURCES-GUIDE] entrées contradictoires ou illisibles :");
        for (const e of r.errors) console.error(`    - ${e}`);
        console.error("  Corriger l'entrée fautive ; le générateur ne choisit jamais un camp.");
        process.exit(1);
    }
    if (CHECK) {
        const stale = [OUT_MD, OUT_JSON].filter((f) => !same(f, f === OUT_MD ? r.md : r.json));
        if (stale.length > 0) {
            for (const f of stale) console.error(`ERROR [SOURCES-GUIDE]: ${rel(f)} — PÉRIMÉ.`);
            console.error("  Run: npm run gen:sources-guide — puis commiter le résultat.");
            process.exit(1);
        }
        console.log(`✓ [SOURCES-GUIDE] guide à jour — ${r.count} sources.`);
        return;
    }
    fs.writeFileSync(OUT_MD, r.md, "utf8");
    fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
    fs.writeFileSync(OUT_JSON, r.json, "utf8");
    console.log(`✓ ${rel(OUT_MD)} et ${rel(OUT_JSON)} — ${r.count} sources.`);
}

main().catch((err) => {
    console.error(`✗ [SOURCES-GUIDE] ${err.message}`);
    process.exit(1);
});
