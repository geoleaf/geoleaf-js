"use strict";
/**
 * The language files of the deployable application: the page's own words, and the names of the
 * buttons whose plugin is loaded on demand.
 *
 * ## Why the application carries them
 *
 * `init.js` declares the button of a plugin the page has not downloaded. Its `labelKey` is read
 * when the button is drawn, at boot, while the plugin's language file only comes with the plugin.
 * `init.js` therefore copied the names by hand, in six languages — and one copy had already moved
 * away from the plugin's own text.
 *
 * Nothing is copied any more. The keys are read off `init.js`, the texts off the `src/lang/` of
 * the package that owns each key, and the build writes one file per language. The page downloads
 * the one it displays, like any other language file.
 *
 * @module scripts/lib/app-langs
 */

const crypto = require("node:crypto");
const path = require("node:path");
const { plugins, requireByDirName } = require("./packages.cjs");
const { LANGS, langTable } = require("./lang-files.cjs");

/** The line of `init.js` the build replaces by the declaration of the language files. */
const APP_LANGS_MARKER = "// __GEOLEAF_APP_LANGS__";

/** Where the files go, in a variant. */
const APP_LANGS_DIR = "dist/chunks";

/**
 * `init.js` without its comments: a key or an import only a comment names is not one.
 *
 * @param {string} js
 */
function withoutComments(js) {
    return js.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/**
 * The label keys `init.js` gives to the buttons and menu entries it declares.
 *
 * @param {string} js
 * @returns {string[]}
 */
function labelKeys(js) {
    const found = withoutComments(js).matchAll(/\blabelKey:\s*"([^"]+)"/g);
    return [...new Set([...found].map(([, key]) => /** @type {string} */ (key)))];
}

/**
 * The application's table in each language.
 *
 * Every table is complete: a text its package has not translated is given in French, the language
 * the page would fall back to — it downloads one file, and could not.
 *
 * The SOURCE `init.js` is read, not a variant's: the files are then the same everywhere, for a few
 * names more in the variants that leave a plugin out.
 *
 * @param {string} js `init.js`, as it stands in the sources.
 * @returns {Record<string, Record<string, string>>} Language → key → text.
 * @throws {Error} When a key is written by no package: the button would be named by its raw key.
 */
function buildAppLangs(js) {
    const appDir = path.join(requireByDirName("geoleaf-app").absDir, "src", "lang");
    const owners = plugins().map((pkg) => path.join(pkg.absDir, "src", "lang"));
    const french = owners.map((dir) => ({ dir, table: langTable(dir, "fr") }));
    const app = langTable(appDir, "fr");
    if (Object.keys(app).length === 0) throw new Error(`app-langs: no French table in ${appDir}`);

    const keys = labelKeys(js);
    if (keys.length === 0) throw new Error("app-langs: init.js names no labelKey");
    const orphans = keys.filter((key) => !french.some(({ table }) => key in table));
    if (orphans.length > 0) {
        throw new Error(
            `app-langs: init.js names label key(s) no plugin writes in French — ${orphans.join(", ")}`
        );
    }
    return Object.fromEntries(
        LANGS.map((code) => {
            const table = { ...app, ...langTable(appDir, code) };
            for (const { dir, table: fr } of french) {
                const held = keys.filter((key) => key in fr);
                if (held.length === 0) continue;
                const own = langTable(dir, code);
                for (const key of held) table[key] = own[key] ?? /** @type {string} */ (fr[key]);
            }
            return [code, table];
        })
    );
}

/**
 * The files to write, and `init.js` declaring them.
 *
 * Each file carries its content in its name, like every chunk: the folder is served for a year.
 *
 * @param {string} js The variant's `init.js`.
 * @param {Record<string, Record<string, string>>} tables {@link buildAppLangs}.
 * @returns {{ js: string, files: { rel: string, code: string }[] }}
 * @throws {Error} When the marker is not there exactly once: a silent skip would leave every
 *   button of a plugin loaded on demand named by its raw key.
 */
function stampAppLangs(js, tables) {
    const line = new RegExp(`^([ \\t]*)${APP_LANGS_MARKER}[ \\t]*$`, "gm");
    const found = js.match(line)?.length ?? 0;
    if (found !== 1) {
        throw new Error(
            `app-langs: init.js carries the line \`${APP_LANGS_MARKER}\` ${found} time(s), ` +
                `expected exactly 1.`
        );
    }
    const files = Object.entries(tables).map(([lang, table]) => {
        const code = `export default ${JSON.stringify(table)};\n`;
        const tag = crypto.createHash("sha256").update(code).digest("hex").slice(0, 8);
        return { lang, rel: `${APP_LANGS_DIR}/geoleaf-app-lang-${lang}-${tag}.js`, code };
    });
    return {
        js: js.replace(line, (_, indent) =>
            [
                `gl.I18n.registerLang("app", {`,
                ...files.map(({ lang, rel }) => `    ${lang}: () => import("./${rel}"),`),
                `});`,
            ]
                .map((text) => indent + text)
                .join("\n")
        ),
        files: files.map(({ rel, code }) => ({ rel, code })),
    };
}

module.exports = { APP_LANGS_MARKER, buildAppLangs, labelKeys, stampAppLangs, withoutComments };
