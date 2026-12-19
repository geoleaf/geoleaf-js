#!/usr/bin/env node
/**
 * PUB — is what the registry carries still what this repo says it is?
 *
 * ## The direction nothing covered
 *
 * `check-versions.cjs` never contacts the registry: all its invariants are intra-repo. And
 * the doctrine in `CLAUDE.md` §Packages names only ONE of the two directions — "their gap
 * reopens at the first `version` bumped without a publication". That direction is loud: a
 * publish fails, or `npm view` disagrees, and someone notices.
 *
 * The other direction is silent, and it is the dangerous one: **the version stays put while
 * the publishable content moves.** Every commit touching a published package widens it, and
 * an integrator running `npm install` gets a tarball that no longer matches the repo at the
 * same version number — with every gate green, because none of them looked.
 *
 * ## What it compares, and what it deliberately does not
 *
 * Contents, never tarballs: gzip and mtimes are not reproducible, so a byte comparison of
 * two archives says nothing. `npm pack --dry-run` resolves exactly what a publish would send;
 * the published tarball is fetched and extracted; both sides are hashed file by file, with
 * Rollup's chunk hashes stripped from `dist/` names and bytes (`normalizeChunkHashes`).
 *
 * Three classes come out of that, and conflating them would make the gate unusable:
 *
 *   - **source** — `src/`, `README.md`, `LICENSE`, anything authored. THIS is the subject.
 *   - **dist** — derived. Its bytes depend on the toolchain version at publish time, so two
 *     identical sources legitimately yield different output months apart. Counted and printed
 *     — and judged by PUB-05 in two regimes: all of it for a package that ships no `src/`,
 *     where it is the only observable of the source; its JavaScript, beyond a renaming of
 *     local bindings, for a package whose sources did not move.
 *   - **package.json** — npm REWRITES it at publish (it materialises workspace dependency
 *     ranges, and drops keys it does not know). It differs on every package, always, and it
 *     would drown the signal. Counted, printed, never judged.
 *
 * ⚠️ A package that ships no `src/` (`@geoleaf/core`: `files: ["dist/", …]`) has almost no
 * source surface here. The gate says so per package rather than reporting a quiet zero —
 * and, since PUB-05, judges that package through its `dist/` instead.
 *
 * ## Why a RATCHET and not a red
 *
 * Measured the day this gate was written: **13 published packages, 13 diverged** — 264 source
 * files in total, from a README row to whole translated test suites. A gate that reddened on
 * that state would be red on its first run and disarmed within the week; this repo has
 * measured that outcome more than once.
 *
 * So the baseline freezes the divergence that already exists, and the gate blocks on what is
 * NEW. The debt is visible, named per package, and can only shrink — which is exactly what
 * "make it visible" was asking for. Remedy for any entry: bump the version and publish.
 *
 * ## Codes
 *
 *   PUB-00  SKIP, explicit and named — a package NOT CONFRONTED: no answer from the registry,
 *           a tarball that would not download, or a package not built. Under `release:check`
 *           (`GEOLEAF_RELEASE_CHECK=1`) a REFUSAL instead — and so is a registry that knows none
 *           of the public packages.
 *   PUB-01  NOTE — repo version ≠ registry version. A legitimate state (bumped, awaiting
 *           publication, or never published). Named, never red.
 *   PUB-02  RED — a package diverges at an EQUAL version and is not in the baseline.
 *   PUB-03  RED — a baseline entry that no longer diverges. A negative list holding a
 *           falsehood gets ignored wholesale, so it is an error until removal (the invariant
 *           of CC-05 and MH-02, and their wording on purpose). Asked PER DIMENSION.
 *   PUB-04  RED — a declaration this repo would ship is ABSENT from the published tarball at
 *           an equal version. Judged on PRESENCE, never on bytes, and ratcheted like PUB-02.
 *   PUB-05  RED — delivered content diverges from the published tarball at an equal version,
 *           Rollup's chunk hashes stripped from names and bytes: the whole `dist/` of a
 *           package that ships no `src/`; the JavaScript of any other package whose sources
 *           did not move, compared up to a renaming of local bindings
 *           (`js-alpha-equivalence.cjs`). Not ratcheted: nothing diverged the day it was laid.
 *   PUB-06  RED — the plugin for Claude pins another version of the MCP server than the one this
 *           repo declares AND the registry carries: its users would keep the previous server, and
 *           nothing else would say so. Silent while the version awaits publication, since a
 *           lockfile cannot name a tarball that does not exist yet.
 *
 * Usage:
 *   node scripts/verify-published-parity.cjs
 *   node scripts/verify-published-parity.cjs --update-baseline
 */
