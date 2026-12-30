"use strict";
/**
 * The language files of a package (`src/lang/lang-<code>.ts`), read from their syntax tree: no
 * build is needed, and a text no regular expression would match is not dropped in silence.
 *
 * @module scripts/lib/lang-files
 */

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { requireByDirName } = require("./packages.cjs");

/** The languages of the interface. */
const LANGS = ["fr", "en", "es", "pt", "it", "de"];

/**
 * The text of a string literal, `undefined` for any other node.
 *
 * @param {import("typescript").Node} node
 * @returns {string | undefined}
 */
function textOf(node) {
    return ts.isStringLiteralLike(node) ? node.text : undefined;
}

/**
 * Every `"key": "text"` of an object literal file, with its line.
 *
 * @param {string} file Absolute path.
 * @returns {Map<string, { text: string, line: number }>}
 */
function readEntries(file) {
    const src = ts.createSourceFile(
        file,
        fs.readFileSync(file, "utf8"),
        ts.ScriptTarget.ES2022,
        true
    );
    /** @type {Map<string, { text: string, line: number }>} */
    const entries = new Map();
    /** @param {import("typescript").Node} node */
    function walk(node) {
        if (ts.isPropertyAssignment(node)) {
            const key = textOf(node.name);
            const text = textOf(node.initializer);
            if (key !== undefined && text !== undefined) {
                const line = src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1;
                entries.set(key, { text, line });
            }
        }
        ts.forEachChild(node, walk);
    }
    walk(src);
    return entries;
}

/**
 * The same entries as a plain table; empty when the file does not exist.
 *
 * @param {string} file Absolute path.
 * @returns {Record<string, string>}
 */
function readTexts(file) {
    if (!fs.existsSync(file)) return {};
    return Object.fromEntries([...readEntries(file)].map(([key, { text }]) => [key, text]));
}

/**
 * What a package's label keys resolve to in one language, as the page merges them: its own table,
 * and the words it shares (`shared-words.ts`), written in the core or in that table.
 *
 * @param {string} langDir The package's `src/lang/`.
 * @param {string} code
 * @returns {Record<string, string>} Empty when the package has no file in that language.
 * @throws {Error} On a shared word written nowhere.
 */
function langTable(langDir, code) {
    const own = readTexts(path.join(langDir, `lang-${code}.ts`));
    if (Object.keys(own).length === 0) return own;
    const coreDir = path.join(requireByDirName("core").absDir, "src", "lang");
    const core = readTexts(path.join(coreDir, `lang-${code}.ts`));
    const table = { ...own };
    for (const [key, word] of Object.entries(readTexts(path.join(langDir, "shared-words.ts")))) {
        const text = own[word] ?? core[word];
        if (text === undefined) throw new Error(`${key} shares "${word}", written nowhere`);
        table[key] = text;
    }
    return table;
}

module.exports = { LANGS, langTable, readEntries, readTexts, textOf };
