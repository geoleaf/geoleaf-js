#!/usr/bin/env node
/*!
 * GeoLeaf — i18n dictionary shape net (C-5)
 * © 2026 Mattieu Pottier — MIT
 *
 * The core's i18n table is FLAT: `getLabel` (utils/i18n/i18n.ts) indexes the
 * merged table directly (`_pluginActive[key]`) and NEVER splits on ".".
 * `registerDict` documents it ("Keys are namespaced (e.g.
 * \"print.toolbar.button\")"), and `_rebuildPluginFlat` settles for an
 * `Object.assign`.
 *
 * A NESTED dictionary (`{ geocoding: { toolbar: { button: "…" } } }`) thus
 * registers the key "geocoding" — whose value is an object — and lets
 * `getLabel("geocoding.toolbar.button")` fall through to the raw key. Nothing
 * fails: the translation is simply unreachable, and the plugin's hard-coded
 * French label in `t(key, fallback)` masks the outage in ALL locales.
 *
 * That is bug C-5: `plugin-geocoding` shipped a correct, complete `en`
 * dictionary, never read, inherited from `_plugin-template` at scaffolding.
 * Actually-suffered symptom: `geocoding.toolbar.button` has NO fallback
 * (the toolbar of the time called `getLabel` bare) ⇒ the mobile button carried
 * `aria-label="geocoding.toolbar.button"`.
 *
 * The existing i18n net (`packages/core/__tests__/i18n/i18n.test.ts`) only
 * sweeps the core's `src/lang/`: no plugin dictionary was verified. That is the
 * hole geocoding went through, and any scaffolded plugin would have gone through
 * again.
 *
 * This gate sweeps `packages/<pkg>/src/lang/` (every `lang-<code>.ts`, sub-folders included) of ALL workspaces and refuses any value
 * that is not a string literal. On the same files, it also refuses:
 *
 * - TYPE — a language that does not take its type from the French file next to it. That type is what makes a
 *   missing or extra key a compile error; written `Record<string, string>`, it accepts anything.
 * - DUP — a text written under two keys: the SAME IN THE SIX LANGUAGES. One language is not
 *   enough: two meanings often share a word in one of them. The word goes to one key, and the
 *   others name it in their package's `lang/shared-words.ts`.
 * - SHARED — an entry of a `shared-words.ts` whose text does not exist, or whose key has a text too.
 * - IMPORT — a language file imported statically by product code: it would join the bundle, and
 *   every page would download it whatever its language.
 *
 * Usage :
 *   node scripts/check-i18n-dict-shape.cjs           # gate
 *   node scripts/check-i18n-dict-shape.cjs --json     # + dump JSON
 * Exit codes : 0 vert · 1 dictionnaire non plat · 2 erreur d'outillage.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { LANGS, readEntries } = require("./lib/lang-files.cjs");

const ROOT = path.resolve(__dirname, "..");
const PKG_DIR = path.join(ROOT, "packages");
const LANG_FILE = /^lang-([a-z]{2})\.ts$/;

/**
 * The same text for two different meanings: keeping them apart is right. Each set names its keys,
 * so that a new duplicate of the same word is still refused.
 */
const HOMONYMS = [
    // « Profil »: the map's profile, and the elevation profile along a line.
    ["common.profile", "elevation-profile.panel.title"],
];

/**
 * Dictionaries that cannot borrow a word from the core, hence outside DUP: the form library speaks
 * without a GeoLeaf host, and the boot sentences are embedded for a page that downloads nothing.
 */
