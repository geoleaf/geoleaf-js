"use strict";
/**
 * lazy-plugin-assets.cjs — every script the application loads ON DEMAND: plugins, and the modules the core defers.
 *
 * ## Why this module exists
 *
 * The worker pre-caches what a first page load requests (`boot-assets.cjs`), and nothing else:
 * a plugin loaded on demand is an `import()`, and pre-caching it at install would cancel the
 * laziness the code-splitting buys. But an `import()` is served by the worker's static cache —
 * never by IndexedDB, where the offline preparation writes the zone. A plugin the user had not
 * opened online therefore had no copy anywhere: the zone was prepared, and the editor's button
 * did nothing once the network was gone.
 *
 * The answer is a SECOND list, kept by the worker and fetched only when the user prepares a
 * zone (`PRECACHE_LAZY_PLUGINS`, `sw-core.js`). It is derived here, from the deployed files,
 * and never written by hand.
 *
 * 🛑 **It is NOT merged into `deriveBootCriticalAssets`.** That function is the single source of
 * the boot pre-cache AND of the payload gate's weighing (`check-app-payload.cjs`). Adding the
 * lazy plugins there would pre-cache them at every install and weigh them as boot cost — the
 * exact two errors its doctrine names.
 *
 * ## The derivation
 *
 * 1. The entries: every `import("./dist/<plugin>.plugin.js?v=…")` of the DEPLOYED `init.js`, and
 *    the application's language files it declares, comments out — query string kept, since the worker matches without `ignoreSearch` and the
 *    browser will ask for exactly that key.
 * 2. The scripts the page loads at boot, read off the boot pre-cache — the core's entry and
 *    chunks, and the plugins loaded at boot. Each defers modules nothing else names: the core
 *    its class breaks, its proportional symbols, its join and offline engines; a plugin
 *    (`elevation-profile`) the panel it fetches at the first click. Without them a theme never
 *    opened online drew flat once the network was gone, the profile downloaded. The boot
 *    scripts themselves stay out, being pre-cached already.
 * 3. Their closure: every `"./<file>.js"` each file imports, statically or not — a plugin's
 *    drawing engine or exporter is itself an `import()`, and it is the part a user needs offline.
 *    Chunk imports carry no query string; they are kept bare, as the browser asks for them.
 *
 * 4. Minus what a plugin declares useless without a network (`onlineOnlyChunks` of its
 *    `package.json#geoleaf`): the library of a real-time protocol, more than 100 KB, would be
 *    kept on every device that prepares a zone and could not serve there. What only such a file
 *    imports is left out with it.
 *
 * @module scripts/lib/lazy-plugin-assets
 */

const fs = require("fs");
const path = require("path");

/**
 * What the deployed `init.js` loads on demand: the plugin entries, and the application's own
 * language files.
 *
 * @param {string} initCode The deployed `init.js`.
 * @returns {string[]} Deploy-relative URLs, query string kept, in declaration order.
 */
function extractLazyPluginEntries(initCode) {
    const code = initCode.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const entries = [];
    for (const m of code.matchAll(/\bimport\(\s*["']\.\/(dist\/[^"'?]+\.js[^"']*)["']\s*\)/g)) {
        if (!entries.includes(m[1])) entries.push(m[1]);
    }
    return entries;
}

/** The two static forms — `… from "./x.js"` and `import "./x.js"`. Never `import("./x.js")`. */
const STATIC_IMPORTS = [
    /\bfrom\s*["']\.\/([^"'?]+\.js)["']/g,
    /\bimport\s*["']\.\/([^"'?]+\.js)["']/g,
];

/** The dynamic form. */
const DYNAMIC_IMPORTS = [/\bimport\(\s*["']\.\/([^"'?]+\.js)["']\s*\)/g];

/** Every specifier the given patterns capture, deduplicated. */
function matchAllOf(code, patterns) {
    const found = new Set();
    for (const re of patterns) for (const m of code.matchAll(re)) found.add(m[1]);
    return [...found];
}

/**
 * Relative `.js` files one built file imports STATICALLY: fetched with it, hence at boot when it is.
 *
 * @param {string} code The built file.
 * @returns {string[]} Specifiers as written, `./` stripped.
 */
function extractStaticImports(code) {
    return matchAllOf(code, STATIC_IMPORTS);
}

/**
 * Relative `.js` files one built file imports, statically or through `import()`.
 *
 * @param {string} code The built file.
 * @returns {string[]} Specifiers as written, `./` stripped.
 */
function extractRelativeImports(code) {
    return matchAllOf(code, [...STATIC_IMPORTS, ...DYNAMIC_IMPORTS]);
}

/**
 * Tells the files a plugin declares useless without a network.
 *
 * @param {Array<{id: string, onlineOnlyChunks: string[]}>} plugins The discovered plugins.
 * @returns {(url: string) => boolean} Whether a deploy-relative URL is one of them.
 */
function onlineOnlyMatcher(plugins) {
    const stems = plugins.flatMap(({ id, onlineOnlyChunks }) =>
        onlineOnlyChunks.map((chunk) => `geoleaf-${id}.${chunk}`)
    );
    return (url) => {
        const name = path.posix.basename(url.split("?")[0]);
        return stems.some((stem) => name.startsWith(`${stem}-`) || name.startsWith(`${stem}.`));
    };
}

/**
 * Every script the deploy loads on demand — plugins, whole or in part, and the modules the core
 * defers — minus what the boot pre-cache holds.
 *
 * @param {{ outDir: string, bootAssets: string[], isOnlineOnly?: (url: string) => boolean }} args
 *   `outDir` — the deploy directory, after `init.js` is copied; `bootAssets` — the boot pre-cache,
 *   left out of this list (a plugin the variant loads at boot is already there); `isOnlineOnly` —
 *   what is of no use without a network, from `onlineOnlyMatcher`.
 * @returns {string[]} Deploy-relative URLs, deduplicated.
 * @throws {Error} When `init.js` is missing, or a derived URL has no file behind it — a single
 *   404 would make the worker report the plugins as kept when one of them is not.
 */
function deriveLazyPluginAssets({ outDir, bootAssets, isOnlineOnly = () => false }) {
    const initFile = path.join(outDir, "init.js");
    if (!fs.existsSync(initFile)) {
        throw new Error(`deriveLazyPluginAssets: init.js not found in ${outDir}`);
    }
    const boot = new Set(bootAssets);
    const seen = new Set();
    const queue = [
        ...extractLazyPluginEntries(fs.readFileSync(initFile, "utf8")),
        ...bootAssets.filter((u) => /^dist\/.+\.js(?:\?|$)/.test(u)),
    ];
    const missing = [];
    while (queue.length > 0) {
        const url = queue.shift();
        if (seen.has(url) || isOnlineOnly(url)) continue;
        seen.add(url);
        const file = path.join(outDir, url.split("?")[0]);
        if (!fs.existsSync(file)) {
            missing.push(url);
            continue;
        }
        const dir = path.posix.dirname(url.split("?")[0]);
        for (const spec of extractRelativeImports(fs.readFileSync(file, "utf8"))) {
            queue.push(path.posix.join(dir, spec));
        }
    }
    if (missing.length > 0) {
        throw new Error(
            `deriveLazyPluginAssets: ${missing.length} derived URL(s) have no file — ${missing.join(", ")}`
        );
    }
    return [...seen].filter((u) => !boot.has(u));
}

module.exports = {
    deriveLazyPluginAssets,
    extractLazyPluginEntries,
    extractRelativeImports,
    extractStaticImports,
    onlineOnlyMatcher,
};
