/*!
 * GeoLeaf — Reading the configuration inventory as flat parameter records.
 * © 2026 Mattieu Pottier — MIT
 *
 * ## Why this module exists
 *
 * `gen-config-reference.cjs` parsed `docs/reference/inventaire_config_parametres.md` on its own,
 * and kept the parser private. The studio's settings descriptor (`gen-studio-descriptor.cjs`)
 * reads the same rows: two parsers of one document drift, and each keeps agreeing with itself
 * while they disagree with each other. The parser therefore lives here, and both generators
 * import it.
 *
 * The parser maps columns BY HEADER KEYWORD (Fichier/Clé/Type/Valeurs/Défaut/Consommateur/
 * Statut/Effet/Testé), which keeps it robust to label variations between sections. Escaped
 * literal pipes `\|` are preserved. The row splitter is the one `config-defaults-read.cjs`
 * already shares with the defaults gates.
 *
 * Usage : const { parseInventory } = require("./lib/config-inventory-read.cjs");
 */

"use strict";

const { splitRow, isSeparatorRow } = require("./config-defaults-read.cjs");

/**
 * @typedef {{ sym: string, key: string, label: string }} StatusDef
 * @typedef {{
 *   family: string, familyLabel: string, fileGroup: string, archived: boolean, line: number,
 *   fichier: string, cle: string, type: string, valeurs: string, defaut: string,
 *   consommateur: string, statutRaw: string, status: StatusDef, effet: string, teste: string
 * }} InventoryRecord
 */

/** Status grid, frozen by the inventory's §Grille de statuts. @type {StatusDef[]} */
const STATUS_DEFS = [
    { sym: "✅", key: "used", label: "utilisé" },
    { sym: "🟡", key: "partial", label: "partiel" },
    { sym: "⚪", key: "orphan", label: "orphelin (schéma-only)" },
    { sym: "🟥", key: "dead", label: "consommateur-mort" },
    { sym: "🔁", key: "alias", label: "alias/duplicata" },
    { sym: "🕯", key: "legacy", label: "légacy-déprécié" }, // base codepoint (without VS16)
    { sym: "❌", key: "broken", label: "cassé (no-mapping)" },
    { sym: "🔗", key: "ref", label: "renvoi (autre famille)" },
];

/**
 * First canonical status symbol appearing in the cell (earliest index wins).
 *
 * @param {string} cell
 * @returns {StatusDef}
 */
function detectStatus(cell) {
    let best = null;
    let bestIdx = Infinity;
    for (const d of STATUS_DEFS) {
        const i = cell.indexOf(d.sym);
        if (i >= 0 && i < bestIdx) {
            bestIdx = i;
            best = d;
        }
    }
    return best || { sym: "", key: "unknown", label: "—" };
}

/**
 * Maps a header cell's text to a canonical column id by keyword.
 *
 * @param {string} header
 * @returns {string | null}
 */
function columnIdOf(header) {
    const h = header.toLowerCase();
    if (h.includes("fichier")) return "fichier";
    if (h.includes("clé") || h.includes("cle")) return "cle";
    if (h.includes("type")) return "type";
    if (h.includes("valeur")) return "valeurs";
    if (h.includes("défaut") || h.includes("defaut")) return "defaut";
    if (h.includes("consommateur")) return "consommateur";
    if (h.includes("statut")) return "statut";
    if (h.includes("effet")) return "effet";
    if (h.includes("testé") || h.includes("teste")) return "teste";
    return null;
}

/**
 * A struck-through `###` heading is a migration archive: its rows describe keys that no longer
 * exist, by design (`check-config-coverage.cjs` skips them the same way).
 *
 * @param {string} heading - Heading text, without the `###` marker.
 * @returns {boolean}
 */
function isArchivedGroup(heading) {
    return heading.startsWith("~~");
}

/**
 * Column map of a table header, or `null` when the header carries no key column.
 *
 * @param {string[]} lines
 * @param {number} i - Index of the candidate header row.
 * @returns {Record<string, number> | null}
 */
function headerColumns(lines, i) {
    if (!isSeparatorRow(lines[i + 1] || "")) return null; // not a real table header
    /** @type {Record<string, number>} */
    const map = {};
    splitRow(lines[i]).forEach((h, idx) => {
        const id = columnIdOf(h);
        if (id && !(id in map)) map[id] = idx;
    });
    return "cle" in map ? map : null;
}

/**
 * Parses the inventory Markdown into flat records, one per parameter row. Archived rows are
 * kept and flagged (`archived`): a reader that publishes the inventory shows them, a reader
 * that describes the live configuration drops them.
 *
 * @param {string} md - The inventory document.
 * @returns {InventoryRecord[]}
 */
