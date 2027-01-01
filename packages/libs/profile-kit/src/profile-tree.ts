/*!
 * @geoleaf/profile-kit — which files a profile may carry
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The structure of a profile as a closed list: a file whose path is not on it is not part of the
 * profile, whatever an archive or a server declares. Opening keeps what the list names and lists
 * the rest as set aside; writing out and publishing re-check every path against it, so nothing
 * the kit did not recognise can reach the server that serves the application.
 *
 * 🛑 **No file a server would run passes.** The server that publishes a profile serves the
 * application too: a `.htaccess`, a script or a page written next to `profile.json` would change
 * what that origin executes. Hence one dot per name (`x.php.json` is read as PHP by some servers),
 * no hidden file, and an extension list per folder — the companion files (`.md`, `.txt`, `.qml`)
 * are kept as bytes and never read, rendered or interpreted by the kit.
 *
 * ⚠️ **This list judges a path, never a content.** An `.svg` is admitted — the icon sprite, a
 * layer's image — and an SVG can carry a script. What it carries is the business of whoever opens
 * the profile: a caller with a document parser sanitises it, one without refuses it.
 */

import {
    CORE_DIR,
    LAYERS_DIR,
    PLUGINS_DIR,
    PROFILE_FILE,
    STYLES_DIR,
    isIdentifier,
} from "./paths.js";

/** How a file of a profile is held by the kit. */
export type ProfileFileKind =
    /** A JSON document the forms edit — held in the draft. */
    | "json"
    /** A layer's data or the icon sprite — bytes in the byte store, described in the draft. */
    | "data"
    /** A file that travels with the profile untouched: licence, notes, QGIS style. */
    | "companion"
    /** A compiled bundle, or the search index — derived from the sources, never read as one. */
    | "bundle"
    /** The profile's README — written again on every export, never kept from an opening. */
    | "generated";

/** A file name: one dot before a lowercase extension, no hidden file, no folder. */
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.([a-z0-9]{1,8})$/;

/** The name of a compiled bundle with its content hash; `profile-bundle.json` is the other one. */
const HASHED_BUNDLE_NAME = /^profile-bundle\.[0-9a-f]{8,64}\.json$/;

/** What a build of the deployable writes beside `profile.json`. */
const DERIVED_NAMES: ReadonlySet<string> = new Set(["profile-bundle.json", "search-index.json"]);

function isBundleName(name: string): boolean {
    return DERIVED_NAMES.has(name) || HASHED_BUNDLE_NAME.test(name);
}

/** The README an export writes at the root of the profile. */
const README_FILE = "README.md";

/** Extensions of the files kept as bytes and never read. */
const COMPANION_EXTENSIONS: ReadonlySet<string> = new Set(["md", "txt", "qml"]);

/**
 * Extensions of an image beside a layer's configuration — the legend a raster layer names in
 * `data.raster.legendUrl`. Kept as bytes, like a companion; never inside a layer's folders.
 */
const LAYER_IMAGE_EXTENSIONS: ReadonlySet<string> = new Set(["svg", "png"]);

/** Extensions of a layer's data files. */
const DATA_EXTENSIONS: ReadonlySet<string> = new Set(["geojson", "json", "fgb", "csv"]);

/** Extensions of the icon sprite. */
const ICON_EXTENSIONS: ReadonlySet<string> = new Set(["svg"]);

/** The folder of the icon sprite. */
const ICONS = "icons";

/** The folders of a layer that hold files, besides its configuration. */
const LAYER_FOLDERS: ReadonlySet<string> = new Set([STYLES_DIR, "data"]);

/**
 * The extension of a file name, when the name has the shape the list accepts.
 *
 * @param name - The last segment of a path.
 * @returns The lowercase extension, or `null` for any other shape.
 */
function extensionOf(name: string): string | null {
    return FILE_NAME.exec(name)?.[1] ?? null;
}

function rootKind(name: string, ext: string): ProfileFileKind | null {
    if (name === PROFILE_FILE) return "json";
    if (name === README_FILE) return "generated";
    return COMPANION_EXTENSIONS.has(ext) ? "companion" : null;
}

function configKind(folder: string, name: string, ext: string): ProfileFileKind | null {
    const full = `config/${folder}`;
    if (full !== CORE_DIR && full !== PLUGINS_DIR) return null;
    return ext === "json" && isIdentifier(name.slice(0, -".json".length)) ? "json" : null;
}

function layerKind(parts: readonly string[], ext: string): ProfileFileKind | null {
    const [, id, folder, file] = parts;
    if (!isIdentifier(id ?? "")) return null;
    if (parts.length === 3) {
        if (ext === "json") return "json";
        return COMPANION_EXTENSIONS.has(ext) || LAYER_IMAGE_EXTENSIONS.has(ext)
            ? "companion"
            : null;
    }
    if (parts.length !== 4 || !LAYER_FOLDERS.has(folder ?? "") || file === undefined) return null;
    if (folder === "data") return DATA_EXTENSIONS.has(ext) ? "data" : null;
    if (ext === "json") return "json";
    return COMPANION_EXTENSIONS.has(ext) ? "companion" : null;
}

/**
 * Tells how the kit holds a file of a profile, or that it does not hold it.
 *
 * @param path - A profile-relative path, already checked by `isSafeProfilePath`.
 * @returns Its kind, or `null` when the file is not part of a profile.
 * @example
 * profileFileKind("layers/sites/data/sites.geojson"); // "data"
 * profileFileKind("LICENSE-DATA.md");                  // "companion"
 * profileFileKind("layers/relief/legend.svg");         // "companion"
 * profileFileKind(".htaccess");                        // null
 * profileFileKind("layers/sites/data/x.php.json");     // null
 */
export function profileFileKind(path: string): ProfileFileKind | null {
    const parts = path.split("/");
    const name = parts[parts.length - 1] ?? "";
    if (parts.length === 1 && isBundleName(name)) return "bundle";
    const ext = extensionOf(name);
    if (ext === null) return null;
    const top = parts[0] ?? "";
    if (parts.length === 1) return rootKind(name, ext);
    if (top === ICONS) return parts.length === 2 && ICON_EXTENSIONS.has(ext) ? "data" : null;
    if (top === "config") return parts.length === 3 ? configKind(parts[1] ?? "", name, ext) : null;
    if (top === LAYERS_DIR) return layerKind(parts, ext);
    return null;
}
