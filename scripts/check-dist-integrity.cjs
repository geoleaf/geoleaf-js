#!/usr/bin/env node
/**
 * @fileoverview DIST-INTEGRITY — the guard that makes chunk layering VISIBLE
 * instead of preventing it haphazardly.
 *
 * ## The defect, measured and re-measured
 *
 * `turbo run build` restores its cache **without emptying `dist/` first**. When the
 * task exits `FULL TURBO`, the restored artifacts **layer** over those already
 * present: two chunk sets, captured at different input states, cohabit.
 *
 * Re-verified at the 2026-08-06 preflight (turbo **2.9.18**) with a canary: a file
 * hand-placed in `packages/core/dist/chunks/` **survives** a `turbo run build`
 * exiting `cache hit, replaying logs` / `>>> FULL TURBO`. The founding note's option
 * (a) — "declare `outputs` so restoration replaces instead of layering" — is thus
 * **ruled out by measurement**: `outputs: ["dist/**"]` is already declared, and does
 * not suffice.
 *
 * ## Why a GUARD, and not only a purge
 *
 * `scripts/purge-dist.cjs` prevents the defect, and it is wired into
 * `npm run build`. But the deploy-regeneration protocol prescribes
 * `npx turbo run build` **as its first step** — a direct call that bypasses the npm
 * script. A prevention a documented path bypasses is no prevention.
 *
 * The founding note itself said it: it is "the only option that makes the defect
 * VISIBLE instead of preventing it haphazardly". This file is that option.
 *
 * ## The three rules
 *
 *   DIST-01  **Zero duplicate chunks.** Two chunks of the same LOGICAL name
 *            (everything before the final content hash) in one directory ⟹
 *            error. The exact signature of the layering. A chunk is a file of a
 *            `chunks/` directory, or a hashed file at the `dist/` root (see
 *            `isChunk()`).
 *   DIST-02  **Zero orphan chunks.** A chunk no entry of its own `dist/` reaches,
 *            directly or through other chunks, is dead weight — and it **would ship
 *            in the npm tarball** (measured: 3.5 MB on `realtime-layer`).
 *   DIST-03  **The corpus cannot be empty.** A green gate that scanned nothing is
 *            the worst outcome — same class as JTD-03, NNA-03 and EOD-03. Here the
 *            trap is real: before any build there is NO `dist/`, and the gate would
 *            go green looking at nothing.
 *
 * ## Two design decisions
 *
 * **The perimeter comes from the registry** (`scripts/lib/packages.cjs`), never a
 * `packages/*​/dist` glob — which matches neither `packages/plugins/*` nor
 * `packages/libs/*`, hence would put thirteen packages out of fifteen off the
 * counter with nothing turning red. Class watched by `probe-gate-visibility.cjs`.
 *
 * **`deploy/` is scanned too, and separately.** The duplication comes from the
 * SOURCE (`packages/*​/dist/`), but rebuilding `deploy/` on a polluted `dist/`
 * reproduces it — verified on 08-05. Both perimeters are thus measured, and the
 * report separates them so one knows which to purge.
 *
 * @see scripts/purge-dist.cjs — the preventive side
 */

const fs = require("node:fs");
const path = require("node:path");
const packages = require("./lib/packages.cjs");

const ROOT = packages.ROOT;

/**
 * Strips a chunk name's final content hash to derive its LOGICAL name.
 *
 * Rollup emits `geoleaf-chunk-core-utils-DmkBZ6K6.js`: the final segment is an
 * 8-character base64url hash. Two builds of one logical chunk differ only by it —
 * precisely what makes the layering detectable.
 *
 * 🛑 **This function's first version accepted `[A-Za-z0-9_-]{8}`, and it produced a
 * FALSE POSITIVE at the first run**: `maplibre-layer-builders.js` and
 * `maplibre-layer-registry.js` (two very distinct `dist/esm/` modules) were rendered
 * as "two variants of `maplibre-layer`", because `builders` and `registry` are
 * exactly eight letters. A noisy gate learns to be ignored, which is worse than an
 * absent one — the repo wrote it down after the same incident on
 * DOC-CONFIG-EXAMPLES.
 *
 * Hence **two tightenings, not one**: the hash must carry at least one **uppercase**
 * AND at least one **digit or second uppercase** (a lowercase English word can no
 * longer pass), and only chunks are judged — see `isChunk()`.
 *
 * @param {string} file File name, without its directory.
 * @returns {string|null} The logical name, or `null` if the file carries no hash (in
 *   which case it is not a hashed chunk and cannot duplicate through layering).
 */
