/*!
 * @geoleaf-plugins/studio — the order a profile is published in
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Publishing writes the files of a profile one by one on the server that serves it, and an
 * upload can stop at any file. The order makes every stop harmless: the application reads
 * `profile.json` first, which names the bundle, which names the data — so `profile.json` is
 * written last, the bundle under a name of its own before it, and a data file the published
 * profile still reads is never overwritten: its new content gets a new name, and the
 * configuration that points at it is rewritten to the new name.
 *
 * A content-named file (`<name>-<8 hex digits>.<ext>`) whose digits match its content is the same
 * file on the server and here, so it is never sent twice nor renamed again.
 */

import {
    declaredDataPath,
    isJsonObject,
    type JsonObject,
    type JsonValue,
    layerConfigPath,
    LAYERS_DIR,
} from "@geoleaf/profile-kit";

/** Hex digits of the content hash a renamed data file carries. */
const NAME_HASH_LENGTH = 8;

/** A content hash at the end of a file's stem. */
const NAME_HASH = new RegExp(`-[0-9a-f]{${NAME_HASH_LENGTH}}$`);

function split(path: string): { dir: string; stem: string; ext: string } {
    const slash = path.lastIndexOf("/");
    const name = path.slice(slash + 1);
    const dot = name.lastIndexOf(".");
    return { dir: path.slice(0, slash + 1), stem: name.slice(0, dot), ext: name.slice(dot) };
}

/**
 * Tells whether a file's name already carries its content hash.
 *
 * @param path - A data file's path.
 * @param hash - The hexadecimal SHA-256 of its bytes.
 * @returns `true` when the name ends with `-<first 8 digits of the hash>`.
 * @example
 * isContentNamed("layers/a/data/a-0123abcd.geojson", "0123abcd…"); // true
 */
export function isContentNamed(path: string, hash: string): boolean {
    return split(path).stem.endsWith(`-${hash.slice(0, NAME_HASH_LENGTH)}`);
}

/**
 * The name a changed data file is written under: its stem without any previous hash, followed by
 * the hash of its new content.
 *
 * @param path - The data file's path in the draft.
 * @param hash - The hexadecimal SHA-256 of its bytes.
 * @returns The new path, in the same folder, with one dot.
 * @example
 * contentNamedPath("layers/a/data/a-0123abcd.geojson", "89abcdef…"); // "layers/a/data/a-89abcdef.geojson"
 */
export function contentNamedPath(path: string, hash: string): string {
    const { dir, stem, ext } = split(path);
    return `${dir}${stem.replace(NAME_HASH, "")}-${hash.slice(0, NAME_HASH_LENGTH)}${ext}`;
}

/** Replaces, anywhere in a value, a string naming the old file by the new one. */
function rewrite(value: JsonValue, from: readonly string[], to: readonly string[]): JsonValue {
    if (typeof value === "string") {
        const i = from.indexOf(value);
        return i >= 0 ? (to[i] as string) : value;
    }
    if (Array.isArray(value)) return value.map((v) => rewrite(v, from, to));
    if (!isJsonObject(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewrite(v, from, to)]));
}

const asObject = (value: JsonValue | undefined): JsonObject => (isJsonObject(value) ? value : {});

/** The configurations of the OTHER layers that read a layer's data file, by path. */
function sharersOf(
    sources: ReadonlyMap<string, JsonObject>,
    ownerId: string,
    dataPath: string
): [string, JsonObject][] {
    return [...sources].filter(([path, config]) => {
        const id = path.split("/")[1] ?? "";
        const isOther = id !== ownerId && path === layerConfigPath(id);
        return isOther && declaredDataPath(id, asObject(config["data"])) === dataPath;
    });
}

/**
 * Points the configuration of a layer at the new name of one of its data files: the layer's own
 * configuration, and its instance entry when the layer comes from a template.
 *
 * In the owner's configuration, every string equal to the file's name or to its profile-relative
 * path is rewritten. Another layer that shares the file (`data.directory` beginning with `../`)
 * has its `data.file` alone rewritten; a layer whose own file has the same name is left alone.
 *
 * @param sources - The documents as they will be written, by path.
 * @param oldPath - The file's path in the draft (`layers/<id>/data/<name>`).
 * @param newPath - Its path as published.
 * @returns The documents, the ones that named the file rewritten.
 */
export function renameDataReferences(
    sources: ReadonlyMap<string, JsonObject>,
    oldPath: string,
    newPath: string
): Map<string, JsonObject> {
    const out = new Map(sources);
    const [top, layerId] = oldPath.split("/");
    if (top !== LAYERS_DIR || !layerId) return out;
    const from = [split(oldPath).stem + split(oldPath).ext, oldPath];
    const newName = split(newPath).stem + split(newPath).ext;
    const to = [newName, newPath];
    const configPath = layerConfigPath(layerId);
    const config = out.get(configPath);
    if (config) out.set(configPath, rewrite(config, from, to) as JsonObject);
    for (const [path, sharer] of sharersOf(sources, layerId, oldPath)) {
        out.set(path, { ...sharer, data: { ...asObject(sharer["data"]), file: newName } });
    }
    const layersPath = "config/core/layers.json";
    const layers = out.get(layersPath);
    if (layers && Array.isArray(layers["layerTemplates"])) {
        const templates = layers["layerTemplates"].map((tpl) => {
            if (!isJsonObject(tpl) || !Array.isArray(tpl["instances"])) return tpl;
            const instances = tpl["instances"].map((inst) =>
                isJsonObject(inst) && inst["id"] === layerId ? rewrite(inst, from, to) : inst
            );
            return { ...tpl, instances };
        });
        out.set(layersPath, { ...layers, layerTemplates: templates });
    }
    return out;
}

/** One write of a publication. */
export interface PublishStep {
    readonly method: "PUT" | "DELETE";
    /** Profile-relative path. */
    readonly path: string;
    /** What the step writes — `"data"`, `"source"`, `"bundle"`, `"profile"`, `"compressed"`. */
    readonly role: "data" | "source" | "bundle" | "profile" | "compressed";
}

/**
 * Orders the writes of a publication: data, sources, bundle, the compressed copies of those, then
 * `profile.json` and its own compressed copy last. Every copy follows the file it duplicates, and
 * nothing but `profile.json.gz` is written once the application can read the new profile: a
 * refusal before that leaves the served profile whole.
 *
 * @param data - The data files to send, by published path.
 * @param sources - The source documents, `profile.json` among them.
 * @param bundleFile - The bundle's name.
 * @param compressed - The paths whose `.gz` copy exists on the server and must be refreshed.
 * @returns The steps, in the order they must run.
 */
export function publishOrder(
    data: readonly string[],
    sources: readonly string[],
    bundleFile: string,
    compressed: readonly string[]
): PublishStep[] {
    const profile = "profile.json";
    const copy = (path: string): PublishStep => ({
        method: "PUT",
        path: `${path}.gz`,
        role: "compressed",
    });
    return [
        ...data.map((path): PublishStep => ({ method: "PUT", path, role: "data" })),
        ...sources
            .filter((p) => p !== profile)
            .map((path): PublishStep => ({ method: "PUT", path, role: "source" })),
        { method: "PUT", path: bundleFile, role: "bundle" },
        ...compressed.filter((p) => p !== profile).map(copy),
        { method: "PUT", path: profile, role: "profile" },
        ...compressed.filter((p) => p === profile).map(copy),
    ];
}
