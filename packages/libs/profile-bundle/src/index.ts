/*!
 * @geoleaf/profile-bundle — assembles the bundle of a modular profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A modular profile spreads its configuration over a dozen JSON files (`Files.*`, the layer
 * configurations, their style documents). The bundle gathers them into one document, so the
 * application loads the profile in one request instead of the cascade.
 *
 * This package holds the ASSEMBLY only, and it is pure: it is handed a reader and never touches
 * a file system, a network or a DOM. The deploy script wraps it with `fs`; the studio wraps it
 * with the files of a draft. One assembly, so a profile compiled in a browser and one compiled at
 * deploy time are the same document.
 *
 * Determinism is built in rather than checked: the key order of the bundle is fixed below, and
 * both levels of the style documents are sorted, so the same sources give the same bytes on any
 * machine (`JSON.stringify(bundle, null, 2)` on the caller's side).
 */

/** A JSON object as read from a profile file. */
export type JsonRecord = Record<string, unknown>;

/**
 * Reads a file of the profile and returns its parsed JSON — `null` or `undefined` when the file
 * is absent or unreadable.
 *
 * The path is relative to the profile root, as the profile writes it: `config/core/<name>.json`
 * from a `Files.*` entry, a layer's `configFile`, or `layers/<id>/<styles directory>/<file>` for
 * a style document. It is passed as written, not normalized: a `./` or a doubled `/` reaches the
 * reader, whose own path resolution decides.
 */
export type ProfileFileReader = (relativePath: string) => unknown;

/** The format version of the bundle, which the core's loader compares on read (warning only). */
export const BUNDLE_VERSION = "1.0";

/** The name the deploy script gives the bundle, next to `profile.json`. */
export const BUNDLE_FILENAME = "profile-bundle.json";

/** The bundle of a modular profile: each section is present only when its source was read. */
export interface ProfileBundle {
    readonly _bundleVersion: string;
    readonly _profileId: string;
    readonly themes?: unknown;
    readonly basemaps?: unknown;
    readonly ui?: unknown;
    readonly menu?: unknown;
    readonly features?: unknown;
    readonly mapping?: unknown;
    /** `{ moduleId: config }`, from `Files.modules`. */
    readonly modules?: JsonRecord;
    /** The layers file as read: `layers` and `layerTemplates`. */
    readonly layersFile?: unknown;
    /** `{ layerId: config }`, for the layers that carry a `configFile`. */
    readonly layerConfigs?: JsonRecord;
    /** `{ layerId: { styleId: document } }`, static layers and template instances, both levels sorted. */
    readonly layerStyleDocuments?: JsonRecord;
}

/** The bundle while it is being assembled. */
type MutableBundle = { -readonly [K in keyof ProfileBundle]: ProfileBundle[K] };

/** A layer of the layers file that points to its own configuration file. */
interface StaticLayer {
    readonly id: string;
    readonly configFile: string;
}

/** The section files of `Files.*`, in the order the bundle writes them. */
const SECTIONS = [
    ["themes", "themesFile"],
    ["basemaps", "basemapsFile"],
    ["ui", "uiFile"],
    ["menu", "menuFile"],
    ["features", "featuresFile"],
    ["mapping", "mappingFile"],
] as const;

/**
 * Keys that would touch a prototype if written with `x[k] = …` — the core's blocklist. A key read
 * from a profile never becomes a property here: the sections are gathered in a `Map` and become an
 * object through `Object.fromEntries`, which defines own properties and never calls a setter, and
 * these keys are left out on the way, so the bundle cannot carry one either.
 */
const UNSAFE_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);

/** An object from gathered entries, in their order, without the keys of {@link UNSAFE_KEYS}. */
function recordOf(entries: Iterable<readonly [string, unknown]>): JsonRecord {
    return Object.fromEntries([...entries].filter(([key]) => !UNSAFE_KEYS.has(key)));
}

