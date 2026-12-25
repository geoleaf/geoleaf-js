#!/usr/bin/env node
/**
 * check-third-party-hosts.cjs — TPH: every host the shipped sources name is announced.
 *
 * ## The defect class
 *
 * A library that draws a map talks to services its integrator never chose: a geocoder asked
 * when no provider is declared, a routing engine used when no address is given, elevation
 * tiles of last resort, built-in basemaps. Each is a default written as a string in a source
 * file. What the user types, where they stand and where they go then leave for a third party —
 * and no document said which. A page now does (`docs/reference/DONNEES_ET_TIERS.md`); this
 * gate is what keeps the page and the sources the same list.
 *
 * ## What this catches that nothing else does
 *
 * - `probe-csp-origins.mjs` watches what ONE boot of ONE profile requests: a default that only
 *   a search, a route or a profile without a basemap reaches is never seen.
 * - `check-workshop-refs.cjs` and the deployed-output gates look for hosts of the WORKSHOP in
 *   what ships; they have nothing to say about a public service.
 * - No gate reads `docs/reference/DONNEES_ET_TIERS.md`: without this one, the page is a
 *   sentence nobody re-measures.
 *
 * ## How it reads
 *
 * - **The sources**: every tracked file under the `src/` of a core, plugin or lib package,
 *   and the application folder — tests, mocks and generated files excluded. Tracked, because
 *   an untracked file does not ship and may hold a workstation's secrets.
 * - **A host counts when it is a VALUE**: a string or template literal of the syntax tree for
 *   `.ts` / `.js` / `.mjs`, the whole text for `.json`, the text without comments for `.css`.
 *   A host named in a comment or a TSDoc example is a sentence, not a default.
 * - **The page is the inventory**, read between two pairs of markers: the hosts a map may
 *   call (`TPH:called`), and the hosts that are named and never requested (`TPH:named` — an
 *   XML namespace, the address of a credit link). One writer: no list is copied here.
 * - Reserved names (RFC 2606 and RFC 6761: `example`, `test`, `invalid`, `localhost`) are
 *   nobody's service and are skipped by rule.
 *
 * ## Invariants
 *
 *   TPH-01  a host found in the sources is in one of the page's two tables
 *   TPH-02  a host of the page is still found in the sources (a row that outlived its code)
 *   TPH-03  a row names exactly the packages its host is found in
 *   TPH-04  the instrument sees something: files scanned, hosts found, both tables read
 *
 * A Node server (`geoleaf.kind: "server"`) is out of scope by kind: it does not run in the
 * visitor's browser, and its own README says what it reaches. Tooling packages ship no code.
 *
 * ## Seen red
 *
 *   - a row removed from the page (`photon.komoot.io`)            → TPH-01
 *   - a host added to a source (`https://tiles.acme-maps.io/…`)   → TPH-01
 *   - a row added for a host no source names                      → TPH-02
 *   - a package removed from a row (`valhalla1.openstreetmap.de`) → TPH-03
 *   - the markers of a table removed                              → TPH-04
 *
 * Usage:  node scripts/check-third-party-hosts.cjs
 */

"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const ts = require("typescript");
const registry = require("./lib/packages.cjs");

