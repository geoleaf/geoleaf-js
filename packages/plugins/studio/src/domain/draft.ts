/*!
 * @geoleaf-plugins/studio — the profile draft
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The profile being made: a tree of files, nothing else.
 *
 * 🛑 **The file paths ARE the structure.** The layers are the `layers/<id>/<id>_config.json`
 * files present, the modules the `config/plugins/<id>.json` ones — there is no second list to
 * keep in step with the files, so a layer cannot be listed without its file nor the reverse.
 *
 * The draft is immutable: a command returns a new draft that shares every untouched file with
 * the previous one. That is what makes undo a matter of keeping the previous draft, and what
 * makes "modified since opened" a reference comparison (`session.ts`).
 */

import type { DataAsset } from "./assets.js";
import { type JsonObject, type JsonValue } from "./json.js";
import {
    CORE_DIR,
    LAYERS_DIR,
    PLUGINS_DIR,
    PROFILE_FILE,
    isIdentifier,
    isSafeProfilePath,
    layerConfigPath,
} from "./paths.js";

/** One file of the profile: what it was when opened, and the values the user set on it. */
export interface DraftFile {
    /** Profile-relative path, checked by `isSafeProfilePath`. */
    readonly path: string;
    /** The file as created or opened — keys the studio does not know are kept as they are. */
    readonly base: Readonly<JsonObject>;
    /** JSON pointer → value, one entry per key the user switched on or changed. */
    readonly overrides: ReadonlyMap<string, JsonValue>;
    /** JSON pointers the user switched off — removed from the file even when `base` has them. */
    readonly removed: ReadonlySet<string>;
}

/** The profile being made. */
export interface ProfileDraft {
    /** The profile identifier — its folder name under the profiles base. */
    readonly id: string;
    /** Every file of the profile, by path, in creation order. */
    readonly files: ReadonlyMap<string, DraftFile>;
    /** The data files — layer data, icon sprite — by path; their bytes live in the byte store. */
    readonly assets: ReadonlyMap<string, DataAsset>;
}

/**
 * The core files a new profile starts with, and their initial content.
 *
 * `profile.json` does not list them: its `Files` manifest is derived from the files present when
 * the profile is written out, like every other part of the structure.
 */
const CORE_FILES: ReadonlyArray<readonly [name: string, base: JsonObject]> = [
    ["basemaps", { basemaps: {} }],
    ["features", {}],
    ["layers", {}],
    ["themes", {}],
    ["ui", {}],
];

/**
 * Builds a file with no override and no key switched off.
 *
 * @param path - A safe profile-relative path.
 * @param base - Its initial content.
 * @returns The file.
 * @throws {Error} When the path would leave the profile folder.
 */
export function createFile(path: string, base: JsonObject): DraftFile {
    if (!isSafeProfilePath(path)) throw new Error(`Unsafe profile path: ${JSON.stringify(path)}`);
    return { path, base, overrides: new Map(), removed: new Set() };
}

/**
 * The extent a new profile starts on when none is given: the whole world, as the core's own
 * example writes it. The core creates no map without an extent.
 */
const WORLD_VIEW: JsonObject = { center: [20, 0], zoom: 2 };

/**
 * Creates an empty profile: `profile.json`, with the extent the map starts on, and the five core
 * files.
 *
 * @param id - The profile identifier.
 * @param map - The `map` block of `profile.json` — `bounds`, or `center` with `zoom`.
 * @returns A draft that the application can load as it stands.
 * @throws {Error} When `id` is not an identifier.
 * @example
 * const draft = createEmptyDraft("my-profile");
 * draft.files.has("profile.json"); // true
 */
export function createEmptyDraft(id: string, map: JsonObject = WORLD_VIEW): ProfileDraft {
    if (!isIdentifier(id)) throw new Error(`Invalid profile id: ${JSON.stringify(id)}`);
    const files = new Map<string, DraftFile>([
        [PROFILE_FILE, createFile(PROFILE_FILE, { id, label: id, map: structuredClone(map) })],
    ]);
    for (const [name, base] of CORE_FILES) {
        const path = `${CORE_DIR}/${name}.json`;
        files.set(path, createFile(path, base));
    }
    return { id, files, assets: new Map() };
}

/**
 * The layers of a draft, in creation order.
 *
 * @param draft - The draft.
 * @returns The identifier of every layer whose configuration file is present.
 */
export function layerIds(draft: ProfileDraft): string[] {
    const ids: string[] = [];
    for (const path of draft.files.keys()) {
        // `layers/<id>/<id>_config.json` is the file whose presence makes a layer: rebuilt from
        // the folder name, so the rule and `layerConfigPath` cannot disagree.
        const [top, dir, ...rest] = path.split("/");
        if (top !== LAYERS_DIR || dir === undefined || rest.length !== 1) continue;
        if (isIdentifier(dir) && layerConfigPath(dir) === path) ids.push(dir);
    }
    return ids;
}

/**
 * The modules of a draft, in creation order.
 *
 * @param draft - The draft.
 * @returns The identifier of every module whose file is present.
 */
export function moduleIds(draft: ProfileDraft): string[] {
    const ids: string[] = [];
    const prefix = `${PLUGINS_DIR}/`;
    for (const path of draft.files.keys()) {
        if (!path.startsWith(prefix) || !path.endsWith(".json")) continue;
        const id = path.slice(prefix.length, -".json".length);
        if (isIdentifier(id)) ids.push(id);
    }
    return ids;
}

/**
 * The core files of a draft, in creation order.
 *
 * @param draft - The draft.
 * @returns The name of every `config/core/<name>.json` present (`"basemaps"`, …).
 */
export function coreFileNames(draft: ProfileDraft): string[] {
    const names: string[] = [];
    const prefix = `${CORE_DIR}/`;
    for (const path of draft.files.keys()) {
        if (path.startsWith(prefix) && path.endsWith(".json")) {
            names.push(path.slice(prefix.length, -".json".length));
        }
    }
    return names;
}