function logicalName(file) {
    const m = file.match(/^(.*)-([A-Za-z0-9_-]{8})\.js$/);
    if (!m) return null;
    const hash = m[2];
    const uppers = (hash.match(/[A-Z]/g) || []).length;
    const digits = (hash.match(/[0-9]/g) || []).length;
    if (uppers === 0) return null;
    if (uppers + digits < 2) return null;
    return m[1];
}

/**
 * Collects a `dist/` root's chunk directories.
 *
 * @param {string} distDir Absolute path of a `dist` directory.
 * @returns {string[]} Absolute paths of the directories containing `.js` files.
 */
function chunkDirs(distDir) {
    const out = [];
    if (!fs.existsSync(distDir)) return out;
    (function walk(d) {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const q = path.join(d, e.name);
            if (e.isDirectory()) walk(q);
        }
        if (fs.readdirSync(d).some((f) => f.endsWith(".js"))) out.push(d);
    })(distDir);
    return out;
}

/**
 * Tells whether a `.js` file is a CHUNK the rules judge, as opposed to an entry or a
 * named module.
 *
 * Two places hold chunks. Every file of a `chunks/` directory (the core's layout).
 * And, at the `dist/` ROOT itself, every file whose name carries a rollup content
 * hash: a package whose rollup sets `chunkFileNames` without a sub-directory emits
 * its chunks next to its entries (`mcp.index-<hash>.js`, `geoleaf-studio.entry-<hash>.js`,
 * and every plugin chunk copied into `deploy/<variant>/dist/`). Judging only
 * `chunks/` left those out: a stale `mcp.index-<hash>.js` sat beside the live one and
 * both gates came out green.
 *
 * Nested directories other than `chunks/` stay out (`dist/esm/` carries NAMED
 * modules, preserved one by one: two neighbouring names there are two modules, never
 * two variants — and judging them produced the `maplibre-layer-builders` /
 * `maplibre-layer-registry` false positive at the first run). At the root, an
 * unhashed file is an entry (`index.js`, `cli.js`, `geoleaf-<name>.plugin.js`): never
 * a chunk.
 *
 * @param {string} distDir Absolute path of the `dist/`.
 * @param {string} dir Absolute path of the directory holding the file.
 * @param {string} file File name, without its directory.
 * @returns {boolean} `true` when the file is a chunk.
 */
function isChunk(distDir, dir, file) {
    if (path.basename(dir) === "chunks") return true;
    return dir === distDir && logicalName(file) !== null;
}

/**
 * Analyses a `dist/` root: logical duplicates and orphan chunks.
 *
 * DIST-02 is a REACHABILITY rule, not a "referenced by some other file" rule. Its
 * roots are every `.js` that is not a chunk (entries and named modules); a chunk is
 * live when a live file names it, transitively. The weaker rule let an ISLAND pass:
 * two stale chunks of one earlier build name each other (an entry and its lazy
 * module do), so each is "referenced", and both would ship. Measured on
 * `geoleaf-studio`: `entry-<old>` and `studio-app-<old>` named only each other.
 *
 * References are read as the file's NAME appearing in the text, as before: rollup
 * writes chunk imports as `./<name>` string literals, static and dynamic alike.
 *
 * @param {string} label Readable name of the perimeter (package or deploy variant).
 * @param {string} distDir Absolute path of the `dist/`.
 * @param {string} [bootstrap] A deployed variant's `init.js`: it stands beside `dist/`, and it is
 *   what names the application's own language files.
 * @returns {{label: string, scanned: number, duplicates: object[], orphans: string[]}}
 */