const STANDALONE = [/^packages\/libs\/field-renderer\//, /\/src\/lang\/boot\//];

/** The files that embed their languages on purpose — same two reasons. */
const MAY_EMBED = [/\/src\/lang\/embedded\.ts$/, /\/src\/lang\/boot\/index\.ts$/];

const JSON_OUT = process.argv.includes("--json");

/** Relative path normalised to `/` — `path.relative` returns `\` on Windows. */
function normPath(p) {
    return path.relative(ROOT, p).split(path.sep).join("/");
}

/**
 * All the monorepo's `<package>/src/lang/lang-*.ts`.
 *
 * Packages come from the workspace registry, no longer a single-level
 * `readdirSync` on `packages/`. With the old form, the packages' move under
 * `packages/plugins/` would have returned no dictionary — and a shape check on
 * zero files passes green.
 */
function collectDictFiles() {
    const out = [];
    let pkgs;
    try {
        pkgs = require("./lib/packages.cjs").all();
    } catch (err) {
        console.error(`[i18n-shape] registre de packages illisible : ${err.message}`);
        process.exit(2);
    }
    for (const pkg of pkgs) {
        const langDir = path.join(pkg.absDir, "src", "lang");
        // Not every package has a dictionary — normal absence, not an anomaly.
        if (!fs.existsSync(langDir)) continue;
        for (const f of fs.readdirSync(langDir, { recursive: true, encoding: "utf8" })) {
            if (LANG_FILE.test(path.basename(f))) out.push(path.join(langDir, f));
        }
    }
    return out.sort();
}

/**
 * Collects the properties whose value is not a string literal.
 * A nested dictionary is exactly that case: the value is an object.
 */
function findNonFlatEntries(file) {
    const src = ts.createSourceFile(
        file,
        fs.readFileSync(file, "utf8"),
        ts.ScriptTarget.ES2022,
        true
    );
    const violations = [];

    function walk(node) {
        if (ts.isObjectLiteralExpression(node)) {
            for (const prop of node.properties) {
                if (!ts.isPropertyAssignment(prop)) continue;
                const init = prop.initializer;
                const isFlat = ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init);
                if (isFlat) continue;
                const key = prop.name.getText(src);
                const line = src.getLineAndCharacterOfPosition(prop.getStart(src)).line + 1;
                violations.push({
                    file: normPath(file),
                    line,
                    key,
                    kind: ts.isObjectLiteralExpression(init)
                        ? "nested-object"
                        : ts.SyntaxKind[init.kind],
                });
            }
        }
        ts.forEachChild(node, walk);
    }
    walk(src);
    return violations;
}

/** TYPE: a language other than French declares its table with a type of `./lang-fr.js`. */
function findUntyped(files) {
    const out = [];
    for (const file of files) {
        if (LANG_FILE.exec(path.basename(file))[1] === "fr") continue;
        const code = fs.readFileSync(file, "utf8");
        const type = /import type \{ (\w+) \} from "\.\/lang-fr\.js";/.exec(code)?.[1];
        if (!type || !new RegExp(`^const \\w+: ${type} = \\{`, "m").test(code)) {
            out.push(`TYPE — ${normPath(file)} : la table ne prend pas son type de ./lang-fr.js`);
        }
    }
    return out;
}

/** The dictionaries, folder by folder: `{ dir, langs: { fr: Map, … } }`. */
function groupByFolder(files) {
    const folders = new Map();
    for (const file of files) {
        const dir = path.dirname(file);
        if (!folders.has(dir)) folders.set(dir, {});
        folders.get(dir)[LANG_FILE.exec(path.basename(file))[1]] = readEntries(file);
    }
    return [...folders].map(([dir, langs]) => ({ dir, langs }));
}

/** DUP: texts equal in the six languages, under several keys — in one of them only, it is chance. */
function findDuplicates(folders) {
    const byText = new Map();
    for (const { dir, langs } of folders) {
        for (const [key, { line }] of langs.fr) {
            const text = JSON.stringify(LANGS.map((l) => langs[l].get(key)?.text));
            if (!byText.has(text)) byText.set(text, []);
            byText.get(text).push({ key, where: `${normPath(dir)}/lang-fr.ts:${line}` });
        }
    }
    const out = [];
    for (const [text, uses] of byText) {
        if (uses.length < 2) continue;
        const keys = uses.map((u) => u.key);
        if (HOMONYMS.some((set) => keys.every((k) => set.includes(k)))) continue;
        out.push(
            `DUP — « ${JSON.parse(text)[0]} » écrit ${uses.length} fois : ` +
                uses.map((u) => `${u.key} (${u.where})`).join(", ")
        );
    }
    return out;
}

/** SHARED: each entry names a text that exists, under a key that has none of its own. */
function findBrokenShares(folders) {
    const coreDir = path.join(
        require("./lib/packages.cjs").requireByDirName("core").absDir,
        "src",
        "lang"
    );
    const core = folders.find((f) => f.dir === coreDir);
    if (!core) throw new Error("dictionnaire du core introuvable");
    const out = [];
    for (const { dir, langs } of folders) {
        const file = path.join(dir, "shared-words.ts");
        if (!fs.existsSync(file)) continue;
        for (const [key, { text: target, line }] of readEntries(file)) {
            const at = `${normPath(file)}:${line}`;
            if (langs.fr.has(key)) out.push(`SHARED — ${at} : ${key} a déjà son propre texte`);
            if (!langs.fr.has(target) && !core.langs.fr.has(target)) {
                out.push(`SHARED — ${at} : ${key} renvoie à ${target}, qui n'existe pas`);
            }
        }
    }
    return out;
}