function isRecord(value: unknown): value is JsonRecord {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Tells whether a profile uses the modular layout — a `Files` object, or a `version` of 1.2 or
 * later — the same test the core's loader applies.
 *
 * @param profile - The parsed `profile.json`.
 * @returns `true` when the profile is modular, hence bundlable.
 * @example
 * isModularProfile({ Files: { themesFile: "config/core/themes.json" } }); // true
 * isModularProfile({ version: "1.1" }); // false
 */
export function isModularProfile(profile: JsonRecord): boolean {
    if (profile["Files"] && typeof profile["Files"] === "object") return true;
    const version = profile["version"];
    if (!version) return false;
    const m = String(version).match(/^(\d+)\.(\d+)/);
    if (!m) return false;
    const major = parseInt(m[1] ?? "0", 10);
    const minor = parseInt(m[2] ?? "0", 10);
    return major > 1 || (major === 1 && minor >= 2);
}

function filesOf(profile: JsonRecord): JsonRecord {
    const files = profile["Files"];
    return isRecord(files) ? files : {};
}

/** Reads the configuration of every module declared in `Files.modules`; `null` when none is read. */
function readModules(files: JsonRecord, read: ProfileFileReader): JsonRecord | null {
    const declared = files["modules"];
    if (!isRecord(declared)) return null;
    const bag = new Map<string, unknown>();
    for (const [moduleId, filePath] of Object.entries(declared)) {
        if (typeof filePath !== "string" || !filePath) continue;
        const config = read(filePath);
        if (config != null) bag.set(moduleId, config);
    }
    const modules = recordOf(bag);
    return Object.keys(modules).length > 0 ? modules : null;
}

/** The layers of the layers file that carry a `configFile` — template instances never do. */
function staticLayersOf(layersFile: unknown): StaticLayer[] {
    if (!isRecord(layersFile) || !Array.isArray(layersFile["layers"])) return [];
    return layersFile["layers"].filter(
        (l): l is StaticLayer => isRecord(l) && typeof l["configFile"] === "string"
    );
}

function readLayerConfigs(layers: readonly StaticLayer[], read: ProfileFileReader): JsonRecord {
    const out = new Map<string, unknown>();
    for (const layer of layers) {
        const config = read(layer.configFile);
        if (config != null) out.set(layer.id, config);
    }
    return recordOf(out);
}

function sortedRecord(bag: ReadonlyMap<string, unknown>): JsonRecord {
    return recordOf([...bag].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/**
 * The style files a layer's `styles` block can request, by style id: `available` first, then
 * `default` when it names another file.
 */
function wantedStyles(styles: JsonRecord): Map<string, string> {
    const wanted = new Map<string, string>();
    const available = Array.isArray(styles["available"]) ? styles["available"] : [];
    for (const entry of available) {
        if (!isRecord(entry) || typeof entry["file"] !== "string") continue;
        const file = entry["file"];
        const id = typeof entry["id"] === "string" ? entry["id"] : file.replace(/\.json$/, "");
        wanted.set(id, file);
    }
    const fallback = styles["default"];
    if (typeof fallback === "string" && ![...wanted.values()].includes(fallback)) {
        wanted.set(fallback.replace(/\.json$/, ""), fallback);
    }
    return wanted;
}

/** Reads the style documents of one layer; `null` when none is read. */
function readLayerStyles(
    layerId: unknown,
    styles: unknown,
    read: ProfileFileReader
): JsonRecord | null {
    if (typeof layerId !== "string" || !layerId || !isRecord(styles)) return null;
    const dir = typeof styles["directory"] === "string" ? styles["directory"] : "styles";
    const bag = new Map<string, unknown>();
    for (const [styleId, file] of wantedStyles(styles)) {
        const doc = read(`layers/${layerId}/${dir}/${file}`);
        if (doc != null) bag.set(styleId, doc);
    }
    const sorted = sortedRecord(bag);
    return Object.keys(sorted).length > 0 ? sorted : null;
}

/**
 * Reads every style document the layers can request — static layers AND template instances,
 * which carry no `configFile` and inherit the `styles` block of their template.
 */
function readStyleDocuments(
    layers: readonly StaticLayer[],
    layersFile: unknown,
    layerConfigs: JsonRecord,
    read: ProfileFileReader
): JsonRecord {
    const out = new Map<string, unknown>();
    const add = (layerId: unknown, styles: unknown): void => {
        const bag = readLayerStyles(layerId, styles, read);
        if (bag && typeof layerId === "string") out.set(layerId, bag);
    };
    for (const layer of layers) {
        const config = Object.hasOwn(layerConfigs, layer.id) ? layerConfigs[layer.id] : undefined;
        add(layer.id, isRecord(config) ? config["styles"] : undefined);
    }
    const templates =
        isRecord(layersFile) && Array.isArray(layersFile["layerTemplates"])
            ? layersFile["layerTemplates"]
            : [];
    for (const tpl of templates) {
        if (!isRecord(tpl)) continue;
        const template = tpl["template"];
        const styles = isRecord(template) ? template["styles"] : undefined;
        const instances = Array.isArray(tpl["instances"]) ? tpl["instances"] : [];
        for (const inst of instances) add(isRecord(inst) ? inst["id"] : undefined, styles);
    }
    return sortedRecord(out);
}

/**
 * Assembles the bundle of a modular profile from its source files.
 *
 * Each section is read through `read` and written only when something was read: a file the
 * profile declares but the reader cannot give is left out, silently — the core's loader names
 * such a gap when it consumes the bundle. Data files (GeoJSON, FlatGeobuf, icons) are never part
 * of a bundle.
 *
 * @param profile - The parsed `profile.json`.
 * @param profileId - The profile identifier, written as `_profileId`.
 * @param read - Gives the parsed JSON of a file of the profile, by its profile-relative path.
 * @returns The bundle, or `null` when the profile is not modular.
 * @example
 * const files = { "config/core/themes.json": { themes: [] } };
 * assembleBundle({ Files: { themesFile: "config/core/themes.json" } }, "demo", (p) => files[p]);
 * // { _bundleVersion: "1.0", _profileId: "demo", themes: { themes: [] } }
 */
export function assembleBundle(
    profile: JsonRecord,
    profileId: string,
    read: ProfileFileReader
): ProfileBundle | null {
    if (!isModularProfile(profile)) return null;
    const files = filesOf(profile);
    // Key order is part of the output: the bundle is serialized as built.
    const bundle: MutableBundle = { _bundleVersion: BUNDLE_VERSION, _profileId: profileId };
    for (const [key, fileKey] of SECTIONS) {
        const fileName = files[fileKey];
        const section = typeof fileName === "string" && fileName ? read(fileName) : null;
        if (section) bundle[key] = section;
    }
    const modules = readModules(files, read);
    if (modules) bundle.modules = modules;
    const layersName = files["layersFile"];
    const layersFile = typeof layersName === "string" && layersName ? read(layersName) : null;
    const layers = layersFile ? staticLayersOf(layersFile) : [];
    const layerConfigs = readLayerConfigs(layers, read);
    if (layersFile) bundle.layersFile = layersFile;
    if (Object.keys(layerConfigs).length > 0) bundle.layerConfigs = layerConfigs;
    // `layerStyleDocuments`, never `layerStyles`: the offline subsystem of the core already uses
    // that name for a layer's SELECTED style id — two shapes under one name in one subsystem.
    const styleDocuments = readStyleDocuments(layers, layersFile, layerConfigs, read);
    if (Object.keys(styleDocuments).length > 0) bundle.layerStyleDocuments = styleDocuments;
    return bundle;
}
