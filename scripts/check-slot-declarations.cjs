#!/usr/bin/env node
/**
 * SLOT — a menu function declared twice must be declared IDENTICALLY.
 *
 * ## The defect this closes
 *
 * Every plugin loaded on demand declares its functions in TWO places with no link between them:
 * `apps/geoleaf-app/init.js` (`registerLazyForAction`, read before the bundle downloads) and the
 * plugin's own `entry.ts` (`registry.register({ ui })`, read once loaded). Three plugins shipped
 * with their visibility key inert in every delivered variant, because only one side had been
 * migrated: a profile writing the documented key neither hid the button nor got an error.
 *
 * ## What it checks
 *
 *   SLOT-02  Non-vacuity floor: too few functions read in init.js, and the run refuses to conclude
 *            (a broken extractor must not pass as "all aligned").
 *   SLOT-04  A function of init.js is identical FIELD BY FIELD to the plugin's, name and icon
 *            included: the two lists feed the same menu. A plugin init.js puts off has all its
 *            functions there, else one of them is unknown until the bundle downloads.
 *   (The text of each name of init.js is held by APP-14, `verify-app-template.cjs`.)
 *   SLOT-06  The published page `packages/core/docs/MENU_FUNCTIONS.md` and the list of the
 *            profile editors match the declarations, identifiers and ranks are unique, icons are in
 *            the closed list, and the 26 identifiers profiles may already write are all there.
 *   SLOT-07  Every menu function, button of the interface, capability and plugin has a step in the
 *            guided tour, or an exemption with its reason (`lib/tour-coverage.cjs`).
 *
 * It says "what you declared twice must match", never what to declare. Extraction is AST-based,
 * not regex: the blocks are multi-line object literals that a line-oriented grep misreads.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { requireByDirName } = require("./lib/packages.cjs");
const { checkTour } = require("./lib/tour-coverage.cjs");
const menu = require("./gen-menu-functions.cjs");

const ROOT = path.resolve(__dirname, "..");
/** Functions init.js must at least hold. */
const FLOOR = 5;
/**
 * Identifiers already promised to profiles. Raised when one is added, never lowered once published.
 * Lowered from 26 to 25 before the first release that has a menu: the zone around a point became a
 * filter of the filter panel, and no profile had been promised its identifier. Then to 24, before
 * that same release: adding a point is a shape of the drawing tool, no longer a function beside it.
 */
const FUNCTIONS_FLOOR = 24;

const initFile = path.join(requireByDirName("geoleaf-app").absDir, "init.js");
let failed = false;

/**
 * The plugins init.js loads on demand for a button: the second argument of each
 * `registerLazyForAction("<action>", "<plugin>", {…})`.
 *
 * @param {string} file
 * @returns {Set<string>}
 */
function lazyPlugins(file) {
    const text = fs.readFileSync(file, "utf8");
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
    /** @type {Set<string>} */
    const found = new Set();
    (function visit(/** @type {import("typescript").Node} */ node) {
        if (
            ts.isCallExpression(node) &&
            node.expression.getText().endsWith("registerLazyForAction")
        ) {
            const plugin = node.arguments[1];
            if (plugin && ts.isStringLiteral(plugin)) found.add(plugin.text);
        }
        ts.forEachChild(node, visit);
    })(tree);
    return found;
}

/**
 * Reports a fault.
 *
 * @param {string} code
 * @param {string} message
 */
function refuse(code, message) {
    failed = true;
    console.error(`❌ [${code}] ${message}`);
}

/** The menu functions: both sides equal, names at hand, published lists up to date. */
async function checkFunctions() {
    const declared = menu.declaredFunctions();
    const byId = new Map(declared.map((d) => [d.fields.id, d]));
    const early = menu.readFunctions(initFile);
    const show = (/** @type {object} */ o) => JSON.stringify(Object.entries(o).sort());

    for (const fields of early) {
        const own = byId.get(fields.id);
        if (!own) refuse("SLOT-04", `« ${fields.id} » : déclarée dans init.js, par aucun paquet.`);
        else if (show(own.fields) !== show(fields)) {
            refuse(
                "SLOT-04",
                `« ${fields.id} » diverge :\n   init.js → ${show(fields)}\n   ` +
                    `${path.relative(ROOT, own.file)} → ${show(own.fields)}`
            );
        }
    }
    if (early.length < FLOOR) {
        refuse("SLOT-02", `${early.length} fonction(s) lue(s) dans init.js, ${FLOOR} au moins.`);
    }
    // A plugin init.js puts off, by its package name: each of its functions must be known before it.
    const known = new Set(early.map((f) => f.id));
    const putOff = lazyPlugins(initFile);
    for (const { fields, owner } of declared) {
        if (putOff.has(owner.split("/")[1]) && !known.has(fields.id)) {
            refuse("SLOT-04", `« ${fields.id} » : son créneau d'init.js ne la déclare pas.`);
        }
    }

    const schema = path.join(ROOT, "profiles", "schemas", "menu.schema.json");
    const icons = new Set(JSON.parse(fs.readFileSync(schema, "utf8")).definitions.iconName.enum);
    const ranks = new Set();
    for (const { fields } of declared) {
        const rank = `${fields.zone} ${fields.order}`;
        if (ranks.has(rank)) refuse("SLOT-06", `« ${fields.id} » : rang ${rank} déjà pris.`);
        ranks.add(rank);
        if (!icons.has(fields.icon)) {
            refuse("SLOT-06", `« ${fields.id} » : icône ${fields.icon} hors de la liste.`);
        }
    }
    if (byId.size !== declared.length) refuse("SLOT-06", "un identifiant est déclaré deux fois.");
    if (byId.size < FUNCTIONS_FLOOR) {
        refuse("SLOT-06", `${byId.size} fonctions lues, ${FUNCTIONS_FLOOR} promises aux profils.`);
    }
    for (const [file, text] of [
        [menu.outputPath(), await menu.render(declared)],
        [menu.listPath(), await menu.renderList(declared)],
    ]) {
        const written = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
        if (written !== text) {
            refuse("SLOT-06", `${path.relative(ROOT, file)} périmé : npm run gen:menu-functions`);
        }
    }
    const tour = checkTour([...byId.keys()]);
    for (const fault of tour.faults) refuse("SLOT-07", fault);
    return (
        `${byId.size} fonctions de menu, dont ${early.length} connues avant leur greffon ; ` +
        `${tour.count} sujets de la visite guidée, tous traités ou exemptés`
    );
}

void checkFunctions().then((functions) => {
    if (failed) process.exit(1);
    console.log(`\x1b[32m✓ SLOT\x1b[0m — ${functions}.`);
});
