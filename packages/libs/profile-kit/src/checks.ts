/*!
 * @geoleaf/profile-kit — what validation checks beyond the schemas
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

import { type DataAsset, layerDataDir } from "./assets.js";
import { isOffGlobe, readPlace, readSummary, summarize } from "./inspect.js";
import { type JsonObject, type JsonValue, isJsonObject } from "./json.js";
import { MENU_FILE } from "./menu.js";
import { formatPointer } from "./json-pointer.js";
import {
    LAYERS_DIR,
    PROFILE_FILE,
    isIdentifier,
    layerConfigPath,
    moduleFilePath,
} from "./paths.js";
import {
    armedVectorTiles,
    declaredDataPath,
    flatgeobufPath,
    isOutsideProfile,
    pluginsRequiredBy,
} from "./source.js";
import { dataExtents, startMissesData } from "./start-view.js";
import { carriesKey, maskUrl } from "./url-policy.js";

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
const ACTIVE_SCHEME = /^(?:javascript|vbscript|data|file):/i;

/**
 * A text as the URL parser reads its scheme: leading control characters and spaces dropped, and
 * every tab and line break removed wherever it stands — `"java\tscript:"` is `javascript:` to a
 * browser, so it must be to this check.
 */
function asParsed(text: string): string {
    // eslint-disable-next-line no-control-regex -- the parser drops exactly these characters
    return text.replace(/[\t\n\r]/g, "").replace(/^[\u0000-\u0020]+/, "");
}

const LAYERS_FILE = "config/core/layers.json";

/** The longest name a finding carries, in code points: a key or an address can be crafted. */
const MAX_DETAIL = 256;

/**
 * The name a finding carries, read from the profile: control and invisible characters removed,
 * cut at {@link MAX_DETAIL} code points, a pair never split.
 */
function detailText(value: string): string {
    const clean = value
        .slice(0, MAX_DETAIL * 16)
        .replace(/[\p{Cc}\u2028\u2029]/gu, " ")
        .replace(/\uDB40[\uDC00-\uDC7F]/g, "")
        .replace(/[\p{Cf}\p{Cs}\p{Variation_Selector}]/gu, "");
    const points = Array.from(clean);
    return points.length > MAX_DETAIL ? `${points.slice(0, MAX_DETAIL - 1).join("")}…` : clean;
}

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
        ...(detail !== undefined ? { detail: detailText(detail) } : {}),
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
 * Checks the addresses written anywhere in the profile: an active scheme is an error; `http:` and
 * an access key — in the query, in a fragment written as one, in the path, or known by its form —
 * are warnings, the address shown masked.
 *
 * @param files - The documents as they will be written, by path.
 * @returns The findings.
 */