/** The lines of a file that import or re-export a language file, types aside. */
function staticLangImports(file) {
    const src = ts.createSourceFile(
        file,
        fs.readFileSync(file, "utf8"),
        ts.ScriptTarget.ES2022,
        true
    );
    const lines = [];
    for (const node of src.statements) {
        const isStatic =
            (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) ||
            (ts.isExportDeclaration(node) && !node.isTypeOnly);
        if (!isStatic || !node.moduleSpecifier) continue;
        if (!/\/lang-[a-z]{2}\.js["']$/.test(node.moduleSpecifier.getText(src))) continue;
        lines.push(src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1);
    }
    return lines;
}

/** IMPORT: product code that imports a language file other than by `import()`. */
function findStaticImports() {
    const out = [];
    for (const pkg of require("./lib/packages.cjs").all()) {
        const srcDir = path.join(pkg.absDir, "src");
        if (!fs.existsSync(srcDir)) continue;
        for (const f of fs.readdirSync(srcDir, { recursive: true, encoding: "utf8" })) {
            const file = path.join(srcDir, f);
            const rel = normPath(file);
            if (!/\.ts$/.test(f) || /__tests__|\.d\.ts$/.test(rel)) continue;
            if (MAY_EMBED.some((re) => re.test(rel))) continue;
            for (const line of staticLangImports(file)) {
                out.push(`IMPORT — ${rel}:${line} : fichier de langue importé statiquement`);
            }
        }
    }
    return out;
}

/** The four rules on the texts themselves; prints what DUP leaves out. */
function reportTexts(files) {
    const folders = groupByFolder(files);
    const complete = folders.filter(({ langs }) => LANGS.every((l) => langs[l]));
    const judged = complete.filter(
        ({ dir }) => !STANDALONE.some((re) => re.test(`${normPath(dir)}/`))
    );
    const partial = folders.filter((f) => !complete.includes(f)).map((f) => normPath(f.dir));
    console.log(
        `[i18n-shape] doublons cherchés dans ${judged.length} dictionnaires à six langues ; ` +
            `${complete.length - judged.length} autonome(s) écarté(s) ; ` +
            `incomplets, non jugés : ${partial.join(", ") || "aucun"}.`
    );
    if (judged.length < 2) {
        console.error(
            "[i18n-shape] moins de deux dictionnaires à comparer — la règle est aveugle."
        );
        process.exit(2);
    }
    return [
        ...findUntyped(files),
        ...findDuplicates(judged),
        ...findBrokenShares(folders),
        ...findStaticImports(),
    ];
}

function main() {
    const files = collectDictFiles();
    if (files.length === 0) {
        console.error("[i18n-shape] aucun dictionnaire trouvé — le gate ne garde rien.");
        process.exit(2);
    }

    const violations = files.flatMap(findNonFlatEntries);

    if (JSON_OUT) {
        console.log(JSON.stringify({ scanned: files.map(normPath), violations }, null, 2));
    }

    const texts = reportTexts(files);
    if (violations.length === 0 && texts.length === 0) {
        console.log(
            `[i18n-shape] ✅ ${files.length} dictionnaires — plats, typés, sans doublon, chargés à la demande.`
        );
        process.exit(0);
    }
    if (texts.length > 0) {
        console.error(
            `[i18n-shape] ❌ ${texts.length} défaut(s) dans les textes :\n  ${texts.join("\n  ")}`
        );
    }
    if (violations.length === 0) process.exit(1);

    console.error(
        `[i18n-shape] ❌ ${violations.length} entrée(s) non plate(s) dans ${files.length} dictionnaires.\n` +
            `La table i18n du cœur est plate : getLabel n'éclate jamais les points.\n` +
            `Une valeur objet rend la clé INATTEIGNABLE — sans erreur (bug C-5).\n` +
            `Écrire les clés à plat : "<plugin>.section.item": "Libellé".\n`
    );
    for (const v of violations) {
        console.error(`  ${v.file}:${v.line} — ${v.key} → ${v.kind}`);
    }
    process.exit(1);
}

main();