"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const registry = require("./lib/packages.cjs");
const {
    registryAnswer,
    publishedFileHashes,
    localFileHashes,
    normalizeChunkHashes,
} = require("./lib/npm-registry.cjs");
const { alphaHash } = require("./lib/js-alpha-equivalence.cjs");

const TAG = "PUB";
const C = { r: "\x1b[31m", g: "\x1b[32m", y: "\x1b[33m", d: "\x1b[2m", x: "\x1b[0m" };
const ROOT = path.resolve(__dirname, "..");
const BASELINE = path.join(ROOT, "scripts", ".baselines", "published-parity.json");
const UPDATE = process.argv.includes("--update-baseline");
/** Set by `release-check.cjs` for every gate it runs: this run stands in front of a publication. */
const RELEASE = process.env.GEOLEAF_RELEASE_CHECK === "1";

/** The plugin for Claude, outside the workspaces: it installs one of our packages from npm. */
const CLAUDE_PLUGIN = path.join(ROOT, "integrations", "claude-plugin", "package.json");
const claudePluginPins = JSON.parse(fs.readFileSync(CLAUDE_PLUGIN, "utf8")).dependencies;

/** `dist/**` and `package.json` are derived or rewritten — see the header. */
function classify(rel) {
    if (rel === "package.json") return "pkgjson";
    return rel.startsWith("dist/") ? "dist" : "source";
}

/**
 * A shipped DECLARATION — judged on PRESENCE, never on bytes.
 *
 * 🛑 This is the hole the "dist is derived, never judged" rule left open, and it cost a
 * published tarball. `@geoleaf/core@3.1.0` shipped **0** `*.css.d.ts` against **21** on
 * disk, because `npm publish` ran a `prepublishOnly` that purged `dist/` and rebuilt
 * without the stub emitter. Every gate stayed green: this one because it does not judge
 * `dist/`, and `npm pack --dry-run` because it triggers `prepack`, not `prepublishOnly` —
 * so the `dist/` it measures is never the one a publish reconstructs.
 *
 * ⚠️ The bytes stay unjudged here, and that part of the rule was right: two identical sources
 * legitimately emit different declarations months apart (PUB-05 judges them only for a package
 * that ships no `src/`, where they are the only observable). What is NOT legitimate is a
 * declaration that exists here and is ABSENT there — the consumer then gets `TS2882` or
 * `TS7016` on a file we believe we shipped. Presence is toolchain-independent; bytes are not.
 *
 * ⚠️ One direction only. "Published but no longer local" is a normal consequence of a
 * refactor between two versions and would make this noisy for nothing.
 */
function isShippedDeclaration(rel) {
    return rel.startsWith("dist/types/") && rel.endsWith(".d.ts");
}

/**
 * A delivered file's text with its chunk hashes stripped — the form PUB-05 compares.
 *
 * @param {string} root The directory `rel` is relative to.
 * @param {string} rel The file's real, package-relative path.
 * @returns {string} The normalized text.
 */
function readComparable(root, rel) {
    return normalizeChunkHashes(fs.readFileSync(path.join(root, rel), "utf8"));
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "geoleaf-pub-"));
const notes = [];
const errors = [];
const measured = {};
/** Public packages this run did NOT confront, each with its reason — PUB-00. */
const notConfronted = [];
let compared = 0;
let publicCount = 0;
/** At least one public package answered with its list of versions. */
let registryKnowsUs = false;

console.log(`${C.d}── ${TAG} — le registre porte-t-il encore ce que le dépôt dit ? ──${C.x}`);

