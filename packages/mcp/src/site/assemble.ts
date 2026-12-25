/*!
 * @geoleaf/mcp — the files of an exported site
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A site is the exported profile and what opens it: an entry page, the engine, the core and the
 * plugins the profile needs, copied from the packages installed next to this server — the ones the
 * preview serves, through the same closed lists. Nothing else: no source map, no type, no plugin
 * the profile does not ask for, and nothing of the preview's own page.
 *
 * ```
 * index.html  site.js  site.css               the entry page
 * engine/  core/  plugins/<id>/               the map's code, as installed
 * profiles/<id>/                              the profile, as `export_profile` writes it alone
 * SERVER.md  nginx.conf.example  .htaccess    what the folder asks of its server
 * THIRD_PARTY_LICENSES.txt                    the licences of the code copied
 * ```
 *
 * The folder is checked before it is written: a module one of its files imports and it does not
 * hold stops the export ({@link missingImports}), and so does a package that ships no licence —
 * its code could not be passed on.
 */

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { servedListing, type ServedPackages } from "../preview/assets.js";
import { missingImports } from "./closure.js";
import { siteContract } from "./server-contract.js";
import { sitePage, type SitePageFacts } from "./site-page.js";

/** The page's own files, copied from the folder the preview page is built in. */
const PAGE_FILES = ["site.js", "site.css"] as const;

/** The licence files a package may hold next to its `dist/`: its own, then its dependencies'. */
const LICENCE_FILES = ["LICENSE", "LICENSE.txt", "LICENSE.md", "THIRD_PARTY_LICENSES.txt"] as const;

/** The file the licences of the copied code are gathered in. */
const LICENCES_FILE = "THIRD_PARTY_LICENSES.txt";

/** A package whose code a site holds. */
export interface CopiedPackage {
    readonly name: string;
    readonly version: string;
}

/** A site, ready to write. */
interface AssembledSite {
    /** Every file, by its path in the folder. */
    readonly files: Map<string, Uint8Array>;
    /** The packages copied, the engine and the core first. */
    readonly packages: readonly CopiedPackage[];
    /** What the files weigh together, in bytes. */
    readonly bytes: number;
}

/** Why a site cannot be assembled. */
interface SiteDefect {
    /** `plugin-missing`: a plugin is not installed; `incomplete`: the installed code lacks something. */
    readonly kind: "plugin-missing" | "incomplete";
    /**
     * The plugins; or the files that do not read, the lines of {@link missingImports} and the
     * packages that ship no licence (`<package> → LICENSE`).
     */
    readonly items: readonly string[];
}

/** The name and version a package's manifest declares, read next to its `dist/`. */
async function manifestOf(dist: string, fallback: string): Promise<CopiedPackage> {
    try {
        const manifest = JSON.parse(
            await readFile(join(dirname(dist), "package.json"), "utf8")
        ) as { name?: unknown; version?: unknown };
        return {
            name: typeof manifest.name === "string" ? manifest.name : fallback,
            version: typeof manifest.version === "string" ? manifest.version : "",
        };
    } catch {
        return { name: fallback, version: "" };
    }
}

/**
 * The licence texts a package ships next to its `dist/`, under a heading that names it; `null`
 * when it ships none.
 */
async function licencesOf(dist: string, copied: CopiedPackage): Promise<string | null> {
    const texts: string[] = [];
    for (const name of LICENCE_FILES) {
        try {
            texts.push((await readFile(join(dirname(dist), name), "utf8")).trim());
        } catch {
            // Not shipped under this name.
        }
    }
    if (texts.length === 0) return null;
    const rule = "=".repeat(78);
    const heading = `${copied.name} ${copied.version}`.trim();
    return [rule, heading, rule, "", texts.join("\n\n"), ""].join("\n");
}

/** The map's code and the page's own files, read; and the paths that do not read. */
async function codeOf(
    served: ServedPackages,
    plugins: readonly string[]
): Promise<{ files: Map<string, Uint8Array>; unread: string[] }> {
    const sources = servedListing(served, plugins);
    for (const name of PAGE_FILES) sources.set(name, join(served.page, name));
    const files = new Map<string, Uint8Array>();
    const unread: string[] = [];
    for (const [path, file] of sources) {
        try {
            files.set(path, await readFile(file));
        } catch {
            unread.push(path);
        }
    }
    return { files, unread };
}

/** The packages copied and the text of their licences; or the packages that ship none. */
async function creditsOf(
    served: ServedPackages,
    plugins: readonly string[]
): Promise<{ packages: CopiedPackage[]; licences: string } | { unlicensed: string[] }> {
    const dists: ReadonlyArray<readonly [string, string]> = [
        [served.engine, "maplibre-gl"],
        [served.core, "@geoleaf/core"],
        ...plugins.map((id) => [served.plugins.get(id) ?? "", `@geoleaf-plugins/${id}`] as const),
    ];
    const packages: CopiedPackage[] = [];
    const texts: string[] = [];
    const unlicensed: string[] = [];
    for (const [dist, name] of dists) {
        const copied = await manifestOf(dist, name);
        const text = await licencesOf(dist, copied);
        packages.push(copied);
        if (text === null) unlicensed.push(`${copied.name} → LICENSE`);
        else texts.push(text);
    }
    if (unlicensed.length > 0) return { unlicensed };
    const intro = "The licences of the code this folder holds, package by package.";
    return { packages, licences: `${intro}\n\n${texts.join("\n")}` };
}

/**
 * Assembles a site.
 *
 * @param served - The packages installed, as the preview resolves them.
 * @param page - What the entry page says; its plugins are the ones copied.
 * @param profile - The files of the exported profile, by profile-relative path.
 * @returns The site, or why it cannot be made: nothing is written by this function either way.
 */
export async function assembleSite(
    served: ServedPackages,
    page: SitePageFacts,
    profile: ReadonlyMap<string, Uint8Array>
): Promise<AssembledSite | SiteDefect> {
    const absent = page.plugins.filter((id) => !served.plugins.has(id));
    if (absent.length > 0) return { kind: "plugin-missing", items: absent };
    const { files, unread } = await codeOf(served, page.plugins);
    const encoder = new TextEncoder();
    files.set("index.html", encoder.encode(sitePage(page)));
    // The entry points the page names itself: a build that lacks one holds nothing to check.
    const entries = [
        "engine/maplibre-gl.mjs",
        "engine/maplibre-gl.css",
        "core/geoleaf.esm.js",
        "core/geojson-worker.js",
        "core/geoleaf-main.min.css",
        ...page.plugins.map((id) => `plugins/${id}/geoleaf-${id}.plugin.js`),
    ].filter((path) => !files.has(path));
    const missing = [...unread, ...entries, ...missingImports(files)];
    if (missing.length > 0) return { kind: "incomplete", items: [...new Set(missing)].sort() };
    const credits = await creditsOf(served, page.plugins);
    if ("unlicensed" in credits) return { kind: "incomplete", items: credits.unlicensed };
    files.set(LICENCES_FILE, encoder.encode(credits.licences));
    for (const [name, text] of siteContract(page.policy)) files.set(name, encoder.encode(text));
    for (const [path, bytes] of profile) files.set(`profiles/${page.profile}/${path}`, bytes);
    let bytes = 0;
    for (const file of files.values()) bytes += file.byteLength;
    return { files, packages: credits.packages, bytes };
}