const PAGE = "docs/reference/DONNEES_ET_TIERS.md";
const SCANNED_KINDS = ["core", "plugin", "lib", "app"];
const SKIPPED_KINDS = ["server", "tooling"];
const HOST_RE = /\b(?:https?|wss?):\/\/([A-Za-z0-9{][A-Za-z0-9{}_.-]*)/g;
const CODE_RE = /\.(?:ts|js|mjs)$/;
const DATA_RE = /\.(?:json|css)$/;
const NOT_SHIPPED_RE = /\/(?:__tests__|__mocks__|generated)\/|\.(?:test|spec|d)\.[a-z]+$/;
/** RFC 2606 / RFC 6761: names reserved for documentation and tests, and the machine itself. */
const RESERVED_RE = /(?:^|\.)(?:example(?:\.(?:com|org|net))?|test|invalid|localhost)$/;

/** @returns {string[]} Repository-relative paths of every tracked file. */
function trackedFiles() {
    const out = execFileSync("git", ["ls-files"], {
        cwd: registry.ROOT,
        encoding: "utf8",
        maxBuffer: 1 << 26,
    });
    return out.split("\n").filter(Boolean);
}

/**
 * The literal texts of a script: what the code holds as a value, never what a comment says.
 * @param {string} rel
 * @param {string} text
 * @returns {string[]}
 */
function literalsOf(rel, text) {
    const kind = rel.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    const source = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, false, kind);
    /** @type {string[]} */
    const out = [];
    /** @param {import("typescript").Node} node */
    const visit = (node) => {
        const templatePart =
            node.kind === ts.SyntaxKind.TemplateHead ||
            node.kind === ts.SyntaxKind.TemplateMiddle ||
            node.kind === ts.SyntaxKind.TemplateTail;
        if (ts.isStringLiteralLike(node) || templatePart) {
            out.push(/** @type {import("typescript").LiteralLikeNode} */ (node).text);
        }
        ts.forEachChild(node, visit);
    };
    visit(source);
    return out;
}

/**
 * The texts of a file in which a host is a value.
 * @param {string} rel
 * @returns {string[]}
 */
function valuesOf(rel) {
    const text = fs.readFileSync(path.join(registry.ROOT, rel), "utf8");
    if (CODE_RE.test(rel)) return literalsOf(rel, text);
    if (rel.endsWith(".css")) return [text.replace(/\/\*[^]*?\*\//g, "")];
    return [text];
}

/**
 * A host as the page writes it: lower case, without a `{s}.` or one-letter mirror prefix.
 * @param {string} raw
 * @returns {string}
 */
function normalise(raw) {
    return raw
        .toLowerCase()
        .replace(/\.+$/, "")
        .replace(/^(?:\{[a-z]\}|[a-z])\.(?=[a-z0-9-]+\.[a-z0-9-]+\.)/, "");
}

/**
 * Every host the shipped sources hold as a value, with the packages it is found in.
 * @returns {{ hosts: Map<string, Set<string>>, files: number }}
 */
function scanSources() {
    registry.assertKindsHandled("TPH", [...SCANNED_KINDS, ...SKIPPED_KINDS]);
    const tracked = trackedFiles();
    /** @type {Map<string, Set<string>>} */
    const hosts = new Map();
    let files = 0;
    for (const pkg of registry.all()) {
        const kind = registry.kind(pkg);
        if (!SCANNED_KINDS.includes(kind)) continue;
        const prefix = (kind === "app" ? pkg.dir : `${pkg.dir}/src`) + "/";
        for (const rel of tracked) {
            if (!rel.startsWith(prefix) || NOT_SHIPPED_RE.test(rel)) continue;
            if (!CODE_RE.test(rel) && !DATA_RE.test(rel)) continue;
            files++;
            for (const value of valuesOf(rel)) {
                for (const match of value.matchAll(HOST_RE)) {
                    const host = normalise(match[1]);
                    if (!host.includes(".") && host !== "localhost") continue;
                    if (RESERVED_RE.test(host)) continue;
                    if (!hosts.has(host)) hosts.set(host, new Set());
                    /** @type {Set<string>} */ (hosts.get(host)).add(pkg.name);
                }
            }
        }
    }
    return { hosts, files };
}

/**
 * The rows of one table of the page: the host of the first cell, the packages of the second.
 * @param {string} page
 * @param {string} name
 * @returns {Map<string, Set<string>> | null} `null` when the markers are missing.
 */
function tableOf(page, name) {
    const start = page.indexOf(`<!-- TPH:${name}:start -->`);
    const end = page.indexOf(`<!-- TPH:${name}:end -->`);
    if (start < 0 || end < start) return null;
    /** @type {Map<string, Set<string>>} */
    const rows = new Map();
    for (const line of page.slice(start, end).split("\n")) {
        const cells = line.split("|").map((cell) => cell.trim());
        if (cells.length < 4) continue;
        const host = /^`([^`]+)`$/.exec(cells[1]);
        if (!host) continue;
        const packages = [...cells[2].matchAll(/`([^`]+)`/g)].map((m) => m[1]);
        rows.set(host[1].toLowerCase(), new Set(packages));
    }
    return rows;
}