try {
    for (const pkg of registry.all()) {
        if (pkg.private) continue;
        const { name, version } = pkg.manifest;
        publicCount++;

        // 🛑 Only a list of versions or an E404 is an answer (`readRegistryAnswer`). Every other
        // failure of `npm view` used to read as "not published", so a registry that could not
        // be read looked like a corpus of versions awaiting publication — and was skipped.
        const answer = registryAnswer(name, version);
        if (answer.state === "unknown") {
            notConfronted.push(`${name} (registre : ${answer.code})`);
            continue;
        }
        if (answer.state !== "package-absent") registryKnowsUs = true;
        if (answer.state === "version-absent") {
            notes.push(
                `[PUB-01] ${name} — le dépôt déclare ${version}, que le registre ne porte pas. ` +
                    `Version bumpée en attente de publication : légitime, et c'est la direction ` +
                    `que la doctrine nomme déjà.`
            );
            continue;
        }
        if (answer.state === "package-absent") {
            notes.push(
                `[PUB-01] ${name} — le registre ne connaît pas ce paquet (E404). Paquet jamais ` +
                    `publié, ou registre qui n'est pas celui de la publication : seul le premier ` +
                    `est légitime.`
            );
            continue;
        }

        const pinned = claudePluginPins[name];
        if (pinned !== undefined && pinned !== version) {
            errors.push(
                `[PUB-06] ${name}@${version} est publié, mais le plugin Claude installe encore ` +
                    `${pinned}. Remède, dans integrations/claude-plugin : monter la dépendance et ` +
                    `la version du plugin, réécrire son package-lock.json, accorder son README.`
            );
        }

        let published;
        let local;
        try {
            published = publishedFileHashes(name, version, tmpRoot);
            local = published === null ? null : localFileHashes(pkg.absDir);
        } catch (err) {
            // 🛑 A normalization collision is not a network failure: reading it as PUB-00
            // would skip the package in silence. The instrument refuses to conclude, loudly.
            // Same for an `npm pack` output it cannot read — the class that crashed this gate
            // under npm 12, on the publication runner only (see `packEntry`).
            if (err && (err.name === "ChunkNameCollisionError" || err.name === "PackShapeError")) {
                errors.push(`[PUB-05] ${name}@${version} — ${err.message}. Rien n'a été comparé.`);
                continue;
            }
            throw err;
        }
        if (published === null) {
            notConfronted.push(`${name} (téléchargement du tarball publié)`);
            continue;
        }
        if (local === null || local.size === 0) {
            notConfronted.push(`${name} (\`npm pack --dry-run\` n'a rien rendu : pas construit)`);
            continue;
        }

        compared++;
        const seen = new Set([...local.keys(), ...published.keys()]);
        const diverged = { source: [], dist: [], distKeys: [], pkgjson: 0 };
        /** Declarations we would ship and the registry does not carry. */
        const absentes = [];
        for (const rel of seen) {
            // PUB-04 — presence, and it is asked BEFORE the hash test: a file absent from
            // the tarball also "differs", and the `dist` class would have swallowed it
            // into an unjudged counter. That is exactly how 21 missing stubs came out green.
            if (isShippedDeclaration(rel) && local.has(rel) && !published.has(rel)) {
                absentes.push(rel);
            }
            if (local.get(rel) === published.get(rel)) continue;
            const cls = classify(rel);
            if (cls === "source") diverged.source.push(rel);
            else if (cls === "dist") {
                // The real path, not the normalized key: the reader must find the file.
                diverged.dist.push(local.originals.get(rel) ?? published.originals.get(rel) ?? rel);
                diverged.distKeys.push(rel);
            } else diverged.pkgjson++;
        }
        diverged.source.sort();
        diverged.dist.sort();
        absentes.sort();
        const shipsSource = [...local.keys()].some((f) => f.startsWith("src/"));
        // PUB-05, second regime — see its block below. Judged here, while the extracted tarball
        // still exists: `tmpRoot` is removed when the loop ends.
        /** @type {string[]} */
        const distJs = [];
        if (shipsSource && diverged.source.length === 0) {
            for (const key of diverged.distKeys) {
                if (!/\.m?js$/.test(key)) continue;
                const lr = local.originals.get(key);
                const pr = published.originals.get(key);
                if (!lr || !pr) {
                    distJs.push(lr ?? pr ?? key);
                    continue;
                }
                try {
                    const here = alphaHash(readComparable(local.root, lr));
                    if (here !== alphaHash(readComparable(published.root, pr))) distJs.push(lr);
                } catch (err) {
                    errors.push(
                        `[PUB-05] ${name}@${version} — ${lr} ne se compare pas ` +
                            `(${err instanceof Error ? err.message : String(err)}). Refus de ` +
                            `conclure : un fichier illisible n'est ni une divergence ni un accord.`
                    );
                }
            }
        }
        measured[name] = {
            version,
            source: diverged.source.length,
            files: diverged.source,
            absentes,
            shipsSource,
            distFiles: diverged.dist,
            distJs,
        };

        const surface = shipsSource ? "" : " (ne publie pas `src/` — jugé sur son `dist/`, PUB-05)";
        const mark =
            absentes.length > 0 || (!shipsSource && diverged.dist.length > 0) || distJs.length > 0
                ? `${C.r}✘${C.x}`
                : diverged.source.length > 0
                  ? `${C.y}⚠${C.x}`
                  : `${C.g}✓${C.x}`;
        console.log(
            `  ${mark} ${name.padEnd(32)} ${version.padEnd(7)} ` +
                `source:${String(diverged.source.length).padStart(3)} · ` +
                `${C.d}dist:${diverged.dist.length} pkgjson:${diverged.pkgjson} ` +
                `decl-absentes:${absentes.length}${C.x}${surface}`
        );
    }
} finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
}

