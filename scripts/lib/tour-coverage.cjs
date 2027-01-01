/**
 * What the guided tour must speak about, and what it does not on purpose.
 *
 * A module published without its step of the tour leaves no trace anywhere: the tour shows what it
 * knows, and says nothing of the rest. `check-slot-declarations.cjs` (SLOT-07) holds the two sides.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { plugins, requireByDirName } = require("./packages.cjs");

/** Nothing of these is on screen, or another step already covers it. One reason each. */
const EXEMPT = {
    // Functions of the interface
    "studio.panel": "écrit un profil : un outil de l'auteur de la carte, pas de son visiteur",
    "timeline.bar": "la frise est montrée par ses propres repères, sans son bouton",
    "shell.more": "bouton de débordement du téléphone : il ouvre ce que les autres étapes montrent",
    "shell.close": "la croix d'un volet, commune à tous",
    "shell.right": "le volet de droite : l'étape des volets en montre un pour les trois",
    "shell.bottom": "le volet du bas : l'étape des volets en montre un pour les trois",
    "shell.zoom-out": "expliqué avec son jumeau",
    // Modules
    studio: "écrit un profil : un outil de l'auteur de la carte",
    cog: "format de données : rien à l'écran",
    flatgeobuf: "format de données : rien à l'écran",
    "file-import": "format de données lu par l'application hôte : aucun bouton",
    websocket: "canal de données : rien à l'écran, la couche en direct est montrée par la sienne",
    "raster-layer": "type de couche : montré par la liste des couches",
    "vector-tiles": "type de couche : montré par la liste des couches",
    taxonomy: "icônes des couches : montrées par la légende",
    "toast-renderer": "messages passagers : rien à montrer d'avance",
    branding: "nom de l'application : aucun geste",
    offline: "moteur du hors-ligne : ses boutons sont ceux de offline-ui",
    geolocation: "son bouton est expliqué avec la vue (shell.position)",
    route: "dessin d'un itinéraire : montré par routing",
};

/** The directory of the sub-tutorials. */
function partsDir() {
    return path.join(requireByDirName("guided-tour").absDir, "src", "parts");
}

/**
 * The functions and the modules the sub-tutorials name.
 *
 * @returns {Set<string>}
 */
function spokenOf() {
    /** @type {Set<string>} */
    const found = new Set();
    const keys = new Set(["fn", "opens", "id", "module"]);
    for (const entry of fs.readdirSync(partsDir(), { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const file = path.join(partsDir(), entry.name, "steps.ts");
        const text = fs.readFileSync(file, "utf8");
        const tree = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
        const index = fs.readFileSync(path.join(partsDir(), "index.ts"), "utf8");
        if (!index.includes(`"./${entry.name}/steps.js"`)) continue;
        (function visit(/** @type {import("typescript").Node} */ node) {
            if (
                ts.isPropertyAssignment(node) &&
                keys.has(node.name.getText()) &&
                ts.isStringLiteral(node.initializer)
            ) {
                // A step has an `id` too: only the one beside `chapter` names a module.
                const isPart = node.parent.properties.some((p) => p.name?.getText() === "chapter");
                if (node.name.getText() !== "id" || isPart) found.add(node.initializer.text);
            }
            ts.forEachChild(node, visit);
        })(tree);
    }
    return found;
}

/**
 * The buttons the interface itself draws: not menu functions, so no list has them.
 *
 * @returns {string[]}
 */
function shellFunctions() {
    const dir = path.join(requireByDirName("core").absDir, "src", "kernel");
    /** @type {Set<string>} */
    const found = new Set(["shell.left", "shell.right", "shell.bottom"]);
    for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith(".ts") || entry.name.includes(".test."))
            continue;
        const text = fs.readFileSync(path.join(entry.parentPath, entry.name), "utf8");
        for (const [, id] of text.matchAll(/"(shell\.[a-z-]+)"/g)) if (id) found.add(id);
    }
    return [...found];
}

/** The directories of the in-core capabilities. */
function capabilities() {
    const dir = path.join(requireByDirName("core").absDir, "src", "capabilities");
    return fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map(({ name }) => name);
}

/**
 * Compares what the repository offers with what the tour speaks about.
 *
 * @param {readonly string[]} menuFunctions  The ids of the menu functions.
 * @param {Readonly<Record<string, string>>} [exempt]  The exemptions.
 * @returns {{faults: string[], count: number}}
 */
function checkTour(menuFunctions, exempt = EXEMPT) {
    const spoken = spokenOf();
    const shell = shellFunctions();
    const modules = [...capabilities(), ...plugins().map(({ dir }) => path.basename(dir))];
    const all = [...menuFunctions, ...shell, ...modules];
    const faults = all
        .filter((id) => !spoken.has(id) && !(id in exempt))
        .map((id) => `« ${id} » n'a ni étape dans la visite guidée, ni exemption motivée.`);
    for (const id of Object.keys(exempt)) {
        if (!all.includes(id)) faults.push(`exemption « ${id} » : plus rien ne porte ce nom.`);
        else if (spoken.has(id))
            faults.push(`exemption « ${id} » : la visite en parle, à retirer.`);
    }
    // A broken reader must not pass for a complete tour.
    if (shell.length < 10 || modules.length < 40 || spoken.size < 40) {
        faults.push(
            `lecture vide : ${shell.length} boutons, ${modules.length} modules, ${spoken.size} sujets.`
        );
    }
    return { faults, count: all.length };
}

module.exports = { checkTour };
