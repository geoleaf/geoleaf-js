#!/usr/bin/env node
/*!
 * GeoLeaf — Generator of the catalogue of menu functions
 * © 2026 Mattieu Pottier — MIT
 *
 * A menu file names functions by identifier. The list an integrator reads is written from the
 * declarations themselves (`ui.functions` of each module), so it cannot promise a function the
 * code does not have.
 *
 *   node scripts/gen-menu-functions.cjs
 *
 * It writes two files: the page an integrator reads (`packages/core/docs/MENU_FUNCTIONS.md`) and the
 * list the studio and the MCP server compose a menu from (`menu-functions.json`, in profile-kit).
 *
 * There is no `--check` here: `check-slot-declarations.cjs` reads the same declarations and
 * refuses a page or a list that no longer matches them.
 *
 * The declarations are read from the syntax tree, not by running the modules: most of them need a
 * map, a page or a profile to load. A field that is not a literal is resolved when a constant of
 * the same file holds it; otherwise its source text stands for it.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const prettier = require("prettier");
const ts = require("typescript");
const { all, requireByDirName, ROOT } = require("./lib/packages.cjs");

/** @typedef {import("typescript").Node} Node */
/** @typedef {Record<string, string | number | boolean>} Fields */
/** @typedef {{ fields: Fields, owner: string, dir: string, file: string }} Declared */

/** Where each zone puts its functions, in the order of the page. */
const PLACES = {
    main: "Beside the tabs",
    explore: "Tab “Explore”",
    analyze: "Tab “Analyse”",
    edit: "Tab “Edit”",
    share: "Tab “Share”",
    bottom: "Bottom panel",
    settings: "Settings",
};

/**
 * Parses a source file.
 *
 * @param {string} file
 */
function parse(file) {
    return ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.ES2022, true);
}

/**
 * Calls `visit` on every node of a tree.
 *
 * @param {Node} node
 * @param {(node: Node) => void} visit
 */
function walk(node, visit) {
    visit(node);
    ts.forEachChild(node, (child) => walk(child, visit));
}

/**
 * The value a field holds: its literal, that of a constant of the same file, or its source text.
 *
 * @param {import("typescript").Expression} value
 * @param {Map<string, import("typescript").Expression>} constants
 * @returns {string | number | boolean}
 */
function valueOf(value, constants) {
    if (ts.isStringLiteralLike(value)) return value.text;
    if (ts.isNumericLiteral(value)) return Number(value.text);
    if (value.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (value.kind === ts.SyntaxKind.FalseKeyword) return false;
    const held = ts.isIdentifier(value) ? constants.get(value.text) : undefined;
    return held && !ts.isIdentifier(held) ? valueOf(held, constants) : value.getText();
}

/**
 * The menu functions a file declares, in order.
 *
 * @param {string} file Absolute path.
 * @returns {Fields[]}
 * @throws {Error} When a `functions` list next to a `kind`/`zone` shape holds something else than
 *   object literals: skipping it would publish a list with a hole.
 */
function readFunctions(file) {
    const tree = parse(file);
    /** @type {Map<string, import("typescript").Expression>} */
    const constants = new Map();
    /** @type {Fields[]} */
    const found = [];
    walk(tree, (node) => {
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
            constants.set(node.name.text, node.initializer);
        }
    });
    walk(tree, (node) => {
        if (!ts.isPropertyAssignment(node) || node.name.getText() !== "functions") return;
        if (!ts.isArrayLiteralExpression(node.initializer)) return;
        for (const element of node.initializer.elements) {
            if (!ts.isObjectLiteralExpression(element)) {
                throw new Error(
                    `${path.relative(ROOT, file)}: a menu function must be written out`
                );
            }
            /** @type {Fields} */
            const fields = {};
            for (const p of element.properties) {
                if (ts.isPropertyAssignment(p)) {
                    fields[p.name.getText()] = valueOf(p.initializer, constants);
                }
            }
            // A constant imported from another file is not followed: its name would pass for the id.
            if (!/^[a-z0-9-]+\.[a-z0-9-]+$/.test(String(fields.id))) {
                const at = path.relative(ROOT, file);
                throw new Error(`${at}: write the identifier out, not ${fields.id}`);
            }
            found.push(fields);
        }
    });
    return found;
}

/**
 * The source files of a directory, tests left out.
 *
 * @param {string} dir
 * @returns {string[]}
 */
function sources(dir) {
    return fs
        .readdirSync(dir, { recursive: true, encoding: "utf8" })
        .filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts") && !/__(tests|mocks)__/.test(f))
        .map((f) => path.join(dir, f))
        .sort();
}

/**
 * Every menu function the packages declare.
 *
 * @returns {Declared[]}
 */
function declaredFunctions() {
    return all().flatMap((pkg) => {
        const dir = path.join(pkg.absDir, "src");
        if (!fs.existsSync(dir)) return [];
        return sources(dir)
            .filter((file) => fs.readFileSync(file, "utf8").includes("functions: ["))
            .flatMap((file) =>
                readFunctions(file).map((fields) => ({
                    fields,
                    owner: pkg.name,
                    dir: pkg.absDir,
                    file,
                }))
            );
    });
}

/**
 * The English text of a key, looked up in the dictionaries of a package: `"key": "text"`, or the
 * `en` entry of a table whose builder writes the key first.
 *
 * @param {string} packageDir Absolute path of the package.
 * @param {string} key
 * @returns {string}
 * @throws {Error} When no dictionary holds the key: a button would show the raw key.
 */