// ── PUB-00 — a package not confronted is not verified ────────────────────────────────────
//
// 🛑 UNDER `release:check`, A REFUSAL — NOT A SKIP. `release-check.cjs` runs its gates with
// `GEOLEAF_RELEASE_CHECK=1`: this run then stands in front of an act that cannot be taken back,
// and "nothing could be compared" is the one thing it must not conclude on. On 09/09/2026 the
// publication runner skipped its whole corpus here, and exited 0.
//
// Two refusals, and the second is the one no error code shows: a registry answering 404 for
// EVERYTHING — a mirror that does not carry these scopes, a mistyped registry — reads, package by
// package, exactly like a set of first publications. The corpus tells them apart: a registry that
// knows none of the public packages is not the one they were published to. One that knows them
// at other versions is the legitimate empty case — every package bumped at once, the remedy
// PUB-05 prescribes for a toolchain change — and it passes.
//
// ⚠️ Outside `release:check` the skip stays a loud exit 0: an offline workstation proves
// nothing, and a gate red for want of network would be disarmed within the week.
if (RELEASE) {
    let refusal = null;
    if (notConfronted.length > 0) {
        refusal =
            `[PUB-00] ${notConfronted.length} paquet(s) non confronté(s) au registre — ` +
            `${notConfronted.join(", ")}. Devant une publication, un paquet non confronté n'est ` +
            `pas vérifié : relancer, et ne rien publier avant que la gate ait tout lu.`;
    } else if (publicCount > 0 && !registryKnowsUs) {
        refusal =
            `[PUB-00] le registre ne connaît aucun des ${publicCount} paquet(s) public(s) — E404 ` +
            `partout. Registre mal configuré, ou miroir qui ne porte pas ces portées : devant une ` +
            `publication, ce vide n'est jamais légitime.`;
    }
    if (refusal !== null) {
        for (const n of notes) console.log(`${C.d}   ${n}${C.x}`);
        console.error(
            `\n${C.r}✘ ${TAG}${C.x} : refus de conclure (release:check) —\n\n  • ${refusal}\n`
        );
        process.exit(1);
    }
}

if (compared === 0) {
    for (const n of notes) console.log(`${C.d}   ${n}${C.x}`);
    if (notConfronted.length === 0 && registryKnowsUs) {
        // Every public package at a version the registry does not carry yet: nothing to
        // compare, and nothing missed.
        console.log(
            `${C.g}✓ ${TAG}${C.x} — aucun paquet à confronter : chaque paquet public est à une ` +
                `version que le registre ne porte pas encore (PUB-01).`
        );
        process.exit(0);
    }
    const why =
        notConfronted.length > 0
            ? `${notConfronted.length} non confronté(s) : ${notConfronted.join(", ")}`
            : `il ne connaît aucun des ${publicCount} paquet(s) public(s)`;
    console.log(
        `⏭️  [${TAG}/PUB-00] SAUTÉ — aucun paquet n'a pu être confronté au registre (${why}).\n` +
            `    Ce n'est pas un vert : sans réponse du registre, cette gate ne peut rien ` +
            `établir.\n    Sous release:check, ce saut est un refus.`
    );
    process.exit(0);
}
if (notConfronted.length > 0) {
    notes.push(
        `[PUB-00] ${notConfronted.length} paquet(s) non confronté(s) — ${notConfronted.join(", ")} ` +
            `: ni verts ni rouges. Un réseau intermittent suffit ; relancer avant de conclure.`
    );
}