export function checkAddresses(files: ReadonlyMap<string, JsonObject>): Finding[] {
    const out: Finding[] = [];
    for (const [path, json] of files) {
        for (const [raw, keys] of strings(json)) {
            const text = asParsed(raw);
            if (ACTIVE_SCHEME.test(text))
                out.push(find("error", "studio.check.scheme", path, keys));
            else if (/^http:\/\//i.test(text)) {
                out.push(find("warning", "studio.check.http", path, keys, maskUrl(text.trim())));
            } else if (/^(?:https:|wss:)?\/\//i.test(text)) {
                // `//host/…` takes the page's scheme: it is judged as the address it becomes.
                const address = text.trim().replace(/^\/\//, "https://");
                if (carriesKey(address))
                    out.push(find("warning", "studio.check.key", path, keys, maskUrl(address)));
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

/** The functions a menu list gives a second place to. `seen` holds those already placed. */
function menuRepeats(
    items: JsonValue | undefined,
    keys: (string | number)[],
    seen: Set<string>
): Finding[] {
    return asArray(items).flatMap((item, i) => {
        const id = asObject(item)["function"];
        if (typeof id !== "string") return [];
        if (!seen.has(id)) {
            seen.add(id);
            return [];
        }
        const at = [...keys, i, "function"];
        return [find("warning", "studio.check.menu-duplicate", MENU_FILE, at, id)];
    });
}

/**
 * Checks what the menu schema cannot tell: a tab identifier used once, the start-up tab among the
 * tabs, and each function placed once — across the tabs and beside them, then in the bottom panel, then in the
 * settings. The map drops the second one and goes on: each finding is a warning.
 *
 * @param files - The documents as they will be written, by path.
 * @returns The findings.
 */
export function checkMenu(files: ReadonlyMap<string, JsonObject>): Finding[] {
    const menu = files.get(MENU_FILE);
    if (!menu) return [];
    const out: Finding[] = [];
    const tabs = new Set<unknown>();
    const placed = new Set<string>();
    asArray(menu["tabs"]).forEach((value, i) => {
        const tab = asObject(value);
        const id = tab["id"];
        if (typeof id === "string" && tabs.has(id)) {
            const at = ["tabs", i, "id"];
            out.push(find("warning", "studio.check.duplicate-id", MENU_FILE, at, id));
            return;
        }
        tabs.add(id);
        out.push(...menuRepeats(tab["items"], ["tabs", i, "items"], placed));
    });
    out.push(...menuRepeats(menu["main"], ["main"], placed));
    const start = menu["defaultTab"];
    if (typeof start === "string" && !tabs.has(start)) {
        out.push(find("warning", "studio.check.menu-default", MENU_FILE, ["defaultTab"], start));
    }
    for (const area of ["bottom", "settings"]) {
        out.push(...menuRepeats(menu[area], [area], new Set()));
    }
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
        isJsonObject(data["raster"]),
        typeof data["dataUrl"] === "string" && data["dataUrl"] !== "",
        isJsonObject(config["inlineData"]),
    ];
    return families.filter(Boolean).length;
}

/** A layer's style file in its folder, unless the name is an address. */
function styleFile(layerId: string, folder: JsonValue | undefined, file: string): string | null {
    if (isOutsideProfile(file)) return null;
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
    const dataPath = declaredDataPath(layerId, data);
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
    out.push(...checkTitleField(path, config));
    const styles = asObject(config["styles"]);
    const summary = dataPath ? readSummary(assets.get(dataPath)?.summary) : null;
    // An empty file says nothing of the fields: a plugin fills some layers at run time.
    // The fields a join adds at load time are the layer's too: a style may class on them.
    const joined = Object.keys(asObject(asObject(config["join"])["fields"]));
    const counted = spatialJoinFields(layerId, files);
    // The value of the date shown goes by a name of its own, which no feature carries at first.
    const dated = asObject(config["time"])["as"];
    const known =
        summary && summary.count > 0 && summary.fieldsOmitted === 0
            ? new Set([
                  ...summary.fields.map((f) => f.name),
                  ...joined,
                  ...counted,
                  String(dated ?? ""),
              ])
            : null;
    asArray(styles["available"]).forEach((entry, i) => {
        const file = asObject(entry)["file"];
        if (typeof file !== "string") return;
        const stylePath = styleFile(layerId, styles["directory"] ?? "styles", file);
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

/**
 * The fields the spatial-join plugin writes on a layer: the `as` of every aggregate of a join
 * whose `contours` is that layer, unless the plugin is switched off. The data file never carries
 * them — they are computed once both layers are loaded.
 */
function spatialJoinFields(layerId: string, files: ReadonlyMap<string, JsonObject>): string[] {
    const block = files.get(moduleFilePath("spatial-join"));
    if (!block || block["enabled"] === false) return [];
    return asArray(block["joins"]).flatMap((join) => {
        const declared = asObject(join);
        if (declared["contours"] !== layerId) return [];
        return asArray(declared["aggregates"])
            .map((spec) => asObject(spec)["as"])
            .filter((name): name is string => typeof name === "string" && name !== "");
    });
}

/**
 * The title of an entity's card is a declared field: `attributes.titleField` names one of
 * `attributes.fields[]` by its `field`, or the card opens without a title.
 */
function checkTitleField(path: string, config: JsonObject): Finding[] {
    const attributes = asObject(config["attributes"]);
    const title = attributes["titleField"];
    if (typeof title !== "string" || !title) return [];
    const bare = (f: string): string => f.replace(/^properties\./, "");
    const declared = asArray(attributes["fields"]).some((entry) => {
        const field = asObject(entry)["field"];
        return typeof field === "string" && bare(field) === bare(title);
    });
    return declared
        ? []
        : [find("warning", "studio.check.title-field", path, ["attributes", "titleField"], title)];
}

/** The attributes a style's rules, label and classes name that the data does not carry. */
function checkStyleFields(path: string, style: JsonObject, known: ReadonlySet<string>): Finding[] {
    const out: Finding[] = [];
    const absent = (field: JsonValue | undefined): field is string =>
        typeof field === "string" && !known.has(field.replace(/^properties\./, ""));
    const label = asObject(style["label"])["field"];
    if (absent(label))
        out.push(find("error", "studio.check.field", path, ["label", "field"], label));
    const classed = asObject(style["classes"])["field"];
    if (absent(classed))
        out.push(find("error", "studio.check.field", path, ["classes", "field"], classed));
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
 * Warns when the map starts on an extent that shows none of the data — a new profile starts where
 * the host was looking, and data imported afterwards may lie elsewhere.
 *
 * @param files - The documents as they will be written, by path.
 * @param assets - The data files.
 * @returns A warning on `map.bounds`, or nothing.
 */
export function checkStartView(
    files: ReadonlyMap<string, JsonObject>,
    assets: ReadonlyMap<string, DataAsset>
): Finding[] {
    const profile = files.get(PROFILE_FILE);
    if (!profile || !startMissesData(profile, dataExtents(assets.values()))) return [];
    return [find("warning", "studio.check.start-view", PROFILE_FILE, ["map", "bounds"])];
}

/**
 * Checks that the data is in longitudes and latitudes. The map converts no coordinates: data in a
 * projected system draws nothing, and a view made of its extent stops the map from starting.
 *
 * @param layers - The layer identifiers.
 * @param files - The documents as they will be written, by path.
 * @param assets - The data files, by path.
 * @returns One error per layer whose data leaves the globe, on the key that holds it. Its detail
 *   gives the coordinate system the file names, or its south-west corner when it names none.
 */
export function checkExtents(
    layers: readonly string[],
    files: ReadonlyMap<string, JsonObject>,
    assets: ReadonlyMap<string, DataAsset>
): Finding[] {
    const out: Finding[] = [];
    for (const id of layers) {
        const path = layerConfigPath(id);
        const config = files.get(path);
        if (!config) continue;
        const inline = config["inlineData"];
        const folder = `${layerDataDir(id)}/`;
        const read: Array<[(string | number)[], JsonObject | undefined]> = [...assets.values()]
            .filter((asset) => asset.path.startsWith(folder))
            .map((asset) => [["data", "file"], asset.summary]);
        if (isJsonObject(inline)) read.push([["inlineData"], summarize(inline)]);
        for (const [keys, stored] of read) {
            const { bbox, crs } = readPlace(stored);
            if (!bbox || !isOffGlobe(bbox)) continue;
            const corner = `${Math.round(bbox[0])}, ${Math.round(bbox[1])}`;
            out.push(find("error", "studio.check.projected", path, keys, crs ?? corner));
        }
    }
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