function englishText(packageDir, key) {
    const dir = path.join(packageDir, "src", "lang");
    const own = path.join(dir, "lang-en.ts");
    for (const file of [own, ...sources(dir).filter((f) => !/lang-\w+\.ts$/.test(f))]) {
        /** @type {string | undefined} */
        let text;
        walk(parse(file), (node) => {
            if (!ts.isPropertyAssignment(node) || text !== undefined) return;
            const name = ts.isStringLiteral(node.name) ? node.name.text : node.name.getText();
            const value = node.initializer;
            if (name === key && ts.isStringLiteral(value)) text = value.text;
            // `en: labels("Elevation profile", …)`
            if (name === "en" && ts.isCallExpression(value) && isFirstOf(value, key)) {
                const first = value.arguments[0];
                if (first && ts.isStringLiteral(first)) text = first.text;
            }
        });
        // Not a text but the key of a shared word: that word is the name.
        if (text !== undefined)
            return /^common\./.test(text) ? englishText(packageDir, text) : text;
    }
    const core = requireByDirName("core").absDir;
    // A word written once for everybody lives in the core.
    if (packageDir !== core) return englishText(core, key);
    throw new Error(`${path.relative(ROOT, packageDir)}: no English text for "${key}"`);
}

/**
 * Whether the function called writes its first parameter under `key`.
 *
 * @param {import("typescript").CallExpression} call
 * @param {string} key
 */
function isFirstOf(call, key) {
    let isWritten = false;
    walk(call.getSourceFile(), (node) => {
        if (!ts.isFunctionDeclaration(node) || node.name?.text !== call.expression.getText())
            return;
        const first = node.parameters[0]?.name.getText();
        isWritten ||= node.getText().includes(`"${key}": ${first},`);
    });
    return isWritten;
}

/**
 * The line of the page that says when a function shows.
 *
 * @param {Fields} fields
 */
function condition({ profileKey, defaultVisible }) {
    if (!profileKey) return "Asked for by the host or the profile";
    return defaultVisible === false
        ? `\`${profileKey}\` is \`true\``
        : `Unless \`${profileKey}\` is \`false\``;
}

/**
 * The page, as committed.
 *
 * @param {Declared[]} [declared]
 * @returns {Promise<string>}
 */
async function render(declared = declaredFunctions()) {
    const rank = (/** @type {Declared} */ d) => Number(d.fields.order ?? Infinity);
    const zones = Object.entries(PLACES).map(([zone, title]) => {
        const rows = declared
            .filter((d) => d.fields.zone === zone)
            .sort((a, b) => rank(a) - rank(b))
            .map(
                ({ fields, owner, dir }) =>
                    `| \`${fields.id}\` | ${englishText(dir, String(fields.labelKey))} | ${fields.kind} | \`${fields.icon}\` | \`${owner}\` | ${condition(fields)} |`
            );
        return [
            `## ${title}`,
            "",
            "| Identifier | Name | Kind | Icon | Package | Shown |",
            "| --- | --- | --- | --- | --- | --- |",
            ...rows,
            "",
        ].join("\n");
    });
    const text = `---
title: "GeoLeaf — Menu functions"
description: "Every function a GeoLeaf menu file can name: identifier, kind and default place, for the core and its plugins, in the order of the default menu."
---

<!-- Generated by scripts/gen-menu-functions.cjs from the modules' declarations. Do not edit. -->

# GeoLeaf — Menu functions

The identifiers a menu file can write in \`"function"\`. They are stable: a profile may rely on them.
The sections below are the default menu, in its order; a menu file may place each function elsewhere.

A menu arranges functions, it does not switch them on. A function also stays away when its module is
off, when its plugin is not delivered, or when the profile has nothing for it to show.

A module that declares only the older toolbar button gets one function, \`<module id>.button\`, placed
in “Explore”.

**Kinds:** \`panel\` opens a side panel, \`tool\` takes the map pointer, \`bottom\` opens in the bottom
panel, \`action\` is a single gesture, \`field\` is a control drawn in place.

${zones.join("\n")}`;
    const options = await prettier.resolveConfig(outputPath());
    return prettier.format(text, { ...options, parser: "markdown" });
}

/**
 * The list the editors of a profile read, as committed: in the order of the default menu.
 *
 * @param {Declared[]} [declared]
 * @returns {Promise<string>}
 */
async function renderList(declared = declaredFunctions()) {
    const rank = (/** @type {Declared} */ d) => Number(d.fields.order ?? Infinity);
    const functions = Object.keys(PLACES).flatMap((zone) =>
        declared
            .filter((d) => d.fields.zone === zone)
            .sort((a, b) => rank(a) - rank(b))
            .map(({ fields, owner, dir }) => ({
                id: fields.id,
                name: englishText(dir, String(fields.labelKey)),
                labelKey: fields.labelKey,
                zone,
                kind: fields.kind,
                package: owner,
                shown: condition(fields).replaceAll("`", ""),
            }))
    );
    const options = await prettier.resolveConfig(listPath());
    return prettier.format(JSON.stringify(functions), { ...options, parser: "json" });
}

/** Where the list is written. */
function listPath() {
    const kit = requireByDirName("profile-kit").absDir;
    return path.join(kit, "src", "generated", "menu-functions.json");
}

/** Where the page is written. */
function outputPath() {
    return path.join(requireByDirName("core").absDir, "docs", "MENU_FUNCTIONS.md");
}

module.exports = { declaredFunctions, readFunctions, render, outputPath, renderList, listPath };

if (require.main === module) {
    void (async () => {
        for (const [file, text] of [
            [outputPath(), await render()],
            [listPath(), await renderList()],
        ]) {
            fs.writeFileSync(file, text, "utf8");
            console.log(`✓ ${path.relative(ROOT, file)}`);
        }
    })();
}