// ── The baseline writer ───────────────────────────────────────────────────────────────────
if (UPDATE) {
    const frozen = {};
    for (const [name, m] of Object.entries(measured)) {
        const decls = m.absentes ? m.absentes.length : 0;
        // Two dimensions, one entry — a package can carry either, or both. Writing the
        // key only when it is non-zero keeps the baseline readable AND makes PUB-03's
        // question well-posed: an absent key means "nothing was frozen here", never
        // "zero was frozen here".
        if (m.source > 0 || decls > 0) {
            frozen[name] = { version: m.version };
            if (m.source > 0) frozen[name].source = m.source;
            if (decls > 0) frozen[name].declarations = decls;
        }
    }
    fs.writeFileSync(
        BASELINE,
        JSON.stringify(
            {
                _comment:
                    "Divergences GELÉES entre le dépôt et le tarball publié, à version ÉGALE. " +
                    "`source` = fichiers authorés dont le contenu diverge (PUB-02). " +
                    "`declarations` = déclarations que le dépôt livrerait et que le tarball " +
                    "publié n'a PAS (PUB-04) — dette d'avant le correctif des stubs CSS du " +
                    "18/08/2026, plus les modules d'un paquet dont le contenu a bougé sans bump. " +
                    "Cette liste ne peut que RÉTRÉCIR : y ajouter une entrée à la main est le " +
                    "geste qui désarme la gate. Le remède d'une entrée est de bumper la version " +
                    "et de publier — pas de la re-geler.",
                _generated: "node scripts/verify-published-parity.cjs --update-baseline",
                packages: frozen,
            },
            null,
            4
        ) + "\n"
    );
    console.log(
        `${C.g}✅${C.x} [${TAG}] baseline écrite — ${Object.keys(frozen).length} paquet(s) ` +
            `divergent(s) gelé(s).`
    );
    process.exit(0);
}

if (!fs.existsSync(BASELINE)) {
    console.error(
        `\n${C.r}✘ ${TAG}${C.x} : baseline absente (${path.relative(ROOT, BASELINE)}). Sans ` +
            `elle, PUB-02 ne peut distinguer une divergence NEUVE d'une dette connue, et ` +
            `n'aurait rien cliqueté. Régénérez avec --update-baseline.\n`
    );
    process.exit(2);
}

const baseline = JSON.parse(fs.readFileSync(BASELINE, "utf8")).packages ?? {};

// ── PUB-04 — a shipped declaration is MISSING from the published tarball ──────────────────
//
// 🛑 RATCHETED like PUB-02, and this paragraph first said the opposite. It claimed the
// state was "EMPTY at laying, so there is nothing to freeze" — written BEFORE running it.
// The first run measured **4 packages, 8 declarations**: `geocoding@1.0.0`,
// `measure@1.0.3`, `print@1.2.2` and `offline-ui@1.4.0`, all published on 12 or 15/08/2026,
// i.e. BEFORE the CSS stub emitter was fixed on the 18th. Their tarballs are pre-fix debt,
// not a live regression, and a hard red would sit on packages nobody is about to bump —
// permanently red, hence disarmed within the week. The exact outcome PUB-02's header
// describes, which I was about to re-commit one code below it.
//
// ⚠️ Two distinct classes come out of the same measurement, and the ratchet holds both:
//   • missing STUBS (6 of the 8) — the class `--ignore-scripts` and the emitter close;
//   • missing MODULES (`offline-ui`'s `corridor-selection.d.ts` and `corridor-tiles.d.ts`)
//     — content that moved without a version bump, i.e. PUB-02's own subject seen from
//     the declaration side. That package already carries 54 source files in the baseline.
//
// Remedy for any entry, and it is the same as PUB-02's: bump the version and publish.
// ⚠️ NEVER re-freeze. If a NEW entry appears, the cause is upstream — `--ignore-scripts`
// having left `publish-one.cjs`, or the CSS stub step having left `publish.yml`. Read those
// two before touching this file.
for (const [name, m] of Object.entries(measured)) {
    const count = m.absentes ? m.absentes.length : 0;
    if (count === 0) continue;
    const known = baseline[name];
    const gele = known && typeof known.declarations === "number" ? known.declarations : 0;
    if (count <= gele) continue;
    errors.push(
        `[PUB-04] ${name}@${m.version} — ${count} déclaration(s) que le dépôt livrerait sont ` +
            `ABSENTES du tarball publié, à version égale` +
            (gele > 0
                ? ` (${gele} gelée(s) en baseline, la dette GROSSIT)`
                : ` et rien n'est gelé`) +
            `.\n        L'intégrateur qui compile en \`skipLibCheck: false\` reçoit un TS2882 ` +
            `ou un TS7016 sur un fichier que nous croyons avoir expédié.\n` +
            `        ${m.absentes.slice(0, 5).join(", ")}` +
            (count > 5 ? ` … +${count - 5}` : "") +
            `\n        ⚠️ La cause est en AMONT : \`--ignore-scripts\` retiré de ` +
            `\`publish-one.cjs\`, ou l'étape « Stubs de type CSS » retirée de \`publish.yml\`.`
    );
}

