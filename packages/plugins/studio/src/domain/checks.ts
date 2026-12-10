/*!
 * @geoleaf-plugins/studio — what validation checks beyond the schemas
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The checks a JSON Schema cannot make, run on the profile as it will be written: references
 * between files, one source per layer, addresses, identifiers, weight, and the attributes a style
 * names. Each finding names its file and, when it has one, the key — the validation tab leads
 * there.
 *
 * An error blocks the export and the publication; a warning is shown and lets them through.
 */

import type { DataAsset } from "./assets.js";
import { readSummary } from "./inspect.js";
import { type JsonObject, type JsonValue, isJsonObject } from "./json.js";
import { formatPointer } from "./json-pointer.js";
import { LAYERS_DIR, isIdentifier, layerConfigPath } from "./paths.js";
import { armedVectorTiles, flatgeobufPath, pluginsRequiredBy } from "./source.js";
import { maskUrl } from "./url-policy.js";

/** How serious a finding is. */
type Severity = "error" | "warning";

/** One thing validation found. */
export interface Finding {
    readonly severity: Severity;
    /** Translation key of the message. */
    readonly key: string;
    /** The file, by profile-relative path. */
    readonly path: string;
    /** The key in the file, as a JSON pointer, when the finding has one. */
    readonly pointer?: string;
    /** What the message names — a file, a plugin, a masked address. Never a secret. */
    readonly detail?: string;
}

/** Above this size, a data file is reported as heavy. */
const HEAVY_FILE_BYTES = 10 * 1024 * 1024;

/** Above this total, the data of a profile is reported as heavy. */
const HEAVY_PROFILE_BYTES = 50 * 1024 * 1024;

/** Schemes that execute or embed rather than fetch: refused wherever an address is written. */
const ACTIVE_SCHEME = /^\s*(?:javascript|vbscript|data|file):/i;

/** Query parameter names that carry a credential (the rule of `url-policy.ts`). */
const KEY_QUERY =
    /[?&](?:api[-_]?key|key|token|access[-_]?token|auth|signature|sig|secret|password|client[-_]?secret)=/i;

const LAYERS_FILE = "config/core/layers.json";

function find(
    severity: Severity,
    key: string,
    path: string,
    keys?: readonly (string | number)[],
    detail?: string
): Finding {
    return {
        severity,
        key,
        path,
        ...(keys ? { pointer: formatPointer(keys.map(String)) } : {}),
        ...(detail !== undefined ? { detail } : {}),
    };
}

function asObject(value: JsonValue | undefined): JsonObject {
    return isJsonObject(value) ? value : {};
}

function asArray(value: JsonValue | undefined): JsonValue[] {
    return Array.isArray(value) ? value : [];
}

/** Every string of a document, with the keys that lead to it. */
function* strings(
    value: JsonValue,
    keys: (string | number)[] = []
): Generator<[string, (string | number)[]]> {
    if (typeof value === "string") yield [value, keys];
    else if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) yield* strings(value[i] as JsonValue, [...keys, i]);
    } else if (isJsonObject(value)) {
        for (const [k, v] of Object.entries(value)) yield* strings(v, [...keys, k]);
    }
}

/**
 * Checks the addresses written anywhere in the profile: an active scheme is an error, `http:` and
 * an access key in a query are warnings — the address shown masked.
 *
 * @param files - The documents as they will be written, by path.
 * @returns The findings.
 */
export function checkAddresses(files: ReadonlyMap<string, JsonObject>): Finding[] {
    const out: Finding[] = [];
    for (const [path, json] of files) {
        for (const [text, keys] of strings(json)) {
            if (ACTIVE_SCHEME.test(text))
                out.push(find("error", "studio.check.scheme", path, keys));
            else if (/^\s*http:\/\//i.test(text)) {
                out.push(find("warning", "studio.check.http", path, keys, maskUrl(text.trim())));
            } else if (/^\s*(?:https|wss):\/\//i.test(text) && KEY_QUERY.test(text)) {
                out.push(find("warning", "studio.check.key", path, keys, maskUrl(text.trim())));
            }
        }
    }
    return out;
}

/** The ids of the layers file — static layers and template instances — with their keys. */
function declaredLayers(layersFile: JsonObject): Array<[unknown, (string | number)[]]> {
    const out: Array<[unknown, (string | number)[]]> = [];
    asArray(layersFile["layers"]).forEach((layer, i) => {
        out.push([asObject(layer)["id"], ["layers", i, "id"]]);
    });
    asArray(layersFile["layerTemplates"]).forEach((tpl, t) => {
        asArray(asObject(tpl)["instances"]).forEach((inst, i) => {
            out.push([asObject(inst)["id"], ["layerTemplates", t, "instances", i, "id"]]);
        });
    });
    return out;
}

/**
 * Checks the layers file: each id valid and unique, each `configFile` present.
 *
 * @param files - The documents as they will be written, by path.
 * @returns The findings.
 */
export function checkLayers(files: ReadonlyMap<string, JsonObject>): Finding[] {
    const layersFile = files.get(LAYERS_FILE);
    if (!layersFile) return [];
    const out: Finding[] = [];
    const seen = new Set<string>();
    for (const [id, keys] of declaredLayers(layersFile)) {
        if (typeof id !== "string" || !isIdentifier(id)) {
            out.push(find("error", "studio.check.invalid-id", LAYERS_FILE, keys, String(id)));
        } else if (seen.has(id)) {
            out.push(find("error", "studio.check.duplicate-id", LAYERS_FILE, keys, id));
        } else seen.add(id);
    }
    asArray(layersFile["layers"]).forEach((layer, i) => {
        const file = asObject(layer)["configFile"];
        if (typeof file === "string" && !files.has(file)) {
            out.push(
                find(
                    "error",
                    "studio.check.missing",
                    LAYERS_FILE,
                    ["layers", i, "configFile"],
                    file
                )
            );
        }
    });
    return out;
}