function parseInventory(md) {
    const lines = md.split(/\r?\n/);
    /** @type {InventoryRecord[]} */
    const records = [];
    let family = null; // { code: "B1", label: "..." }
    let fileGroup = null; // last `### ` heading text
    /** @type {Record<string, number> | null} */
    let cols = null; // column-id → index for the current table

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        const mFam = line.match(/^##\s+(B\d)\s+—\s+(.*)$/);
        if (mFam) {
            family = { code: mFam[1], label: mFam[2].trim() };
            fileGroup = null;
            cols = null;
            continue;
        }
        const mSub = line.match(/^###\s+(.*)$/);
        if (mSub) {
            fileGroup = mSub[1].trim();
            cols = null;
            continue;
        }

        // Table header row: starts the param table only when it carries "Fichier".
        if (/^\s*\|/.test(line) && /\bFichier\b/i.test(line) && !cols) {
            const map = family ? headerColumns(lines, i) : null;
            if (map) {
                cols = map;
                i++; // skip the separator row
            }
            continue;
        }

        if (cols && family && /^\s*\|/.test(line)) {
            if (isSeparatorRow(line)) continue;
            const record = toRecord(splitRow(line), cols, family, fileGroup, i + 1);
            if (record) records.push(record);
            continue;
        }

        // Any non-table line closes the current table.
        if (cols && !/^\s*\|/.test(line)) cols = null;
    }
    return records;
}

/**
 * @param {string[]} c - Cells of a data row.
 * @param {Record<string, number>} cols
 * @param {{ code: string, label: string }} family
 * @param {string | null} fileGroup
 * @param {number} line - 1-based line number of the row.
 * @returns {InventoryRecord | null} `null` for a stray row with no key.
 */
function toRecord(c, cols, family, fileGroup, line) {
    const get = (/** @type {string} */ id) =>
        id in cols && cols[id] < c.length ? c[cols[id]] : "";
    const cle = get("cle");
    if (!cle) return null;
    const statutRaw = get("statut");
    return {
        family: family.code,
        familyLabel: family.label,
        fileGroup: fileGroup || family.label,
        archived: fileGroup !== null && isArchivedGroup(fileGroup),
        line,
        fichier: get("fichier"),
        cle,
        type: get("type"),
        valeurs: get("valeurs"),
        defaut: get("defaut"),
        consommateur: get("consommateur"),
        statutRaw,
        status: detectStatus(statutRaw),
        effet: get("effet"),
        teste: get("teste"),
    };
}

/**
 * Tables inside a `## B<n>` family section that the parser did NOT recognise as parameter
 * tables — their rows are missing from every reader.
 *
 * Why this exists (27/07/2026). The parser skips silently in two places — a row whose key
 * cell is empty and a table whose header carries no recognised `Clé` column. A ROW-COUNT
 * comparison cannot see it: any counter that resolves columns through `columnIdOf()` shares the
 * parser's blindness, so a renamed header makes BOTH sides drop the same table and they agree.
 * The check therefore asserts a STRUCTURE the parser cannot argue with: inside a family
 * section, every table must expose a key column.
 *
 * @param {string} md
 * @returns {{ line: number, family: string, heading: string, headers: string }[]}
 */
function findUnparsedFamilyTables(md) {
    const lines = md.split(/\r?\n/);
    const offenders = [];
    let family = null;
    let heading = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        const mFam = line.match(/^##\s+(B\d)\s+—\s+(.*)$/);
        if (mFam) {
            family = mFam[1];
            heading = mFam[2].trim();
            continue;
        }
        // Any other `## ` heading leaves the family sections.
        if (/^##\s+/.test(line)) family = null;
        const mSub = line.match(/^###\s+(.*)$/);
        if (mSub) heading = mSub[1].trim();

        if (!family) continue;
        // Fully struck-through sub-sections are migration archives, excluded by design.
        if (heading && /^~~.*~~$/.test(heading)) continue;

        // A table header is a pipe row immediately followed by a separator row.
        if (!/^\s*\|/.test(line)) continue;
        if (isSeparatorRow(line)) continue;
        if (!isSeparatorRow(lines[i + 1] || "")) continue;

        const headers = splitRow(line);
        if (!headers.some((h) => columnIdOf(h) === "cle")) {
            offenders.push({
                line: i + 1,
                family,
                heading: heading || "(section sans titre)",
                headers: headers.join(" | "),
            });
        }
    }
    return offenders;
}

module.exports = {
    STATUS_DEFS,
    detectStatus,
    columnIdOf,
    parseInventory,
    findUnparsedFamilyTables,
};
