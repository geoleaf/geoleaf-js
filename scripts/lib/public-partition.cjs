#!/usr/bin/env node
/**
 * The boundary between the WORKSHOP and what ships to the public.
 *
 * This module answers a single question — "does this tracked path ship to the public
 * repo?" — and it carries the `.gitignore` text that prevents reintroduction on the clone
 * side.
 *
 * ## Why the patterns are DATA and not a derivation
 *
 * Everything else in this repo derives its lists (`packages.cjs`, and the seven places
 * where the package list had diverged). Not here: a publication boundary is a
 * **decision**, and deriving it would make it depend on a side effect. It is exactly the
 * arbitration written in `publish-plugins.cjs` for `PUBLISHED_PLUGINS` — widening an
 * external surface is decided, not observed. The patterns below are therefore written
 * by hand.
 *
 * What IS derived, however, is the **check**: a pattern that no longer matches anything
 * THROWS (see {@link assertPartitionSane}). Without it, a renamed `_docs_projet/` would
 * go green while removing nothing, and the workshop would ship to the public — the
 * blindness class `probe-gate-visibility.cjs` watches everywhere else.
 *
 * ## Why these patterns are NOT anchored, deliberately
 *
 * `CLAUDE.md` is read by its harness in **any** sub-directory: an anchored pattern
 * (`/CLAUDE.md`) would let `packages/core/CLAUDE.md` through — the most likely shape of
 * a reintroduction. Measured when laying the rule on 2026-08-10, and re-measured on
 * 08-11: 0 other `CLAUDE.md`, 0 other `_docs_projet`, 0 other `.claude` in the tree —
 * the generic form swallows nothing today, and it covers the case where there would be
 * one tomorrow. `STATUS.md` (the project status card, added on 2026-11-13) follows the
 * same unanchored form: 0 other `STATUS.md` in the tree that day. The
 * `.github/copilot-instructions.md` pattern is anchored by its slash alone, and that
 * suffices: that file is only read at the root.
 *
 * ## Why this file is not a `.gitignore` of the working repo
 *
 * These patterns are right **in the clone** and harmful **here**: `_docs_projet/` is
 * tracked here, so the rule would be inert on the existing files but active on new ones —
 * every new report would silently stop being versioned. The text therefore lives here as
 * a script's data, and is only written into the clone.
 *
 * ⚠️ Until 2026-08-11 it lived **outside the repo**, in `~/.claude/geoleaf-nuit/`. A port
 * that failed to find it reintroduced 39 workshop files with nothing turning red; and
 * since the clone is ephemeral, the only copy of the text was on one machine. That
 * repatriation is what makes the port reproducible.
 *
 * Usage :
 *   const partition = require("./lib/public-partition.cjs");
 *   partition.isInternal("CLAUDE.md");        // true
 *   partition.split(trackedFiles);            // { publicFiles, internalFiles, byPattern }
 */

"use strict";

/**
 * The internal-apparatus patterns, in the `.gitignore` form they take on the clone side.
 *
 * `dir: true` designates a directory (the pattern matches the path prefix); otherwise the
 * pattern matches a **file name** at any depth, unless it contains a slash, in which case
 * it is anchored at the root.
 */
const INTERNAL_PATTERNS = [
    {
        pattern: "_docs_projet/",
        dir: true,
        why: "l'atelier — journal, état, registres, roadmaps, rapports",
    },
    {
        pattern: "CLAUDE.md",
        dir: false,
        why: "instructions du harnais, lues dans n'importe quel sous-répertoire",
    },
    { pattern: ".claude/", dir: true, why: "commandes et réglages du harnais" },
    {
        pattern: ".github/copilot-instructions.md",
        dir: false,
        why: "appareil interne pur — six lignes qui disent de lire CLAUDE.md",
    },
    {
        pattern: "STATUS.md",
        dir: false,
        why: "fiche de suivi du projet, lue par le tableau de bord du poste",
    },
    {
        // Acceptance runs: their sources, scripts and isolation tooling. `docs/` ships to the
        // public, but these files describe the workstation (hosts, vhosts, local engines),
        // and the folder layout is shared by every repo of the workshop, so it stays here.
        // Same unanchored directory form as the workshop directory above.
        pattern: "docs/recette/",
        dir: true,
        why: "recettes jouées sur le poste — sources, scripts, outillage d'isolation",
    },
    {
        // Raw material for the website: copy, captures, and a list of what the live page gets
        // wrong. The published page is the public form of it, and it lives in another repo.
        pattern: "docs/landing/",
        dir: true,
        why: "matière du site vitrine — textes, captures, corrections de la page en ligne",
    },
    {
        // The disk-cleanup register names workstation paths and backups; read at this location only.
        pattern: "docs/reference/menage-disque.md",
        dir: false,
        why: "registre du ménage disque — chemins et sauvegardes du poste",
    },
];