/**
 * The source families a layer configuration declares at once. Armed vector tiles and a file are
 * one family: the map falls back to the file when the tiles cannot be used; disarmed tiles are
 * none.
 */
function sourceFamilies(config: JsonObject): number {
    const data = asObject(config["data"]);
    const families = [
        typeof config["plugin"] === "string" && config["plugin"] !== "",
        armedVectorTiles(data) || (typeof data["file"] === "string" && data["file"] !== ""),
        isJsonObject(data["ogcApi"]),
        typeof data["dataUrl"] === "string" && data["dataUrl"] !== "",
        isJsonObject(config["inlineData"]),
    ];
    return families.filter(Boolean).length;
}

/** A layer's file in one of its folders, unless the name is an address. */
function layerFile(layerId: string, folder: JsonValue | undefined, file: string): string | null {
    if (/^[a-z][a-z0-9+.-]*:/i.test(file) || file.startsWith("/")) return null;
    const dir = typeof folder === "string" && folder ? folder : null;
    return dir ? `${LAYERS_DIR}/${layerId}/${dir}/${file}` : `${LAYERS_DIR}/${layerId}/${file}`;
}

/**
 * Checks one layer configuration: one source family, its data file and style files present, the
 * plugins it needs named, and the attributes its styles name present in its data.
 *
 * @param layerId - The layer.
 * @param files - The documents as they will be written, by path.
 * @param assets - The data files, by path.
 * @returns The findings.
 */
export function checkLayer(
    layerId: string,
    files: ReadonlyMap<string, JsonObject>,
    assets: ReadonlyMap<string, DataAsset>
): Finding[] {
    const path = layerConfigPath(layerId);
    const config = files.get(path);
    if (!config) return [];
    const out: Finding[] = [];
    if (sourceFamilies(config) > 1)
        out.push(find("error", "studio.check.two-sources", path, ["data"]));
    const data = asObject(config["data"]);
    const dataName = typeof data["file"] === "string" ? data["file"] : null;
    const dataPath = dataName ? layerFile(layerId, data["directory"] ?? "data", dataName) : null;
    if (dataName?.startsWith("/"))
        out.push(find("warning", "studio.check.root-path", path, ["data", "file"], dataName));
    const fgb = flatgeobufPath(config);
    if (fgb && !assets.has(fgb)) {
        out.push(find("error", "studio.check.missing", path, ["data", "url"], fgb));
    }
    if (dataPath && !assets.has(dataPath))
        out.push(find("error", "studio.check.missing", path, ["data", "file"], dataPath));
    for (const plugin of pluginsRequiredBy(config)) {
        out.push(find("warning", "studio.check.plugin", path, undefined, plugin));
    }
    const styles = asObject(config["styles"]);
    const summary = dataPath ? readSummary(assets.get(dataPath)?.summary) : null;
    const known =
        summary && summary.fieldsOmitted === 0 ? new Set(summary.fields.map((f) => f.name)) : null;
    asArray(styles["available"]).forEach((entry, i) => {
        const file = asObject(entry)["file"];
        if (typeof file !== "string") return;
        const stylePath = layerFile(layerId, styles["directory"] ?? "styles", file);
        const style = stylePath ? files.get(stylePath) : undefined;
        if (stylePath && !style) {
            out.push(
                find(
                    "error",
                    "studio.check.missing",
                    path,
                    ["styles", "available", i, "file"],
                    stylePath
                )
            );
        } else if (style && stylePath && known)
            out.push(...checkStyleFields(stylePath, style, known));
    });
    return out;
}

/** The attributes a style's rules and label name that the data does not carry. */
function checkStyleFields(path: string, style: JsonObject, known: ReadonlySet<string>): Finding[] {
    const out: Finding[] = [];
    const absent = (field: JsonValue | undefined): field is string =>
        typeof field === "string" && !known.has(field.replace(/^properties\./, ""));
    const label = asObject(style["label"])["field"];
    if (absent(label))
        out.push(find("error", "studio.check.field", path, ["label", "field"], label));
    asArray(style["styleRules"]).forEach((rule, i) => {
        const field = asObject(asObject(rule)["when"])["field"];
        if (absent(field))
            out.push(
                find("error", "studio.check.field", path, ["styleRules", i, "when", "field"], field)
            );
    });
    return out;
}

/**
 * Checks the weight of the data: each heavy file, and a heavy total.
 *
 * @param assets - The data files.
 * @returns Warnings only — weight never blocks.
 */
export function checkWeight(assets: ReadonlyMap<string, DataAsset>): Finding[] {
    const out: Finding[] = [];
    let total = 0;
    for (const asset of assets.values()) {
        total += asset.size;
        if (asset.size > HEAVY_FILE_BYTES)
            out.push(
                find(
                    "warning",
                    "studio.check.heavy-file",
                    asset.path,
                    undefined,
                    String(asset.size)
                )
            );
    }
    if (total > HEAVY_PROFILE_BYTES)
        out.push(
            find("warning", "studio.check.heavy-profile", "profile.json", undefined, String(total))
        );
    return out;
}
