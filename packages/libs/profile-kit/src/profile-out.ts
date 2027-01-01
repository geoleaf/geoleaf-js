/*!
 * @geoleaf/profile-kit — the profile as it is written out
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Turns the draft into the files of the profile: every JSON document materialised, and
 * `profile.json` carrying the two things the kit keeps and the user never types — the `Files`
 * manifest, derived from the files present, and the name of the compiled bundle.
 *
 * Derived, never kept in step: a core or module file present is listed, an absent one is not, so
 * the manifest cannot name a file the profile lacks nor forget one it has.
 */

import type { ProfileDraft } from "./draft.js";
import { type JsonObject, type JsonValue, isJsonObject } from "./json.js";
import { type DefaultLookup, materialize } from "./materialize.js";
import { CORE_DIR, PLUGINS_DIR, PROFILE_FILE, isIdentifier } from "./paths.js";

/** The `Files` key of each core file the core's loader reads, by file name. */
const CORE_FILE_KEYS: ReadonlyArray<readonly [name: string, key: string]> = [
    ["themes", "themesFile"],
    ["layers", "layersFile"],
    ["basemaps", "basemapsFile"],
    ["ui", "uiFile"],
    ["menu", "menuFile"],
    ["features", "featuresFile"],
    ["mapping", "mappingFile"],
];

/** Length of the content hash in the bundle's name — 64 bits, enough to tell two versions apart. */
const BUNDLE_HASH_LENGTH = 16;

/**
 * The name the compiled bundle is written under: a new name for new content, so a cache that
 * still holds the previous bundle can never serve it for the new `profile.json`.
 *
 * @param hash - The hexadecimal SHA-256 of the bundle as written.
 * @returns `profile-bundle.<16 hexadecimal digits>.json`.
 * @example
 * bundleFileName("0123456789abcdef0123…"); // "profile-bundle.0123456789abcdef.json"
 */
export function bundleFileName(hash: string): string {
    return `profile-bundle.${hash.slice(0, BUNDLE_HASH_LENGTH)}.json`;
}

/**
 * The `Files` manifest of a draft: the core files present under their key, the module files
 * present under `modules`. Comment keys of the manifest as opened are kept; the modules keep the
 * order they were declared in, new ones after.
 *
 * @param draft - The draft.
 * @param opened - The manifest `profile.json` carried, if any.
 * @returns The manifest.
 */
function filesManifest(draft: ProfileDraft, opened: unknown): JsonObject {
    const before = isJsonObject(opened as never) ? (opened as JsonObject) : {};
    const entries: Array<[string, JsonValue]> = Object.entries(before).filter(([key]) =>
        key.startsWith("_comment")
    );
    for (const [name, key] of CORE_FILE_KEYS) {
        const path = `${CORE_DIR}/${name}.json`;
        if (draft.files.has(path)) entries.push([key, path]);
    }
    const declared = isJsonObject(before["modules"]) ? Object.keys(before["modules"]) : [];
    const present: string[] = [];
    const prefix = `${PLUGINS_DIR}/`;
    for (const path of draft.files.keys()) {
        const id = path.startsWith(prefix) ? path.slice(prefix.length, -".json".length) : "";
        if (path.endsWith(".json") && isIdentifier(id)) present.push(id);
    }
    const order = [
        ...declared.filter((id) => present.includes(id)),
        ...present.filter((id) => !declared.includes(id)),
    ];
    if (order.length > 0) {
        entries.push([
            "modules",
            Object.fromEntries(order.map((id) => [id, `${prefix}${id}.json`])),
        ]);
    }
    return Object.fromEntries(entries);
}

/**
 * Materialises every JSON document of a draft, `profile.json` with its derived manifest and
 * without a bundle name — the caller names the bundle once it is compiled.
 *
 * @param draft - The draft.
 * @param defaultsFor - The defaults the code applies to a file, by path.
 * @returns The documents, by path, in draft order.
 */
export function writeOut(
    draft: ProfileDraft,
    defaultsFor: (path: string) => DefaultLookup
): Map<string, JsonObject> {
    const out = new Map<string, JsonObject>();
    for (const [path, file] of draft.files) out.set(path, materialize(file, defaultsFor(path)));
    const profile = out.get(PROFILE_FILE) ?? {};
    // Written by a build for the files it read: neither describes what is written here.
    const { bundleFile: _stale, searchIndexFile: _index, ...rest } = profile;
    out.set(PROFILE_FILE, { ...rest, Files: filesManifest(draft, profile["Files"]) });
    return out;
}

/**
 * Serialises a source document the way the profile files are written: two-space indent, a final
 * newline.
 *
 * @param json - The document.
 * @returns Its text.
 */
export function sourceText(json: JsonObject): string {
    return `${JSON.stringify(json, null, 2)}\n`;
}
