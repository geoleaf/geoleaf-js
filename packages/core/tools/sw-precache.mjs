/*!
 * GeoLeaf Core — fills the service worker's pre-cache list
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Fills the pre-cache list of `sw-core.js`, for an application built OUTSIDE this repository.
 *
 * The worker this package ships (`dist/sw-core.js`) carries two empty lists and a cache version
 * with no content fingerprint: what an application loads is known by the one who builds it. Copied
 * as is, it installs, controls the page, and pre-caches nothing — the application does not open
 * offline. This module fills it, once the files are in place:
 *
 *   1. the files to keep at install — by default everything under the directory;
 *   2. the ones to keep only when the user prepares a zone (`lazyAssets`);
 *   3. the cache version, suffixed with a fingerprint of the first list AND of its content, so a
 *      deployment that changes nothing purges nothing, and one that changes a file does.
 *
 * Node only, no dependency. The command is `geoleaf-sw-precache` (`sw-precache-cli.mjs`).
 *
 * 🛑 **It refuses rather than guess.** Every case below installs without a word and fails later,
 * on a device without a network: a marker that moved, `index.html` left out — the worker answers
 * every offline navigation with it —, a listed file that does not exist — `cache.addAll` rejects as
 * a whole, and nothing is kept —, a worker already filled — the second list would be ignored.
 */

import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** The shell the worker answers an offline navigation with. */
const APP_SHELL = "index.html";

