/*!
 * @geoleaf/mcp — the files the preview page loads
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The preview serves GeoLeaf from the packages this server depends on, as npm installed them:
 * the version the page runs is the version the manifest declares, and nothing is copied or
 * built at run time. Each package is served from its `dist/` folder, through a closed list of
 * file names — never a path the request makes up.
 *
 * The plugins served are the ones this server's tools can make a profile need: the modules the
 * parameter descriptor knows, and the plugins a layer's format calls for. A profile that needs
 * another one is refused before the page reloads, naming it.
 *
 * An exported site copies the same files: {@link servedListing} names them from the same lists,
 * so that a site holds what the preview showed and nothing the preview would not serve.
 */

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The plugins the preview serves, by module id — each `@geoleaf-plugins/<id>`. */
export const SERVED_PLUGINS: readonly string[] = [
    "editor",
    "elevation-profile",
    "flatgeobuf",
    "geocoding",
    "guided-tour",
    "isochrone",
    "measure",
    "navigation",
    "position-share",
    "print",
    "realtime-layer",
    "routing",
    "spatial-join",
    "studio",
    "table",
    "timeline",
    "websocket",
];

/** The media type of each extension served. */
const MEDIA_TYPES: Readonly<Record<string, string>> = {
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".geojson": "application/geo+json; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
    ".fgb": "application/octet-stream",
    ".pmtiles": "application/octet-stream",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml; charset=utf-8",
};

/**
 * The media type of a file name, by its extension.
 *
 * @param name - A file name or path.
 * @returns The media type; `application/octet-stream` for an unknown extension.
 */
export function mediaTypeFor(name: string): string {
    const dot = name.lastIndexOf(".");
    return (
        (dot >= 0 ? MEDIA_TYPES[name.slice(dot).toLowerCase()] : undefined) ??
        "application/octet-stream"
    );
}

/** The `dist/` folders the preview serves from, resolved once. */
export interface ServedPackages {
    /** The core's `dist/`. */
    readonly core: string;
    /** The core's version, as its manifest declares it. */
    readonly coreVersion: string;
    /** MapLibre's `dist/`. */
    readonly engine: string;
    /** Each served plugin's `dist/`, by module id. */
    readonly plugins: ReadonlyMap<string, string>;
    /** The preview page's own folder, built next to this bundle. */
    readonly page: string;
}

/**
 * Finds the folder of an installed package the way Node does: in `node_modules/` of the folder of
 * this module, then of each folder above it. A manifest is read, never a module run.
 *
 * @param specifier - The package name.
 * @param from - The folder to start from.
 * @returns The folder holding its `package.json`, and that manifest.
 */
function packageOf(
    specifier: string,
    from: string
): { dir: string; manifest: { name?: string; version?: string } } {
    let base = from;
    for (;;) {
        const dir = join(base, "node_modules", ...specifier.split("/"));
        try {
            const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as {
                name?: string;
                version?: string;
            };
            if (manifest.name === specifier) return { dir, manifest };
        } catch {
            // Not installed at this level: keep going up.
        }
        const parent = dirname(base);
        if (parent === base) throw new Error(`the package "${specifier}" is not installed`);
        base = parent;
    }
}

/**
 * Resolves the packages the preview serves.
 *
 * @param pageDir - The folder of the built page.
 * @returns Their folders. Throws when one of them is not installed — the server's manifest
 *   declares them all, so that is a broken install.
 */
export function resolveServedPackages(pageDir: string): ServedPackages {
    const from = dirname(fileURLToPath(import.meta.url));
    const core = packageOf("@geoleaf/core", from);
    const plugins = new Map<string, string>();
    for (const id of SERVED_PLUGINS) {
        plugins.set(id, join(packageOf(`@geoleaf-plugins/${id}`, from).dir, "dist"));
    }
    return {
        core: join(core.dir, "dist"),
        coreVersion: core.manifest.version ?? "",
        engine: join(packageOf("maplibre-gl", from).dir, "dist"),
        plugins,
        page: pageDir,
    };
}

/** Core files the page may load: its bundle, chunks, worker and style sheet. */
const CORE_FILE =
    /^(?:geoleaf\.esm\.js|geojson-worker\.js|geoleaf-main\.min\.css|chunks\/[\w.-]+\.js)$/;

/** Engine files: the modules of MapLibre's graph and its style sheet, never the dev builds. */
const ENGINE_FILE = /^maplibre-gl(?:-shared|-worker)?\.mjs$|^maplibre-gl\.css$/;

/** Plugin files: the bundle and its chunks, one level. */
const PLUGIN_FILE = /^geoleaf-[\w.-]+\.js$/;

/** The page's own files. */
const PAGE_FILE = /^(?:index\.html|page\.js|page\.css)$/;

/**
 * The file a request path names, if it is one the preview serves.
 *
 * @param served - The resolved packages.
 * @param path - The URL path, decoded.
 * @returns The absolute file path, or `null` for anything outside the lists.
 */
export function servedFile(served: ServedPackages, path: string): string | null {
    if (path.includes("..") || path.includes("\\") || path.includes("\0")) return null;
    if (path === "/" || path === "/index.html") return join(served.page, "index.html");
    const [, area, ...rest] = path.split("/");
    const name = rest.join("/");
    if (area === "preview" && PAGE_FILE.test(name)) return join(served.page, name);
    if (area === "core" && CORE_FILE.test(name)) return join(served.core, name);
    if (area === "engine" && ENGINE_FILE.test(name)) return join(served.engine, name);
    if (area === "plugins" && rest.length === 2) {
        const dir = served.plugins.get(rest[0] ?? "");
        const file = rest[1] ?? "";
        if (dir !== undefined && PLUGIN_FILE.test(file)) return join(dir, file);
    }
    return null;
}

/** The names of a folder that a list admits, sorted; none when the folder does not read. */
function admitted(dir: string, list: RegExp, prefix = ""): string[] {
    let names: string[];
    try {
        names = readdirSync(dir);
    } catch {
        return [];
    }
    return names
        .map((name) => `${prefix}${name}`)
        .filter((name) => list.test(name))
        .sort();
}

/**
 * Every file the preview would serve for the engine, the core and some plugins, as it stands on
 * disk: the closed lists of {@link servedFile}, enumerated. No name comes from a profile — the
 * plugin ids are the keys of the resolved packages.
 *
 * @param served - The resolved packages.
 * @param plugins - The module ids of the plugins wanted; each is one of `served.plugins`.
 * @returns The absolute file of each path, by the path the preview serves it under, without its
 *   leading slash: the engine's files under `engine/`, the core's under `core/` (its chunks under
 *   `core/chunks/`), those of a plugin under `plugins/<id>/`. These are addresses of the preview
 *   server, not files of the repository.
 * @throws {Error} When a plugin is not one the preview serves.
 */
export function servedListing(
    served: ServedPackages,
    plugins: readonly string[]
): Map<string, string> {
    const out = new Map<string, string>();
    for (const name of admitted(served.engine, ENGINE_FILE)) {
        out.set(`engine/${name}`, join(served.engine, name));
    }
    const core = [
        ...admitted(served.core, CORE_FILE),
        ...admitted(join(served.core, "chunks"), CORE_FILE, "chunks/"),
    ];
    for (const name of core) out.set(`core/${name}`, join(served.core, name));
    for (const id of plugins) {
        const dir = served.plugins.get(id);
        if (dir === undefined) throw new Error(`the plugin "${id}" is not served`);
        for (const name of admitted(dir, PLUGIN_FILE)) {
            out.set(`plugins/${id}/${name}`, join(dir, name));
        }
    }
    return out;
}
