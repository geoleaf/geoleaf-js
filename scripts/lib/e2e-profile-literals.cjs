"use strict";
/**
 * e2e-profile-literals.cjs — what a TypeScript E2E file writes of a PROFILE.
 *
 * ## The class
 *
 * The suite boots one reference profile, named once in `e2e/helpers/reference-profile.ts`. A
 * spec asks that module for what it needs — "an editable point layer", "a theme that shows this
 * layer" — and reads its expected values from the profile's files. A spec that writes a profile
 * name, a layer or theme id, or a coordinate of a profile's data instead is pinned to that
 * profile: the day the profile changes, it breaks for a reason that is not the product's, and
 * replacing the reference profile means rewriting the suite. Half the suite was written that
 * way against one demo profile, and moving off it cost a migration of its own.
 *
 * No compiler, no linter and no run sees it: the literal is valid, and the spec is green as
 * long as the profile does not move.
 *
 * ## What is refused, and how it is recognised
 *
 * Everything is DERIVED from `profiles/` on disk, never listed here:
 *
 *   - a deliverable profile's NAME (a directory of `profiles/`, `schemas` aside);
 *   - a LAYER id (a directory of `profiles/<id>/layers/`) or a THEME id
 *     (`config/core/themes.json`) of any of them;
 *   - a COORDINATE of a profile: a pair of numeric literals equal, at two decimals, to a point
 *     of a layer's local data, or to a corner of the profile's declared extent.
 *
 * A name or an id is refused in a string or template literal when it stands as an identifier
 * there: the literal IS the id, or it carries no whitespace (a path, a selector, a key), or the
 * id sits between quotes or path separators inside it. A sentence that happens to contain the
 * word — a test title, an assertion message — is prose, and is left alone.
 *
 * ⚠️ BLIND SPOTS, KNOWN. A property name of the profile's data (`"population"`) is not an id
 * and is not seen; an id assembled from pieces is not seen; an expected value copied from the
 * profile (a title, a count) is not seen. Those stay with the reviewer.
 *
 * ⚠️ `routing-route` is the routing plugin's own layer, declared by every profile that routes:
 * it names the plugin, not a profile, and is not refused.
 */

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "..", "..");
const PROFILES_DIR = path.join(ROOT, "profiles");
const E2E_DIR = path.join(ROOT, "e2e");

/** The one file allowed to name the reference profile. */
const REFERENCE_MODULE = "e2e/helpers/reference-profile.ts";

/** Ids that belong to a plugin, not to a profile — see the header. */
const PLUGIN_OWNED_IDS = new Set(["routing-route"]);

/**
 * @param {unknown} node
 * @param {(id: string) => void} onId
 * @returns {void}
 */
function walkThemeIds(node, onId) {
    if (Array.isArray(node)) {
        for (const item of node) walkThemeIds(item, onId);
        return;
    }
    if (!node || typeof node !== "object") return;
    const record = /** @type {Record<string, unknown>} */ (node);
    if (Array.isArray(record.layers) && typeof record.id === "string") onId(record.id);
    for (const value of Object.values(record)) walkThemeIds(value, onId);
}

/**
 * @param {number} lng
 * @param {number} lat
 * @returns {string} the pair at two decimals, the key coordinates are compared on
 */
function coordKey(lng, lat) {
    return `${lng.toFixed(2)},${lat.toFixed(2)}`;
}

/**
 * @param {unknown} geometry a GeoJSON geometry
 * @param {Set<string>} out
 * @returns {void}
 */
function collectPoints(geometry, out) {
    const g = /** @type {{ type?: string, coordinates?: unknown }} */ (geometry);
    if (!g || (g.type !== "Point" && g.type !== "MultiPoint")) return;
    const pairs = g.type === "Point" ? [g.coordinates] : /** @type {unknown[]} */ (g.coordinates);
    for (const pair of pairs ?? []) {
        if (Array.isArray(pair) && typeof pair[0] === "number" && typeof pair[1] === "number") {
            out.add(coordKey(pair[0], pair[1]));
        }
    }
}

/**
 * Reads what the profiles on disk would let a spec copy.
 *
 * @returns {{ names: string[], ids: string[], points: Set<string>, corners: Set<string> }}
 * @throws {Error} if no profile, no id or no point is found: the gate would refuse nothing.
 */
function readProfiles() {
    const names = fs
        .readdirSync(PROFILES_DIR, { withFileTypes: true })
        .filter((e) => e.isDirectory() && e.name !== "schemas" && !e.name.startsWith("_"))
        .map((e) => e.name)
        .sort();
    const ids = new Set();
    const points = new Set();
    const corners = new Set();

    for (const name of names) {
        const dir = path.join(PROFILES_DIR, name);
        const layersDir = path.join(dir, "layers");
        if (fs.existsSync(layersDir)) {
            for (const layer of fs.readdirSync(layersDir, { withFileTypes: true })) {
                if (!layer.isDirectory()) continue;
                ids.add(layer.name);
                const dataDir = path.join(layersDir, layer.name, "data");
                if (!fs.existsSync(dataDir)) continue;
                for (const file of fs.readdirSync(dataDir)) {
                    if (!/\.(geo)?json$/.test(file)) continue;
                    try {
                        const doc = JSON.parse(fs.readFileSync(path.join(dataDir, file), "utf8"));
                        for (const f of doc.features ?? []) collectPoints(f?.geometry, points);
                    } catch {
                        // Not a GeoJSON document (a mapped payload, a table): no point to read.
                    }
                }
            }
        }
        const themes = path.join(dir, "config", "core", "themes.json");
        if (fs.existsSync(themes)) {
            walkThemeIds(JSON.parse(fs.readFileSync(themes, "utf8")), (id) => ids.add(id));
        }
        const profile = JSON.parse(fs.readFileSync(path.join(dir, "profile.json"), "utf8"));
        for (const corner of profile?.map?.bounds ?? []) {
            if (Array.isArray(corner) && corner.length === 2) {
                // Declared `[lat, lng]`; a spec may copy it either way round.
                corners.add(coordKey(corner[1], corner[0]));
                corners.add(coordKey(corner[0], corner[1]));
            }
        }
    }
    for (const id of PLUGIN_OWNED_IDS) ids.delete(id);

    if (names.length === 0 || ids.size === 0 || points.size === 0) {
        throw new Error(
            `[E2E-PROFILE-LITERALS] corpus vide sous profiles/ — ${names.length} profil(s), ` +
                `${ids.size} identifiant(s), ${points.size} point(s). La garde ne refuserait rien.`
        );
    }
    return { names, ids: [...ids].sort(), points, corners };
}