const STATIC_MARKER = /\/\*\s*__GEOLEAF_STATIC_ASSETS__\s*\*\//;
const LAZY_MARKER = /\/\*\s*__GEOLEAF_LAZY_PLUGIN_ASSETS__\s*\*\//;
/** ⚠️ `activate` purges by `startsWith("geoleaf-v")`: the suffix goes AFTER that prefix. */
const VERSION = /(const CACHE_VERSION\s*=\s*"geoleaf-v[^"]*)(")/;

/** Files no browser asks for by name, left out of the derived list. */
const NOT_SERVED = [".map", ".gz", ".br"];

/** A refusal: `code` names it, the message says what to do. */
export class SwPrecacheError extends Error {
    /**
     * @param {import("./sw-precache.mjs").SwPrecacheErrorCode} code - What was refused.
     * @param {string} message - Why, and what to do.
     */
    constructor(code, message) {
        super(message);
        this.name = "SwPrecacheError";
        this.code = code;
    }
}

/** The file a listed URL is served from — its query is a cache-buster, its escapes are the URL's. */
function fileOf(dir, url) {
    const path = url.split(/[?#]/, 1)[0];
    try {
        return join(dir, decodeURIComponent(path));
    } catch {
        return join(dir, path);
    }
}

/** Whether `url` names a file under the directory: relative, and not climbing out of it. */
function isInside(url) {
    return (
        typeof url === "string" &&
        url !== "" &&
        !url.startsWith("/") &&
        !/^[a-z][a-z0-9+.-]*:/i.test(url) &&
        !url.split(/[?#]/, 1)[0].split("/").includes("..")
    );
}

/** Refuses a list that names something else than files of the directory. */
function requireFiles(dir, urls) {
    for (const url of urls) {
        if (isInside(url) && statSync(fileOf(dir, url), { throwIfNoEntry: false })?.isFile()) {
            continue;
        }
        throw new SwPrecacheError(
            "FILE_MISSING",
            `"${url}" is not a file of ${dir}. One missing file makes the worker keep none: list ` +
                `URLs relative to that directory, as the page requests them.`
        );
    }
}

/** The content of one file, in 8 hexadecimal characters. */
function contentTag(path) {
    return createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 8);
}

/**
 * A fingerprint of a list of files and of their content, for the cache version.
 *
 * @param {string} dir - The directory the URLs are relative to.
 * @param {readonly string[]} assets - The URLs, in order.
 * @returns {string} Twelve hexadecimal characters.
 * @throws {SwPrecacheError} `FILE_MISSING` when one of them is not a file of the directory.
 */
export function fingerprint(dir, assets) {
    requireFiles(dir, assets);
    const lines = assets.map((url) => `${url}:${contentTag(fileOf(dir, url))}`);
    return createHash("sha256").update(lines.join("\n")).digest("hex").slice(0, 12);
}

/** Replaces `marker` once, or refuses. The content is inserted as is: no `$` is interpreted. */
function inject(source, marker, what, content) {
    if (!marker.test(source)) {
        throw new SwPrecacheError(
            "MARKER_MISSING",
            `The worker carries no ${what}: it is not the sw-core.js of this version of the package.`
        );
    }
    return source.replace(marker, content);
}

/**
 * Fills a worker's source with its two lists and its cache version. Pure: nothing is read nor
 * written.
 *
 * @param {string} source - The source of `sw-core.js`, as the package ships it.
 * @param {import("./sw-precache.mjs").ServiceWorkerPatch} patch - What to write in it.
 * @returns {string} The worker to deploy.
 * @throws {SwPrecacheError} `SHELL_NOT_LISTED`, `ALREADY_FILLED` or `MARKER_MISSING`.
 */
export function patchServiceWorker(source, { assets, lazyAssets = [], fingerprint: tag }) {
    if (!assets.some((url) => url.split(/[?#]/, 1)[0].replace(/^\.\//, "") === APP_SHELL)) {
        throw new SwPrecacheError(
            "SHELL_NOT_LISTED",
            `"${APP_SHELL}" is not in the list: the worker answers every offline navigation with ` +
                `it, and the application would not open without a network.`
        );
    }
    if (!STATIC_MARKER.test(source) && /const STATIC_ASSETS = \[\s*"/.test(source)) {
        throw new SwPrecacheError(
            "ALREADY_FILLED",
            "The worker is already filled. Copy the package's sw-core.js again before filling it."
        );
    }
    const list = (urls) => urls.map((url) => JSON.stringify(url)).join(", ");
    let out = inject(source, STATIC_MARKER, "list of files to keep at install", () => list(assets));
    out = inject(out, VERSION, "cache version", (_all, head, quote) => `${head}-${tag}${quote}`);
    return inject(out, LAZY_MARKER, "list of files loaded on demand", () => list(lazyAssets));
}

/** A path as the URL a browser requests it by: only what it would read otherwise is escaped. */
function urlOf(path) {
    return path.replace(/%/g, "%25").replace(/\?/g, "%3F").replace(/#/g, "%23");
}

/** Whether `exclude` leaves `path` out: the file itself, everything under it, or a pattern. */
function isExcluded(path, exclude) {
    return exclude.some((rule) =>
        typeof rule === "string"
            ? path === rule || path.startsWith(rule.endsWith("/") ? rule : `${rule}/`)
            : rule.test(path)
    );
}

/** Every file under `dir` a page may request, sorted: the same tree gives the same list. */
function listFiles(dir) {
    return readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"))
        .filter((path) => !path.split("/").some((segment) => segment.startsWith(".")))
        .filter((path) => !NOT_SERVED.some((extension) => path.endsWith(extension)))
        .sort();
}

/**
 * Fills the worker of a built application, in place.
 *
 * The list is the files under `dir`, minus the worker, `lazyAssets`, `exclude`, the hidden files
 * and those no page requests (`.map`, `.gz`, `.br`). ⚠️ A page that requests a file with a query
 * (`app.js?v=1`) must list it that way, through `assets`: the worker matches the query too.
 *
 * @param {import("./sw-precache.mjs").PrecacheOptions} options - Where, and what.
 * @returns {import("./sw-precache.mjs").PrecacheResult} What was written.
 * @throws {SwPrecacheError} Nothing is written then.
 */
export function precache({ dir, worker = "sw-core.js", assets, exclude = [], lazyAssets = [] }) {
    const path = join(dir, worker);
    if (/[\\/]/.test(worker) || !statSync(path, { throwIfNoEntry: false })?.isFile()) {
        throw new SwPrecacheError(
            "WORKER_MISSING",
            `"${worker}" is not a file of ${dir}: copy the package's dist/sw-core.js there first. ` +
                `A worker rules the directory it is served from, so it sits at its root.`
        );
    }
    const lazy = new Set(lazyAssets.map((url) => fileOf(dir, url)));
    const listed =
        assets ??
        listFiles(dir)
            .filter((file) => file !== worker && !isExcluded(file, exclude))
            .filter((file) => !lazy.has(join(dir, file)))
            .map(urlOf);
    requireFiles(dir, lazyAssets);
    const tag = fingerprint(dir, listed);
    const source = readFileSync(path, "utf8");
    writeFileSync(
        path,
        patchServiceWorker(source, { assets: listed, lazyAssets, fingerprint: tag })
    );
    return { worker: path, assets: [...listed], lazyAssets: [...lazyAssets], fingerprint: tag };
}