// ── PUB-05 — delivered content at an equal version, judged in two regimes ────────────────
//
// PUB-02 compares authored files, and a package publishing only `dist/` has almost none: its
// `source: 0` is then trivially true, not measured. A published core whose type map was one
// key short of the repository's, at an equal version, came out of this gate all green — the
// case the first regime exists for.
//
// ⚠️ The raw `dist` counter could not become the criterion: Rollup names chunks by content
// hash, and the hash differs between two machines building the same sources. Measured on
// 2026-09-10 against `@geoleaf/core@3.3.0`: 15 raw divergences, ALL of them hash noise, and
// ZERO once the hashes are stripped from names and bytes — over every declaration and every
// JavaScript file. The rule is born green on a measured state, hence no baseline: the remedy
// for an entry is to bump the version (PUB-01 then notes it), never to freeze it.
//
// 🛑 The second regime: a package that ships its `src/`, whose sources did not move. PUB-02
// judges its authored files — but its bundle also inlines PRIVATE workspace libraries
// (`@geoleaf/host-runtime` everywhere, and a plugin can inline another), so a change in one of
// them reaches the published consumers with no authored change of their own. Bytes cannot judge
// that: a minifier hands local bindings out differently as soon as anything inlined moves.
// Measured on 2026-09-10 on `@geoleaf-plugins/navigation@1.0.0`: forty-eight characters apart,
// every one a minified identifier — the same program. So the JavaScript is compared up to a
// renaming of LOCAL bindings (`js-alpha-equivalence.cjs`), which still sees a changed literal, a
// renamed property, a renamed free global. Born green the same day: 538 JavaScript files over
// the 17 packages, 537 identical bytes, the 538th equal up to renaming. Source maps,
// declarations and styles stay printed as a note: a map embeds the inlined library's text, and
// would redden every consumer at each of its commits.
//
// ⚠️ Accepted risk, and its remedy: a toolchain upgrade that changes the generated CODE — not
// just names — reddens every package at once. Nothing of the kind was observed across the
// Rollup upgrade of 2026-09-07; if it happens, the remedy is the same bump, never a freeze.
for (const [name, m] of Object.entries(measured)) {
    const count = m.distFiles ? m.distFiles.length : 0;
    if (count === 0) continue;
    const list = m.distFiles.slice(0, 5).join(", ") + (count > 5 ? ` … +${count - 5}` : "");
    if (m.shipsSource) {
        const js = m.distJs ?? [];
        if (js.length > 0) {
            errors.push(
                `[PUB-05] ${name}@${m.version} — ${js.length} fichier(s) JavaScript livré(s) ` +
                    `divergent du tarball PUBLIÉ au-delà d'un renommage de liaisons locales, à ` +
                    `version ÉGALE.\n` +
                    `        Aucune source de ce paquet n'a bougé : c'est typiquement une lib ` +
                    `d'espace de travail inlinée dont le changement atteint le code exécuté.\n` +
                    `        ${js.slice(0, 5).join(", ")}` +
                    (js.length > 5 ? ` … +${js.length - 5}` : "") +
                    `\n        Remède : bumper la version (PUB-01 le notera ensuite). Jamais re-geler.`
            );
        }
        if (count > js.length) {
            notes.push(
                `[PUB-05] ${name}@${m.version} — dist:${count} à version égale, dont ` +
                    `${count - js.length} non jugé(s) : maps, déclarations, styles, ou ` +
                    `JavaScript égal à renommage près` +
                    (m.source > 0 ? ` (sources divergentes : PUB-02 est le juge)` : "") +
                    ` — ${list}`
            );
        }
        continue;
    }
    errors.push(
        `[PUB-05] ${name}@${m.version} — ${count} fichier(s) livré(s) divergent du tarball ` +
            `PUBLIÉ, à version ÉGALE, noms de chunks normalisés.\n` +
            `        Ce paquet ne publie pas \`src/\` : son \`dist/\` est la seule trace de sa ` +
            `source, et un intégrateur qui installe ${m.version} reçoit autre chose que ce dépôt.\n` +
            `        ${list}\n` +
            `        Remède : bumper la version (PUB-01 le notera ensuite). Jamais re-geler.`
    );
}