/**
 * @param {Set<string>} a
 * @param {Set<string>} b
 */
function sameSet(a, b) {
    return a.size === b.size && [...a].every((item) => b.has(item));
}

/**
 * @param {Map<string, Set<string>>} found
 * @param {Map<string, Set<string>>} announced
 * @returns {string[]} The defects, one sentence each.
 */
function compare(found, announced) {
    /** @type {string[]} */
    const defects = [];
    for (const [host, packages] of found) {
        const row = announced.get(host);
        if (!row) {
            defects.push(
                `[TPH-01] \`${host}\` est écrit dans ${[...packages].join(", ")} et la page ne le nomme pas.`
            );
        } else if (!sameSet(row, packages)) {
            defects.push(
                `[TPH-03] \`${host}\` — la page nomme ${[...row].join(", ") || "aucun paquet"}, ` +
                    `les sources le portent dans ${[...packages].join(", ")}.`
            );
        }
    }
    for (const host of announced.keys()) {
        if (!found.has(host)) {
            defects.push(`[TPH-02] \`${host}\` est dans la page et dans aucune source livrée.`);
        }
    }
    return defects;
}

function main() {
    const pagePath = path.join(registry.ROOT, PAGE);
    if (!fs.existsSync(pagePath)) {
        console.error(`❌ [TPH-04] ${PAGE} est introuvable : la page est l'inventaire.`);
        process.exit(1);
    }
    const page = fs.readFileSync(pagePath, "utf8");
    const called = tableOf(page, "called");
    const named = tableOf(page, "named");
    const { hosts, files } = scanSources();

    /** @type {string[]} */
    const defects = [];
    if (!called || !named || called.size === 0 || named.size === 0) {
        defects.push(
            `[TPH-04] ${PAGE} : table \`TPH:called\` ou \`TPH:named\` absente ou vide — rien à comparer.`
        );
    }
    if (files === 0 || hosts.size === 0) {
        defects.push(
            `[TPH-04] ${files} fichier(s) lu(s), ${hosts.size} hôte(s) trouvé(s) : l'instrument est aveugle.`
        );
    }
    const announced = new Map([...(called ?? []), ...(named ?? [])]);
    if (called && named && called.size + named.size !== announced.size) {
        defects.push(`[TPH-04] un hôte figure dans les deux tables de ${PAGE}.`);
    }
    defects.push(...compare(hosts, announced));

    console.log("── TPH — les hôtes écrits dans les sources livrées sont-ils annoncés ? ──");
    console.log(
        `   ${files} fichier(s) suivis lus (paquets ${SCANNED_KINDS.join(", ")}) · ` +
            `${hosts.size} hôte(s) trouvé(s) · page : ${called?.size ?? 0} appelé(s), ` +
            `${named?.size ?? 0} nommé(s) sans être appelé(s).`
    );
    if (defects.length > 0) {
        for (const defect of defects) console.error(`   ❌ ${defect}`);
        console.error(
            `\n❌ TPH — ${defects.length} écart(s). Un hôte neuf s'annonce dans ${PAGE}, avec ce qui ` +
                `lui est envoyé ; une ligne sans source se retire.`
        );
        process.exit(1);
    }
    console.log(`✓ TPH — ${PAGE} et les sources portent la même liste (4 invariants).`);
}

main();