/**
 * The first-level names admitted to the public — a frozen list, and the second half of the
 * boundary.
 *
 * {@link INTERNAL_PATTERNS} is a list of REFUSALS: whatever it does not name ships. A workshop
 * file added at the root under a name no pattern knows — a notes folder, an export, a second
 * status card — would leave with the next port, and nothing would turn red. This list closes
 * that side: a public file whose first path segment is not here stops the port
 * ({@link assertPartitionSane}) until someone DECIDES — admit the name below, or add a pattern
 * above. It is written by hand for the same reason as the patterns: widening what the public
 * receives is a decision, never an observation.
 *
 * First level only, on purpose: below it, a new file lands in a tree whose publication was
 * already decided (`packages/`, `docs/`, `scripts/`), and freezing every path would turn each
 * commit into a boundary change nobody reads.
 */
const PUBLIC_TOP_LEVEL = [
    ".claude-plugin",
    ".editorconfig",
    ".git-blame-ignore-revs",
    ".gitattributes",
    ".github",
    ".gitignore",
    ".gitleaks.toml",
    ".gitleaksignore",
    ".husky",
    ".jscpd.json",
    ".npmrc",
    ".nvmrc",
    ".prettierignore",
    ".prettierrc.json",
    "CHANGELOG.md",
    "CONTRIBUTING.md",
    "LICENSE",
    "README.md",
    "apps",
    "docker",
    "docker-compose.ci.yml",
    "docker-compose.dev.yml",
    "docs",
    "e2e",
    "eslint-suppressions.json",
    "eslint.config.mjs",
    "integrations",
    "knip.js",
    "nyc.config.cjs",
    "package-lock.json",
    "package.json",
    "packages",
    "perf-baseline.json",
    "playwright.config.js",
    "postcss.config.mjs",
    "profiles",
    "scripts",
    "tsconfig.app-init.json",
    "tsconfig.app-guard.json",
    "tsconfig.build-scripts.json",
    "tsconfig.e2e.json",
    "tsconfig.service-worker.json",
    "tsconfig.tooling.json",
    "turbo.json",
    "vitest.config.ts",
];

/**
 * The first-level names of a public batch that {@link PUBLIC_TOP_LEVEL} does not admit.
 *
 * @param {string[]} publicFiles Repo-relative POSIX paths that would ship.
 * @returns {string[]} The unknown names, sorted, each once.
 */
function unknownTopLevel(publicFiles) {
    const admitted = new Set(PUBLIC_TOP_LEVEL);
    const unknown = new Set();
    for (const file of publicFiles) {
        const top = file.split("/")[0];
        if (!admitted.has(top)) unknown.add(top);
    }
    return [...unknown].sort();
}

/**
 * Plausibility floor of the ported batch.
 *
 * ⚠️ This is not superstition: it is the only guard against a `git ls-files` returning
 * little or nothing (wrong working directory, uninitialized repo, over-wide filter).
 * Without it the port would overwrite the public clone with a handful of files **while
 * exiting 0** — the exact shape of the "green that scanned nothing" `packages.cjs`
 * documents. Measured on 2026-08-11: 2,413 tracked files, of which 39 internal, hence
 * 2,374 ported.
 */
const MIN_PUBLIC_FILES = 2000;

/**
 * Does this tracked path belong to the internal apparatus?
 *
 * @param {string} relPath Repo-relative path, POSIX separators (`git ls-files` form).
 * @returns {{internal: boolean, pattern?: string}} The pattern that bit, for the tally.
 */
function classify(relPath) {
    for (const { pattern, dir } of INTERNAL_PATTERNS) {
        const bare = dir ? pattern.slice(0, -1) : pattern;

        if (dir) {
            // Unanchored: `_docs_projet/` also bites `packages/x/_docs_projet/y.md`.
            if (relPath === bare || relPath.startsWith(`${bare}/`) || relPath.includes(`/${bare}/`))
                return { internal: true, pattern };
            continue;
        }

        if (bare.includes("/")) {
            // Anchored by its slash — that file is only read at this location.
            if (relPath === bare) return { internal: true, pattern };
            continue;
        }

        // File name, at any depth: that is the `CLAUDE.md` case.
        if (relPath === bare || relPath.endsWith(`/${bare}`)) return { internal: true, pattern };
    }
    return { internal: false };
}

/**
 * Boolean shortcut of {@link classify}.
 *
 * @param {string} relPath Repo-relative path, POSIX separators.
 * @returns {boolean}
 */
function isInternal(relPath) {
    return classify(relPath).internal;
}

/**
 * Splits a tracked-file list into "ships to the public" / "stays in the workshop".
 *
 * @param {string[]} trackedFiles `git ls-files` output, repo-relative POSIX paths.
 * @returns {{publicFiles: string[], internalFiles: string[], byPattern: Map<string, string[]>}}
 */
function split(trackedFiles) {
    /** @type {string[]} */
    const publicFiles = [];
    /** @type {string[]} */
    const internalFiles = [];
    /** @type {Map<string, string[]>} */
    const byPattern = new Map(INTERNAL_PATTERNS.map(({ pattern }) => [pattern, []]));

    for (const file of trackedFiles) {
        const { internal, pattern } = classify(file);
        if (internal) {
            internalFiles.push(file);
            byPattern.get(pattern).push(file);
        } else {
            publicFiles.push(file);
        }
    }

    return { publicFiles, internalFiles, byPattern };
}