/**
 * @param {string} text a literal's text
 * @param {string} id a profile name, a layer id or a theme id
 * @returns {boolean} whether `id` stands as an identifier in `text`
 */
function namesId(text, id) {
    if (text === id) return true;
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`(^|[^\\p{L}\\p{N}_-])${escaped}($|[^\\p{L}\\p{N}_-])`, "u").test(text)) {
        return false;
    }
    if (!/\s/.test(text)) return true;
    return new RegExp(`(["'=/])${escaped}(["'\\]/]|_config)`).test(text);
}

/**
 * @param {import("typescript").Expression} node
 * @returns {{ value: number, decimals: boolean } | null} a numeric literal, signed or not
 */
function numberOf(node) {
    let sign = 1;
    let inner = node;
    if (ts.isPrefixUnaryExpression(inner) && inner.operator === ts.SyntaxKind.MinusToken) {
        sign = -1;
        inner = inner.operand;
    }
    if (!ts.isNumericLiteral(inner)) return null;
    return { value: sign * Number(inner.text), decimals: inner.text.includes(".") };
}

/**
 * Finds the profile literals of one TypeScript file.
 *
 * @param {string} rel repo-relative path
 * @param {ReturnType<typeof readProfiles>} profiles
 * @returns {string[]} one line per finding, `file:line — what`
 */
function findingsOf(rel, profiles) {
    const text = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
    /** @type {string[]} */
    const out = [];
    const at = (/** @type {import("typescript").Node} */ node) =>
        `${rel}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`;

    /** @param {import("typescript").Node} node @param {string} literal */
    const judgeText = (node, literal) => {
        for (const name of profiles.names) {
            if (namesId(literal, name)) out.push(`${at(node)} — nom de profil « ${name} »`);
        }
        for (const id of profiles.ids) {
            if (namesId(literal, id)) {
                out.push(`${at(node)} — identifiant de couche ou de thème « ${id} »`);
            }
        }
    };

    /** @param {import("typescript").Node} node @param {import("typescript").Expression[]} pair */
    const judgePair = (node, pair) => {
        const [a, b] = pair.map(numberOf);
        if (!a || !b) return;
        const keys = [coordKey(a.value, b.value), coordKey(b.value, a.value)];
        const copied = a.decimals || b.decimals ? profiles.points : new Set();
        if (keys.some((k) => copied.has(k) || profiles.corners.has(k))) {
            out.push(`${at(node)} — coordonnée d'un profil [${a.value}, ${b.value}]`);
        }
    };

    /** @param {import("typescript").Node} node */
    const visit = (node) => {
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
            judgeText(node, node.text);
        } else if (ts.isTemplateExpression(node)) {
            judgeText(node, node.head.text);
            for (const span of node.templateSpans) judgeText(span, span.literal.text);
        } else if (ts.isArrayLiteralExpression(node) && node.elements.length === 2) {
            judgePair(node, [...node.elements]);
        } else if (ts.isObjectLiteralExpression(node)) {
            const byName = new Map(
                node.properties
                    .filter(ts.isPropertyAssignment)
                    .map((p) => [p.name.getText(sf).replace(/['"]/g, ""), p.initializer])
            );
            const lng = byName.get("lng") ?? byName.get("lon") ?? byName.get("longitude");
            const lat = byName.get("lat") ?? byName.get("latitude");
            if (lng && lat) judgePair(node, [lng, lat]);
        }
        ts.forEachChild(node, visit);
    };
    visit(sf);
    return out;
}

/**
 * Scans every TypeScript file of `e2e/` but the reference module and the data fixtures.
 *
 * @returns {{ scanned: number, byFile: Map<string, string[]> }} the files read, and the
 *   findings of those that have any
 */
function scanProfileLiterals() {
    const profiles = readProfiles();
    /** @type {Map<string, string[]>} */
    const byFile = new Map();
    let scanned = 0;
    /** @param {string} dir */
    const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const abs = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (entry.name !== "fixtures" && entry.name !== "node_modules") walk(abs);
                continue;
            }
            const rel = path.relative(ROOT, abs).split(path.sep).join("/");
            if (!/\.ts$/.test(rel) || rel === REFERENCE_MODULE) continue;
            scanned += 1;
            const found = findingsOf(rel, profiles);
            if (found.length > 0) byFile.set(rel, found);
        }
    };
    walk(E2E_DIR);
    return { scanned, byFile };
}

module.exports = { scanProfileLiterals, REFERENCE_MODULE };