// ── PUB-02 — entering ratchet ─────────────────────────────────────────────────────────────
for (const [name, m] of Object.entries(measured)) {
    if (m.source === 0) continue;
    const known = baseline[name];
    if (!known) {
        errors.push(
            `[PUB-02] ${name}@${m.version} — ${m.source} fichier(s) source divergent du ` +
                `tarball PUBLIÉ, à version ÉGALE, et le paquet n'est pas en baseline.\n` +
                `        Un intégrateur qui installe ${m.version} reçoit autre chose que ce ` +
                `dépôt. Bumper la version avant publication, ou expliquer l'écart.\n` +
                `        ${m.files.slice(0, 5).join(", ")}` +
                (m.files.length > 5 ? ` … +${m.files.length - 5}` : "")
        );
        continue;
    }
    if (m.source > known.source) {
        errors.push(
            `[PUB-02] ${name}@${m.version} — la divergence GROSSIT : ${known.source} → ` +
                `${m.source} fichier(s) source. Ce cliquet ne descend que ; la publication ` +
                `d'une version neuve est ce qui le remet à zéro.`
        );
    }
}

// ── PUB-03 — a stale baseline entry ───────────────────────────────────────────────────────
for (const [name, known] of Object.entries(baseline)) {
    const m = measured[name];
    if (m === undefined) continue; // not compared this run (PUB-00/PUB-01 said why)
    // ⚠️ Asked PER DIMENSION, and it has to be: a package frozen on both, whose sources
    // have realigned while its declarations have not, would have gone unnoticed under a
    // single test — the half-truth surviving inside an entry that still looks justified.
    const stale = [];
    if (typeof known.source === "number" && known.source > 0 && m.source === 0) {
        stale.push(`${known.source} divergence(s) source`);
    }
    const decls = m.absentes ? m.absentes.length : 0;
    if (typeof known.declarations === "number" && known.declarations > 0 && decls === 0) {
        stale.push(`${known.declarations} déclaration(s) absente(s)`);
    }
    if (stale.length > 0) {
        errors.push(
            `[PUB-03] ${name} est en baseline pour ${stale.join(" et ")}, ` +
                `mais ne les a PLUS. Corrigez ou retirez son entrée : une liste négative qui ` +
                `contient un faux se fait ignorer en bloc, donc c'est une erreur jusqu'au ` +
                `retrait. \`--update-baseline\` fait descendre le cliquet.`
        );
    }
}

for (const n of notes) console.log(`${C.d}   ${n}${C.x}`);

if (errors.length > 0) {
    console.error(`\n${C.r}✘ ${TAG}${C.x} : ${errors.length} violation(s) —\n`);
    for (const e of errors) console.error(`  • ${e}\n`);
    process.exit(1);
}

const dette = Object.values(measured).filter(
    (m) => m.source > 0 || (m.absentes && m.absentes.length > 0)
).length;
const declDette = Object.values(measured).reduce(
    (n, m) => n + (m.absentes ? m.absentes.length : 0),
    0
);
const distJudged = Object.values(measured).filter((m) => !m.shipsSource).length;
const jsJudged = Object.values(measured).filter((m) => m.shipsSource && m.source === 0).length;
console.log(
    `${C.g}✓ ${TAG}${C.x} — ${compared} paquet(s) confronté(s) au registre ; ` +
        `${dette} en dette gelée (dont ${declDette} déclaration(s) absente(s) des tarballs ` +
        `publiés) ; PUB-05 : ${distJudged} jugé(s) sur leur dist/ normalisé, ${jsJudged} sur ` +
        `leur JavaScript à renommage près ; aucune divergence neuve.`
);