/**
 * Throws if the partition did not bite the way it must.
 *
 * Three distinct failures, and the last two are the dangerous ones:
 *   1. the public batch is below the floor — we were about to overwrite the clone with
 *      nothing;
 *   2. **a pattern removed nothing** — the directory was renamed, or `git ls-files` does
 *      not see what we think. A partition that removes nothing lets the workshop ship
 *      **while exiting green**, and that is precisely what no downstream gate will see;
 *   3. **a first-level name nobody admitted** — a file the refusals do not know, at the
 *      root: it would ship because nothing said no ({@link PUBLIC_TOP_LEVEL}).
 *
 * @param {{publicFiles: string[], internalFiles: string[], byPattern: Map<string, string[]>}} parts
 * @throws {Error} On either.
 */
function assertPartitionSane(parts) {
    if (parts.publicFiles.length < MIN_PUBLIC_FILES) {
        throw new Error(
            `public-partition: seulement ${parts.publicFiles.length} fichier(s) à porter, ` +
                `plancher ${MIN_PUBLIC_FILES}. Un lot aussi maigre signifie un git ls-files ` +
                `qui n'a pas lu ce qu'on croit — REFUS avant d'écraser le clone public.`
        );
    }

    const barren = [...parts.byPattern.entries()].filter(([, files]) => files.length === 0);
    if (barren.length > 0) {
        throw new Error(
            `public-partition: ${barren.length} motif(s) n'ont retiré AUCUN fichier — ` +
                `${barren.map(([p]) => `"${p}"`).join(", ")}. ` +
                `Soit la cible a été renommée, soit elle n'est plus suivie. Une partition qui ` +
                `ne retire rien laisse partir l'atelier en sortant vert : corriger le motif ` +
                `dans scripts/lib/public-partition.cjs, ne pas contourner.`
        );
    }

    const unknown = unknownTopLevel(parts.publicFiles);
    if (unknown.length > 0) {
        throw new Error(
            `public-partition: ${unknown.length} nom(s) de premier niveau jamais admis au public — ` +
                `${unknown.map((name) => `"${name}"`).join(", ")}. ` +
                `Un fichier neuf à la racine part au public si aucun motif ne le retient : ` +
                `décider, puis l'écrire dans scripts/lib/public-partition.cjs — PUBLIC_TOP_LEVEL ` +
                `s'il doit partir, INTERNAL_PATTERNS s'il reste à l'atelier.`
        );
    }
}

/**
 * The block to append to the clone's `.gitignore`.
 *
 * It is **appended at the tail**, never merged with the rules inherited from the working
 * repo: those describe the proper hygiene of `.claude/` and `_docs_projet/` (runtime
 * state, regenerable outputs), which stays true where those directories keep living. A
 * redundant rule costs one line; a rule deleted because it was believed moot costs the
 * day its object comes back.
 *
 * @returns {string} `.gitignore` fragment, newline-terminated.
 */
function gitignoreFragment() {
    const rules = INTERNAL_PATTERNS.map(
        ({ pattern, why }) => `${pattern}${" ".repeat(Math.max(1, 34 - pattern.length))}# ${why}`
    );
    return [
        "",
        "# ─── Appareil INTERNE — la frontière de ce dépôt ─────────────────────────────",
        "#",
        "# Ce dépôt est dérivé du monorepo de travail, amputé de son appareil interne. La",
        "# liste n'est jamais recopiée d'un document : elle est DÉRIVÉE à chaque portage",
        "# par `scripts/lib/public-partition.cjs`, qui JETTE si un motif ne mord plus.",
        "#",
        "# ⚠️ Ces règles ne retirent rien : elles empêchent la RÉINTRODUCTION. Le retrait",
        "# est acquis par construction, ce dépôt ne portant que les fichiers que le",
        "# portage lui copie. Sans ces lignes, un `git add -A` lancé depuis une copie de",
        "# travail qui porte encore l'appareil les ferait entrer, et rien — aucune gate,",
        "# aucun test — ne le signalerait.",
        "#",
        "# ⚠️ Les motifs sans barre oblique interne sont NON ancrés : `CLAUDE.md` est lu",
        "# par son harnais dans N'IMPORTE QUEL sous-répertoire, donc un motif ancré",
        "# laisserait passer `packages/core/CLAUDE.md` — la forme la plus probable de la",
        "# réintroduction. `.github/copilot-instructions.md` est ancré par sa seule barre",
        "# oblique, et ça suffit : ce fichier n'est lu qu'à la racine ; `docs/recette/` de même.",
        ...rules,
        "",
    ].join("\n");
}

module.exports = {
    INTERNAL_PATTERNS,
    PUBLIC_TOP_LEVEL,
    unknownTopLevel,
    MIN_PUBLIC_FILES,
    classify,
    isInternal,
    split,
    assertPartitionSane,
    gitignoreFragment,
};