function analyse(label, distDir, bootstrap) {
    const duplicates = [];
    let scanned = 0;

    // Every .js of the perimeter, with its text: that is where references are read.
    const corpus = [];
    for (const dir of chunkDirs(distDir)) {
        const files = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));
        scanned += files.length;
        for (const f of files) {
            corpus.push({
                abs: path.join(dir, f),
                name: f,
                chunk: isChunk(distDir, dir, f),
                text: fs.readFileSync(path.join(dir, f), "utf-8"),
            });
        }

        // DIST-01 — two hashes for one logical name, among the directory's chunks.
        const byLogical = new Map();
        for (const f of files) {
            if (!isChunk(distDir, dir, f)) continue;
            const ln = logicalName(f);
            if (!ln) continue;
            if (!byLogical.has(ln)) byLogical.set(ln, []);
            byLogical.get(ln).push(f);
        }
        for (const [ln, variants] of byLogical) {
            if (variants.length > 1) {
                duplicates.push({
                    dir: path.relative(ROOT, dir),
                    logical: ln,
                    variants: variants.sort(),
                });
            }
        }
    }

    // DIST-02 — a chunk no entry reaches, directly or through other chunks.
    if (bootstrap && fs.existsSync(bootstrap)) {
        const text = fs.readFileSync(bootstrap, "utf-8");
        corpus.push({ abs: bootstrap, name: path.basename(bootstrap), chunk: false, text });
    }
    const live = new Set(corpus.filter((c) => !c.chunk).map((c) => c.abs));
    const queue = corpus.filter((c) => !c.chunk);
    while (queue.length > 0) {
        const from = queue.pop();
        for (const c of corpus) {
            if (live.has(c.abs) || !from.text.includes(c.name)) continue;
            live.add(c.abs);
            queue.push(c);
        }
    }
    const orphans = corpus
        .filter((c) => c.chunk && !live.has(c.abs))
        .map((c) => path.relative(ROOT, c.abs))
        .sort();

    return { label, scanned, duplicates, orphans };
}

const results = [];

for (const p of packages.all()) {
    const dist = path.join(p.absDir, "dist");
    if (!fs.existsSync(dist)) continue;
    results.push(analyse(p.name, dist));
}

const deployRoot = path.join(ROOT, "deploy");
if (fs.existsSync(deployRoot)) {
    for (const variant of fs.readdirSync(deployRoot)) {
        const dist = path.join(deployRoot, variant, "dist");
        if (!fs.existsSync(dist)) continue;
        results.push(analyse("deploy/" + variant, dist, path.join(dist, "..", "init.js")));
    }
}

const totalScanned = results.reduce((n, r) => n + r.scanned, 0);
const dupes = results.filter((r) => r.duplicates.length);
const orphs = results.filter((r) => r.orphans.length);

const BAR = "─".repeat(72);
console.log(BAR);

let failed = false;

// DIST-03 — anti-empty-gate, evaluated FIRST: without it, a never-built repo comes
// out green having looked at nothing, the most misleading result possible.
if (totalScanned === 0) {
    console.error("❌ [DIST-03] corpus VIDE — aucun fichier .js scanné dans aucun dist/.");
    console.error("   Une gate verte qui n'a rien scanné ne garde rien. Lancer un build d'abord :");
    console.error("     npx turbo run build");
    failed = true;
}

for (const r of dupes) {
    failed = true;
    console.error(`❌ [DIST-01] ${r.label} — chunk(s) en DOUBLE (superposition de cache turbo) :`);
    for (const d of r.duplicates) {
        console.error(`     ${d.dir}/${d.logical} → ${d.variants.length} variantes :`);
        for (const v of d.variants) console.error(`        ${v}`);
    }
}

for (const r of orphs) {
    failed = true;
    console.error(`❌ [DIST-02] ${r.label} — chunk(s) ORPHELIN(S), atteints par aucune entrée :`);
    for (const o of r.orphans) console.error(`     ${o}`);
}

if (failed) {
    console.error("");
    console.error("   Cause probable : turbo restaure son cache SANS vider dist/.");
    console.error("   Geste : node scripts/purge-dist.cjs && npx turbo run build");
    console.error(BAR);
    process.exit(1);
}

console.log(
    `✅ [DIST-INTEGRITY] ${totalScanned} fichier(s) .js scanné(s) sur ${results.length} périmètre(s) — ` +
        "0 chunk en double, 0 orphelin."
);
console.log(BAR);
