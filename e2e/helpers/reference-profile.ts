// The reference profile of the suite: named ONCE, here, and asked for what it can do.
//
// 🛑 A SPEC NEVER WRITES A PROFILE NAME, A LAYER ID, A THEME ID OR A COORDINATE OF THE PROFILE.
// It asks this module for "an editable point layer", "a layer read live", "a theme that shows
// this layer", and reads the values it expects — a title, a count, a position — from the
// profile's own files. The day the reference profile changes, or one of its layers is renamed,
// the constant below moves and the specs follow; the day it loses a capability a spec relies
// on, the finder throws and NAMES the capability, instead of a selector timing out on a layer
// that is no longer there.
//
// The gate `scripts/check-js-test-debt.cjs` (rule JTD-05) refuses a literal of the profile in a
// `.spec.ts`: this file is the only one allowed to carry them.
//
// ## What is read, and from where
//
// Everything comes from `profiles/<id>/` ON DISK, Node-side, at the first call — the source the
// deploy is built from. A spec that needs what the page actually received (a binding the build
// strips, a rewritten bundle) reads the page, not this module.
//
// ⚠️ THE EXPECTED VALUE MUST NOT COME FROM WHAT THE TEST EXERCISES. Reading a feature's title
// from the profile's data file and expecting it in the popup is sound: the file is the input,
// the popup the output. Reading the number of legend rows from the page and expecting that same
// number in the page proves nothing.
//
// ⚠️ ERASABLE SYNTAX ONLY (no `enum`, no parameter property, no `namespace`): this module may
// be loaded by plain Node, which strips types and compiles nothing.

import fs from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * The profile the suite boots and reads. THE one place where it is named.
 *
 * A bench, not a demonstration: one layer of every kind, compiled beside the variants and
 * absent from every deliverable, so that editing a demonstration profile cannot break a spec.
 *
 * Deterministic on purpose: a red must replay as it was, so the profile is never drawn at
 * random. That the behaviour is generic is proven elsewhere, by the specs that loop over
 * `deliverableProfiles()`.
 */
export const REFERENCE_PROFILE = "_banc";

/** A coordinate pair, `[longitude, latitude]`. */
export type LngLat = [number, number];

/** A layer's entry in a theme. */
export interface ThemeLayer {
    id: string;
    visible?: boolean;
    style?: string;
}

/** A theme of the profile, primary or secondary. */
export interface ProfileTheme {
    id: string;
    label: string;
    type?: "primary" | "secondary";
    layers: ThemeLayer[];
    view?: {
        bounds?: [[number, number], [number, number]];
        center?: [number, number];
        zoom?: number;
    };
    [key: string]: unknown;
}

/** One declared attribute of a layer. */
export interface LayerField {
    field: string;
    label?: string;
    primitive?: string;
    widget?: string;
    options?: Record<string, unknown>;
    display?: { surfaces?: string[]; presentation?: Record<string, unknown> };
    edit?: Record<string, unknown>;
}

/** A layer's configuration file, reduced to the members the suite reads. */
export interface LayerConfig {
    id: string;
    label?: string;
    geometry?: string;
    geometryType?: string;
    plugin?: string;
    zIndex?: number;
    interactiveShape?: boolean;
    edition?: { create?: boolean; update?: boolean; delete?: boolean };
    editableGeometryTypes?: string[];
    write?: {
        enabled?: boolean;
        endpoint?: string;
        dialect?: string;
        auth?: string;
        geometryProperty?: string;
        properties?: string[];
    };
    offline?: { enabled?: boolean; maxFeatures?: number; source?: { url?: string } };
    clustering?: { enabled?: boolean; [key: string]: unknown };
    data?: {
        directory?: string;
        file?: string;
        url?: string;
        mapping?: string;
        itemsPath?: string;
        licence?: string;
        attribution?: string;
        realtime?: {
            enabled?: boolean;
            url?: string;
            fallbackUrl?: string;
            idField?: string;
            updateMode?: string;
        };
        vectorTiles?: { enabled?: boolean; tilesUrl?: string; layerName?: string };
        raster?: Record<string, unknown>;
        [key: string]: unknown;
    };
    styles?: {
        directory?: string;
        default?: string;
        available?: { id: string; label?: string; file: string }[];
    };
    attributes?: { titleField?: string; fields?: LayerField[] };
    table?: { enabled?: boolean; columns?: { field: string; label?: string }[] };
    join?: Record<string, unknown>;
    searchable?: { fields?: string[] };
    [key: string]: unknown;
}

/** A GeoJSON geometry, as the profile's data files carry it. */
export interface Geometry {
    type: "Point" | "MultiPoint" | "LineString" | "MultiLineString" | "Polygon" | "MultiPolygon";
    coordinates: unknown;
}

/** A GeoJSON feature of a layer's data file. */
export interface ProfileFeature {
    type: "Feature";
    id?: string | number;
    geometry: Geometry;
    properties: Record<string, unknown>;
}

/** A basemap of the profile. */
export interface ProfileBasemap {
    id: string;
    label?: string;
    url?: string;
    style?: string;
    type?: string;
    defaultBasemap?: boolean;
    offline?: boolean;
    terrain?: Record<string, unknown>;
    [key: string]: unknown;
}

/** The three geometry families a layer declares. */
export type GeometryFamily = "point" | "polyline" | "polygon";

/** What a spec may ask of a layer. Every member given must hold. */
export interface LayerNeed {
    /** The geometry family the layer declares. */
    geometry?: GeometryFamily;
    /** `edition.create` or `edition.update` is granted. */
    editable?: boolean;
    /** The layer declares a live source (`data.realtime.enabled`). */
    live?: boolean;
    /** The layer clusters its points. */
    clustered?: boolean;
    /** The layer declares a device-first read (`offline.enabled`). */
    offline?: boolean;
    /** The layer feeds the table. */
    table?: boolean;
    /** The layer is drawn by this format plugin (`"flatgeobuf"`, `"cog"`…). */
    plugin?: string;
    /** The layer is drawn from vector tiles. */
    vectorTiles?: boolean;
    /** The layer reads a local data FILE this module can load (`layerFeatures`). */
    localFile?: boolean;
    /** The layer's rows go through a `mapping`. */
    mapped?: boolean;
    /** The layer declares a table join. */
    joined?: boolean;
    /** The default theme shows the layer: it is on the map right after the boot. */
    atBoot?: boolean;
    /** The layer declares a title field. */
    titled?: boolean;
    /** Any further condition, on the configuration itself. */
    where?: (layer: LayerConfig) => boolean;
}

const ROOT = new URL(`../../profiles/${REFERENCE_PROFILE}/`, import.meta.url);

/**
 * Reads a JSON file of the reference profile.
 *
 * @param relative - Path from the profile's directory.
 * @returns The parsed document.
 */
function readJson(relative: string): unknown {
    return JSON.parse(fs.readFileSync(new URL(relative, ROOT), "utf-8"));
}

/** Whether `value` is a plain object. */
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface Loaded {
    profile: Record<string, unknown>;
    themes: ProfileTheme[];
    defaultTheme: string;
    layers: LayerConfig[];
    basemaps: ProfileBasemap[];
}

let cache: Loaded | undefined;

/** Loads the profile's core files once. */
function load(): Loaded {
    if (cache) return cache;
    const profile = readJson("profile.json");
    if (!isRecord(profile)) throw new Error(`reference-profile: profile.json illisible`);
    const themesDoc = readJson("config/core/themes.json") as {
        defaultTheme: string;
        themes: ProfileTheme[];
    };
    const layersDoc = readJson("config/core/layers.json") as {
        layers: { id: string; configFile: string }[];
    };
    const basemapsDoc = readJson("config/core/basemaps.json") as {
        basemaps: Record<string, ProfileBasemap>;
    };
    const layers = layersDoc.layers.map((entry) => readJson(entry.configFile) as LayerConfig);
    cache = {
        profile,
        themes: themesDoc.themes,
        defaultTheme: themesDoc.defaultTheme,
        layers,
        basemaps: Object.values(basemapsDoc.basemaps),
    };
    return cache;
}

/**
 * The geometry family a layer declares, or `null` when it has none (raster, live feed).
 *
 * An image layer may declare one for its legend's swatches: it holds no feature all the same.
 */
export function geometryOf(layer: LayerConfig): GeometryFamily | null {
    if (layer.plugin === "cog") return null;
    const declared = String(layer.geometry ?? layer.geometryType ?? "").toLowerCase();
    if (declared === "point") return "point";
    if (declared === "polyline" || declared === "line" || declared === "linestring") {
        return "polyline";
    }
    if (declared === "polygon") return "polygon";
    return null;
}

/** Every layer the profile declares, in the order of its layers file. */
export function layers(): LayerConfig[] {
    return load().layers;
}

/** Every theme of the profile, primary and secondary, in declaration order. */
export function themes(): ProfileTheme[] {
    return load().themes;
}

/** The theme the profile opens on. */
export function defaultTheme(): ProfileTheme {
    const { themes: all, defaultTheme: id } = load();
    const theme = all.find((t) => t.id === id);
    if (!theme) throw new Error(`reference-profile: le thème par défaut « ${id} » n'existe pas`);
    return theme;
}

/** Ids of the layers a theme shows. */
export function visibleLayerIds(theme: ProfileTheme): string[] {
    return theme.layers.filter((l) => l.visible !== false).map((l) => l.id);
}

/**
 * A layer by its id — for a value that CAME from this module or from the page, never for a
 * literal: the gate refuses a layer id written in a spec.
 *
 * @throws When the profile declares no such layer.
 */
export function layerById(id: string): LayerConfig {
    const layer = load().layers.find((l) => l.id === id);
    if (!layer) throw new Error(`reference-profile: aucune couche « ${id} » au profil`);
    return layer;
}

/** Whether a layer meets a need. */
function meets(layer: LayerConfig, need: LayerNeed): boolean {
    const data = layer.data ?? {};
    const checks: [unknown, boolean][] = [
        [need.geometry, geometryOf(layer) === need.geometry],
        [
            need.editable,
            (layer.edition?.create ?? layer.edition?.update ?? false) === need.editable,
        ],
        [need.live, (data.realtime?.enabled === true) === need.live],
        [need.clustered, (layer.clustering?.enabled === true) === need.clustered],
        [need.offline, (layer.offline?.enabled === true) === need.offline],
        [need.table, (layer.table?.enabled === true) === need.table],
        [need.plugin, layer.plugin === need.plugin],
        [need.vectorTiles, (data.vectorTiles?.enabled === true) === need.vectorTiles],
        [
            need.localFile,
            (typeof data.file === "string" && !data.mapping && /\.(geo)?json$/.test(data.file)) ===
                need.localFile,
        ],
        [need.mapped, (typeof data.mapping === "string") === need.mapped],
        [need.joined, isRecord(layer.join) === need.joined],
        [need.atBoot, visibleLayerIds(defaultTheme()).includes(layer.id) === need.atBoot],
        [need.titled, (typeof layer.attributes?.titleField === "string") === need.titled],
    ];
    for (const [asked, holds] of checks) {
        if (asked !== undefined && !holds) return false;
    }
    return need.where ? need.where(layer) : true;
}

/** Every layer that meets a need, in declaration order. */
export function layersWith(need: LayerNeed): LayerConfig[] {
    return load().layers.filter((layer) => meets(layer, need));
}

/**
 * The first layer that meets a need.
 *
 * @param need - What the spec requires of the layer.
 * @param what - The need in words, for the failure message.
 * @throws When no layer meets it: the PROFILE is to be completed, not the spec bent.
 * @example
 * const layer = layerWith({ geometry: "point", editable: true }, "une couche de points modifiable");
 */
export function layerWith(need: LayerNeed, what: string): LayerConfig {
    const found = layersWith(need)[0];
    if (!found) {
        throw new Error(
            `reference-profile: le profil de référence « ${REFERENCE_PROFILE} » n'a pas ${what} ` +
                `(${JSON.stringify(need, (_k, v) => (typeof v === "function" ? "<where>" : v))}). ` +
                `Compléter le profil, ou demander autre chose.`
        );
    }
    return found;
}

/**
 * A theme that shows every given layer — the default theme when it does, else the first one.
 *
 * @param layerIds - Layers the theme must show.
 * @throws When no theme shows them together.
 */
export function themeShowing(...layerIds: string[]): ProfileTheme {
    const shows = (theme: ProfileTheme): boolean => {
        const visible = visibleLayerIds(theme);
        return layerIds.every((id) => visible.includes(id));
    };
    const byDefault = defaultTheme();
    if (shows(byDefault)) return byDefault;
    const found = load().themes.find(shows);
    if (!found) {
        throw new Error(
            `reference-profile: aucun thème de « ${REFERENCE_PROFILE} » ne montre ensemble ` +
                layerIds.join(", ")
        );
    }
    return found;
}

/** A theme other than the default one, of the given type when asked. */
export function otherTheme(type?: "primary" | "secondary"): ProfileTheme {
    const { themes: all, defaultTheme: id } = load();
    const found = all.find((t) => t.id !== id && (type === undefined || t.type === type));
    if (!found) throw new Error(`reference-profile: pas d'autre thème ${type ?? ""} au profil`);
    return found;
}

/**
 * Two themes other than the default one, in declaration order — for a spec that needs three
 * distinct themes with the one the profile starts on.
 *
 * @throws When the profile has fewer than three themes.
 */
export function twoOtherThemes(): [ProfileTheme, ProfileTheme] {
    const { themes: all, defaultTheme: id } = load();
    const [first, second] = all.filter((t) => t.id !== id);
    if (!first || !second) {
        throw new Error("reference-profile: le profil de référence a moins de trois thèmes");
    }
    return [first, second];
}

/** The name of a layer's title property (`properties.<name>` without its prefix). */
export function titleProperty(layer: LayerConfig): string {
    const field = layer.attributes?.titleField;
    if (!field) throw new Error(`reference-profile: « ${layer.id} » ne déclare pas de titre`);
    return field.replace(/^properties\./, "");
}

/** Name of a declared attribute without its `properties.` prefix. */
export function propertyName(field: LayerField): string {
    return field.field.replace(/^properties\./, "");
}

/** The fields of a layer the editor captures (those that declare `edit`). */
export function editedFields(layer: LayerConfig): LayerField[] {
    return (layer.attributes?.fields ?? []).filter((f) => f.edit !== undefined);
}

/**
 * The features of a layer's local data file.
 *
 * @throws When the layer reads no local GeoJSON file (remote source, mapping, tiles): ask for
 *   `localFile: true` to get one that does.
 */
export function layerFeatures(layer: LayerConfig): ProfileFeature[] {
    const file = layer.data?.file;
    if (typeof file !== "string" || layer.data?.mapping) {
        throw new Error(`reference-profile: « ${layer.id} » ne lit pas de fichier GeoJSON local`);
    }
    const doc = readJson(layerDataFile(layer)) as { features?: ProfileFeature[] };
    if (!Array.isArray(doc.features) || doc.features.length === 0) {
        throw new Error(`reference-profile: le fichier de « ${layer.id} » ne porte aucune entité`);
    }
    return doc.features;
}

/** Path of a layer's data file from the profile's directory. */
function layerDataFile(layer: LayerConfig): string {
    const { directory = "data", file = "" } = layer.data ?? {};
    // A shared file: the core reads `../` from the profile's directory, not from the layer's.
    if (directory.startsWith("../")) return `${directory.slice(3)}/${file}`;
    return `layers/${layer.id}/${directory}/${file}`;
}

/**
 * The title of a feature, as the layer's title field gives it.
 *
 * @throws When the feature carries no text there.
 */
export function titleOf(layer: LayerConfig, feature: ProfileFeature): string {
    const value = feature.properties[titleProperty(layer)];
    if (typeof value !== "string" || value === "") {
        throw new Error(`reference-profile: entité sans titre dans « ${layer.id} »`);
    }
    return value;
}

/** Whether `value` is a `[lng, lat]` pair. */
function isLngLat(value: unknown): value is LngLat {
    return (
        Array.isArray(value) &&
        value.length >= 2 &&
        typeof value[0] === "number" &&
        typeof value[1] === "number"
    );
}

/**
 * One position ON a feature: the point itself, the first vertex of a line, the first vertex of
 * a polygon's outer ring. Where to aim a click at a point or a vertex; not a centroid.
 */
export function anchorOf(feature: ProfileFeature): LngLat {
    let node: unknown = feature.geometry.coordinates;
    while (Array.isArray(node) && !isLngLat(node)) node = node[0];
    if (!isLngLat(node)) throw new Error("reference-profile: géométrie sans coordonnées");
    return [node[0], node[1]];
}

/** The profile's extent, `[[south, west], [north, east]]`, as `profile.json` declares it. */
export function profileBounds(): [[number, number], [number, number]] {
    const map = load().profile["map"];
    const bounds = isRecord(map) ? map["bounds"] : undefined;
    if (!Array.isArray(bounds) || bounds.length !== 2) {
        throw new Error("reference-profile: profile.json ne déclare pas d'emprise");
    }
    return bounds as [[number, number], [number, number]];
}

/**
 * A position inside the profile's extent, by its fractions of the extent's width and height:
 * `(0.5, 0.5)` is its centre. For a spec that needs "somewhere in the profile", away from any
 * feature it would otherwise have to name.
 *
 * @param fx - Fraction of the width, from the west edge (0) to the east edge (1).
 * @param fy - Fraction of the height, from the south edge (0) to the north edge (1).
 */
export function positionInExtent(fx: number, fy: number): { lat: number; lng: number } {
    const [[south, west], [north, east]] = profileBounds();
    return { lat: south + (north - south) * fy, lng: west + (east - west) * fx };
}

/**
 * The zoom the profile caps its FIRST framing at (`map.initialMaxZoom`), or `null` when it
 * declares none. A theme view fitted at boot is not closer than this.
 */
export function initialMaxZoom(): number | null {
    const map = load().profile["map"];
    const cap = isRecord(map) ? map["initialMaxZoom"] : undefined;
    return typeof cap === "number" ? cap : null;
}

/** The basemaps of the profile. */
export function basemaps(): ProfileBasemap[] {
    return load().basemaps;
}

/** The basemap the profile opens on. */
export function defaultBasemap(): ProfileBasemap {
    const found = load().basemaps.find((b) => b.defaultBasemap === true) ?? load().basemaps[0];
    if (!found) throw new Error("reference-profile: le profil ne déclare aucun fond");
    return found;
}

/**
 * A module's configuration file (`config/plugins/<name>.json`), as the profile declares it.
 *
 * @throws When `profile.json` names no file for the module.
 */
export function moduleConfig(name: string): Record<string, unknown> {
    const files = load().profile["Files"];
    const modules = isRecord(files) ? files["modules"] : undefined;
    const file = isRecord(modules) ? modules[name] : undefined;
    if (typeof file !== "string") {
        throw new Error(`reference-profile: le profil ne déclare pas le module « ${name} »`);
    }
    const doc = readJson(file);
    if (!isRecord(doc)) throw new Error(`reference-profile: ${file} illisible`);
    return doc;
}

/** Whether the profile declares a module. */
export function hasModule(name: string): boolean {
    const files = load().profile["Files"];
    const modules = isRecord(files) ? files["modules"] : undefined;
    return isRecord(modules) && typeof modules[name] === "string";
}

/**
 * A deliverable profile other than the reference one — for a spec whose subject is the switch
 * from one profile to another, never what either draws.
 *
 * The filter is the one of `helpers/profiles.js` and of `scripts/build-deploy.cjs`: no
 * `schemas/`, no `_`-prefixed directory.
 *
 * @throws When the reference profile is the only deliverable one.
 */
export function otherDeliverableProfile(): string {
    const found = fs
        .readdirSync(new URL("../", ROOT), { withFileTypes: true })
        .filter((e) => e.isDirectory() && e.name !== "schemas" && !e.name.startsWith("_"))
        .map((e) => e.name)
        .sort()
        .find((name) => name !== REFERENCE_PROFILE);
    if (!found) throw new Error("reference-profile: aucun autre profil livrable sur le disque");
    return found;
}

// ── What the deploy serves ──────────────────────────────────────────────────────────────────

/** Root-relative URL path of the profile's directory in a deploy. */
export function profilePath(): string {
    return `/profiles/${REFERENCE_PROFILE}`;
}

/**
 * Route pattern of the profile's bundle — with the trailing `**`: the loader appends a cache
 * key, and a pattern without it matches nothing (`scripts/check-e2e-route-glob.cjs`).
 */
export function bundleRoute(): string {
    return `**/profiles/${REFERENCE_PROFILE}/profile-bundle.json**`;
}

/**
 * The file on disk a variant serves at a URL path: the bench is compiled BESIDE the variants
 * (`deploy/bench/<variant>/`) and laid over them by the server, so a spec that reads the disk
 * lays it over the same way.
 *
 * @param variantDir - Folder name of the variant, `deploy-core` for instance.
 * @param pathname - Root-relative URL path, decoded.
 */
export function deployedFile(variantDir: string, pathname: string): string {
    const bench = `${profilePath()}/`;
    const relative = pathname.startsWith(bench)
        ? `bench/${variantDir}/${pathname.slice(bench.length)}`
        : `${variantDir}/${pathname.replace(/^\//, "")}`;
    return fileURLToPath(new URL(`../../deploy/${relative}`, import.meta.url));
}

/** Root-relative URL path of a layer's configuration file. */
export function layerConfigPath(layer: LayerConfig): string {
    return `${profilePath()}/layers/${layer.id}/${layer.id}_config.json`;
}

/** Root-relative URL path of a layer's local data file. */
export function layerDataPath(layer: LayerConfig): string {
    return `${profilePath()}/${layerDataFile(layer)}`;
}

/** The served bundle, reduced to the members the suite rewrites. */
export interface ProfileBundle {
    themes: { defaultTheme: string; themes: ProfileTheme[]; [key: string]: unknown };
    basemaps: { basemaps: Record<string, ProfileBasemap> };
    ui: Record<string, unknown>;
    features: Record<string, unknown>;
    modules: Record<string, Record<string, unknown>>;
    layerConfigs: Record<string, LayerConfig>;
    layerStyleDocuments?: Record<string, Record<string, unknown>>;
    [key: string]: unknown;
}

/** The two route owners a rewrite can be laid on. */
interface Routable {
    route(
        url: string,
        handler: (route: import("@playwright/test").Route) => Promise<void>
    ): Promise<unknown>;
}

/**
 * Rewrites the bundle the page receives for the reference profile.
 *
 * Lay it on the CONTEXT when a worker may fetch the bundle (service worker on), before the
 * page loads. The returned witness counts the bundles rewritten: a spec that never sees it
 * rise ran against the profile as served, and should say so rather than pass.
 *
 * @param target - The context, or the page.
 * @param rewrite - Mutates the bundle in place.
 * @returns A live witness: `served` rises at each rewritten bundle.
 * @example
 * const witness = await rewriteBundle(context, (bundle) => {
 *     bundle.themes.defaultTheme = themeShowing(layer.id).id;
 * });
 */
export async function rewriteBundle(
    target: Routable,
    rewrite: (bundle: ProfileBundle) => void
): Promise<{ served: number }> {
    const witness = { served: 0 };
    await target.route(bundleRoute(), async (route) => {
        let bundle: ProfileBundle;
        try {
            bundle = (await (await route.fetch()).json()) as ProfileBundle;
        } catch {
            // The test ended while the bundle was in flight: no page is left to serve.
            return;
        }
        rewrite(bundle);
        witness.served += 1;
        await route.fulfill({ json: bundle });
    });
    return witness;
}

/**
 * Asks the reference profile for the connector's sign-in button, which loads the connector at boot.
 *
 * No demo profile shows it: none declares a session, and a button that leads nowhere has no place
 * in a showcase. A spec of the connector asks for it here.
 *
 * @param target - The context, or the page, before it loads.
 * @example
 * await askForConnector(page);
 */
export async function askForConnector(target: Routable): Promise<void> {
    await rewriteBundle(target, (bundle) => {
        const { ui } = bundle.ui;
        if (!isRecord(ui)) throw new Error("reference-profile: le bundle n'a pas de bloc `ui.ui`");
        ui["showCredentialButton"] = true;
    });
}

/**
 * The layer's configuration inside a served bundle.
 *
 * @throws When the bundle does not carry the layer — the deploy and the profile disagree.
 */
export function bundleLayer(bundle: ProfileBundle, layer: LayerConfig): LayerConfig {
    const config = bundle.layerConfigs[layer.id];
    if (!config) throw new Error(`reference-profile: le bundle servi ne porte pas « ${layer.id} »`);
    return config;
}

/**
 * The titles the rows of a MAPPED layer get, in the order of its source table: the column the
 * profile's mapping file names for `title`, read in the layer's own data file.
 *
 * @throws When the layer goes through no mapping, or its mapping names no title column.
 */
export function mappedTitles(layer: LayerConfig): string[] {
    const files = load().profile["Files"];
    const mappingFile = isRecord(files) ? files["mappingFile"] : undefined;
    const name = layer.data?.mapping;
    if (typeof mappingFile !== "string" || typeof name !== "string") {
        throw new Error(`reference-profile: « ${layer.id} » ne passe par aucun mapping`);
    }
    const entry = (readJson(mappingFile) as Record<string, { mapping?: { title?: string } }>)[name];
    const column = entry?.mapping?.title;
    if (!column) throw new Error(`reference-profile: le mapping « ${name} » ne nomme aucun titre`);
    const doc = readJson(layerDataFile(layer));
    const rows = isRecord(doc) ? doc[layer.data?.itemsPath ?? ""] : doc;
    if (!Array.isArray(rows)) {
        throw new Error(`reference-profile: le fichier de « ${layer.id} » ne porte aucune ligne`);
    }
    return rows.map((row: Record<string, unknown>) => String(row[column] ?? ""));
}

/**
 * What the shared surfaces (`helpers/surfaces.ts`) need of the reference profile: a layer with
 * local rows for the table, a point layer loaded on demand whose entities carry the normalised
 * title the popup gesture looks for (a mapped layer does), and a place in the middle of the
 * extent for the anchor and for the answer of the stubbed geocoder.
 *
 * @throws When the profile has no such layer: `layerWith` names the one that is missing.
 */
export function surfaceBench(): import("./surfaces.js").SurfaceBench {
    const tableLayer = layerWith({ table: true, localFile: true }, "une couche à lignes locales");
    const popupLayer = layerWith(
        { geometry: "point", mapped: true, atBoot: false },
        "une couche de points à mapping, chargée à la demande"
    );
    const [firstTitle] = mappedTitles(popupLayer);
    if (!firstTitle) {
        throw new Error(`reference-profile: « ${popupLayer.id} » n'a aucune ligne titrée`);
    }
    const middle = positionInExtent(0.5, 0.5);
    return {
        tableLayer: tableLayer.id,
        popupLayer: popupLayer.id,
        // The name the layer manager gives the button that shows a layer.
        popupLayerButton: `Afficher la couche ${popupLayer.label ?? popupLayer.id}`,
        popupTitlePrefix: firstTitle,
        // A hundredth of a degree west of the middle of the extent.
        anchor: { lat: middle.lat, lng: middle.lng - 0.01 },
        geocoder: {
            query: "Repère",
            label: "Repère, milieu de l'emprise",
            point: [middle.lng, middle.lat],
            bbox: [middle.lng - 0.1, middle.lat - 0.1, middle.lng + 0.1, middle.lat + 0.1],
        },
    };
}

/**
 * A style document of a layer, as the profile's file carries it — to tell which attribute a
 * style reads, never to expect a paint value the page computes from it.
 *
 * @param layer - The layer that owns the style.
 * @param styleId - An id of `styles.available`, as a theme names it.
 * @throws When the layer declares no such style.
 */
export function layerStyleDocument(layer: LayerConfig, styleId: string): Record<string, unknown> {
    const entry = layer.styles?.available?.find((s) => s.id === styleId);
    if (!entry)
        throw new Error(`reference-profile: « ${layer.id} » n'a pas de style « ${styleId} »`);
    const doc = readJson(`layers/${layer.id}/${layer.styles?.directory ?? "styles"}/${entry.file}`);
    if (!isRecord(doc)) throw new Error(`reference-profile: style « ${styleId} » illisible`);
    return doc;
}

/** The label block of a layer's style, reduced to what the suite reads. */
export interface StyleLabel {
    enabled?: boolean;
    visibleByDefault?: boolean;
    field?: string;
}

/**
 * The label block of a layer's DEFAULT style (`styles.default`), or `null` when the layer has no
 * such style or the style declares no enabled label — to pick a labelled layer and to know which
 * attribute its labels read.
 */
export function defaultStyleLabel(layer: LayerConfig): (StyleLabel & { styleId: string }) | null {
    const entry = layer.styles?.available?.find((s) => s.file === layer.styles?.default);
    if (!entry) return null;
    const label = layerStyleDocument(layer, entry.id)["label"];
    if (!isRecord(label) || label["enabled"] !== true) return null;
    return { ...(label as StyleLabel), styleId: entry.id };
}

/** One field of the filter module, reduced to what the suite reads. */
export interface FilterField {
    id: string;
    kind: string;
    layers?: string[];
    searchFields?: string[];
    [key: string]: unknown;
}

/**
 * The first field of the given kind the profile's filter module declares.
 *
 * @param kind - `"text"`, `"tag"`, `"range"`…
 * @throws When the filter module declares no field of that kind.
 */
export function filterField(kind: string): FilterField {
    const fields = moduleConfig("filter")["fields"];
    const found = (Array.isArray(fields) ? (fields as FilterField[]) : []).find(
        (f) => f.kind === kind
    );
    if (!found) {
        throw new Error(`reference-profile: le filtre du profil n'a aucun champ « ${kind} »`);
    }
    return found;
}

/** A taxonomy the profile binds to a layer, and what a feature carries to get an icon from it. */
export interface BoundTaxonomy {
    /** The layer the taxonomy module binds. */
    layer: LayerConfig;
    /** The property a feature names its category in. */
    categoryField: string;
    /** The property a feature names its subcategory in. */
    subCategoryField: string;
    /** Every leaf of the taxonomy, as the `[category, subcategory]` pair a feature carries. */
    leaves: [string, string][];
    /** The sprite the taxonomy's icons come from, as the module declares it. */
    spriteUrl: string;
}

/**
 * The first layer meeting `need` that the taxonomy module binds to a taxonomy with subcategories.
 *
 * @param need - What the spec requires of the bound layer.
 * @param what - The need in words, for the failure message.
 * @throws When the taxonomy module binds no such layer, or declares no sprite.
 */
export function boundTaxonomy(need: LayerNeed, what: string): BoundTaxonomy {
    const doc = moduleConfig("taxonomy") as {
        icons?: { spriteUrl?: string };
        layers?: Record<string, { use?: string; subCategoryField?: string }>;
        taxonomies?: Record<
            string,
            {
                categoryField?: string;
                subCategoryField?: string;
                categories?: Record<string, { subcategories?: Record<string, unknown> }>;
            }
        >;
    };
    const spriteUrl = doc.icons?.spriteUrl;
    for (const layer of layersWith(need)) {
        const binding = doc.layers?.[layer.id];
        const taxonomy = doc.taxonomies?.[binding?.use ?? ""];
        const subCategoryField = binding?.subCategoryField ?? taxonomy?.subCategoryField;
        const leaves = Object.entries(taxonomy?.categories ?? {}).flatMap(([category, entry]) =>
            Object.keys(entry.subcategories ?? {}).map((sub): [string, string] => [category, sub])
        );
        if (!taxonomy?.categoryField || !subCategoryField || !spriteUrl || !leaves.length) continue;
        return {
            layer,
            categoryField: taxonomy.categoryField,
            subCategoryField,
            leaves,
            spriteUrl,
        };
    }
    throw new Error(
        `reference-profile: la taxonomie de « ${REFERENCE_PROFILE} » ne lie pas ${what} ` +
            `à une taxonomie à sous-catégories`
    );
}

/**
 * The circuit of the reference profile, for `helpers/circuit.ts`: a titled line layer read from a
 * local file whose card carries the button of the elevation profile, the name of its first line,
 * and a theme that shows it with no surface under it — the click on the line then opens the
 * line's card, never the card of a polygon the line crosses.
 *
 * @throws When the profile has no such layer, or no theme that shows it without a polygon layer.
 */
export function referenceCircuit(): import("./circuit.js").Circuit {
    const layer = layerWith(
        {
            geometry: "polyline",
            localFile: true,
            titled: true,
            where: (candidate) =>
                (candidate.attributes?.fields ?? []).some(
                    (f) => f.options?.["actionId"] === "elevation-profile.open"
                ),
        },
        "une couche de lignes titrée dont la fiche ouvre le profil altimétrique"
    );
    const [first] = layerFeatures(layer);
    if (!first) throw new Error(`reference-profile: « ${layer.id} » ne porte aucune ligne`);
    const theme = themes().find((candidate) => {
        const shown = visibleLayerIds(candidate);
        return (
            shown.includes(layer.id) &&
            layers().every((l) => !shown.includes(l.id) || geometryOf(l) !== "polygon")
        );
    });
    if (!theme) {
        throw new Error(
            `reference-profile: aucun thème ne montre « ${layer.id} » sans couche de polygones`
        );
    }
    return { layer: layer.id, theme: theme.id, title: titleOf(layer, first) };
}

/**
 * The source table of a MAPPED layer and the columns its mapping reads: `columns` maps each
 * normalised path (`"id"`, `"title"`, `"location.lat"`, `"attributes.<name>"`…) to the column of
 * `rows` it is read from — to expect, in the page, what the mapping pipeline makes of a row.
 *
 * @throws When the layer goes through no mapping, or its data file carries no row.
 */
export function mappedRows(layer: LayerConfig): {
    rows: Record<string, unknown>[];
    columns: Record<string, string>;
} {
    const files = load().profile["Files"];
    const mappingFile = isRecord(files) ? files["mappingFile"] : undefined;
    const name = layer.data?.mapping;
    if (typeof mappingFile !== "string" || typeof name !== "string") {
        throw new Error(`reference-profile: « ${layer.id} » ne passe par aucun mapping`);
    }
    const mappings = readJson(mappingFile) as Record<string, { mapping?: Record<string, string> }>;
    const columns = mappings[name]?.mapping;
    if (!columns) throw new Error(`reference-profile: le mapping « ${name} » est introuvable`);
    const doc = readJson(layerDataFile(layer));
    const rows = isRecord(doc) ? doc[layer.data?.itemsPath ?? ""] : doc;
    if (!Array.isArray(rows) || rows.length === 0) {
        throw new Error(`reference-profile: le fichier de « ${layer.id} » ne porte aucune ligne`);
    }
    return { rows: rows as Record<string, unknown>[], columns };
}

/**
 * The length of a line of the profile, in kilometres, measured on the vertices its file carries
 * (great-circle distance between consecutive vertices) — what a panel that prints the length of
 * a path is expected to be close to.
 *
 * @throws When the feature is not a single line.
 */
export function lineKm(feature: ProfileFeature): number {
    if (feature.geometry.type !== "LineString") {
        throw new Error("reference-profile: l'entité n'est pas une ligne simple");
    }
    const line = feature.geometry.coordinates as LngLat[];
    const rad = (degrees: number): number => (degrees * Math.PI) / 180;
    let metres = 0;
    for (let i = 1; i < line.length; i++) {
        const [lng1, lat1] = line[i - 1] ?? [0, 0];
        const [lng2, lat2] = line[i] ?? [0, 0];
        const h =
            Math.sin(rad(lat2 - lat1) / 2) ** 2 +
            Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
        metres += 2 * 6_371_008.8 * Math.asin(Math.sqrt(h));
    }
    return metres / 1000;
}

// ── Joins, and the other deliverable profiles ───────────────────────────────────────────────

/** How one side of a join rewrites its keys before they are compared. */
export interface JoinKeyRule {
    stripPrefix?: string[];
    case?: "upper" | "lower";
    padStart?: { length: number; char?: string };
    ignore?: string[];
    unwrap?: boolean;
}

/** A layer's `join` declaration, reduced to the members the suite reads. */
export interface JoinConfig {
    table: { url: string; format?: string; delimiter?: string; decimal?: string };
    on: { feature: string; table: string };
    where?: Record<string, string | string[]>;
    keys?: { feature?: JoinKeyRule; table?: JoinKeyRule };
    fields: Record<string, { column: string; type: string; kind?: string }>;
}

/**
 * The `join` declaration of a layer.
 *
 * @throws When the layer declares no join: ask for `joined: true` to get one that does.
 */
export function joinOf(layer: LayerConfig): JoinConfig {
    const join: unknown = layer.join;
    if (!isJoinConfig(join)) {
        throw new Error(`reference-profile: « ${layer.id} » ne déclare pas de jointure`);
    }
    return join;
}

/** Whether `value` has the shape of a join declaration. */
function isJoinConfig(value: unknown): value is JoinConfig {
    if (!isRecord(value)) return false;
    const { table, on, fields } = value;
    return (
        isRecord(table) &&
        typeof table["url"] === "string" &&
        isRecord(on) &&
        typeof on["feature"] === "string" &&
        typeof on["table"] === "string" &&
        isRecord(fields)
    );
}

/**
 * Reads CSV text into rows of cells, by the rules the core's reader applies to a join table
 * (RFC 4180): a quoted cell may hold the delimiter, a line break and a doubled quote; a leading
 * byte-order mark is dropped; a line with nothing but blanks is skipped; cells stay TEXT, an
 * empty cell is the empty string.
 *
 * @param text - The file's content.
 * @param delimiter - The cell separator, a comma by default.
 */
export function parseCsv(text: string, delimiter = ","): string[][] {
    const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = "";
    let quoted = false;
    const endRow = (): void => {
        row.push(cell);
        cell = "";
        if (row.some((value) => value.trim() !== "")) rows.push(row);
        row = [];
    };
    for (let i = 0; i < source.length; i++) {
        const char = source[i];
        if (quoted) {
            if (char !== '"') cell += char;
            else if (source[i + 1] === '"') {
                cell += '"';
                i++;
            } else quoted = false;
        } else if (char === '"' && cell === "") quoted = true;
        else if (char === delimiter) {
            row.push(cell);
            cell = "";
        } else if (char === "\n" || char === "\r") {
            if (char === "\r" && source[i + 1] === "\n") i++;
            endRow();
        } else cell += char;
    }
    if (cell !== "" || row.length > 0) endRow();
    return rows;
}

/** The two files a join reads, as the profile carries them. */
export interface JoinSources {
    /** The layer's declaration. */
    join: JoinConfig;
    /** The table's column names, in the file's order. */
    header: string[];
    /** Every row of the table, by column name — text cells, an empty cell being `""`. */
    rows: Record<string, string>[];
    /**
     * The join key of each feature of the layer's data file, in the file's order, as text — or
     * `null` for a feature that carries none.
     */
    featureKeys: (string | null)[];
}

/** Reads a JSON file of any profile, from the profiles' directory. */
function readProfileJson(profile: string, relative: string): unknown {
    return JSON.parse(fs.readFileSync(new URL(`../${profile}/${relative}`, ROOT), "utf-8"));
}

/**
 * The table and the feature keys of a joined layer, read from the profile's files — the INPUT of
 * the join, for a spec to derive what the page must show: which feature has a row, which cell is
 * empty. Nothing is joined here.
 *
 * @param layer - A layer that declares a join on a CSV table stored with the profile, and reads
 *   a local GeoJSON file.
 * @param profile - The profile that owns the layer; the reference profile by default.
 * @throws When the table is not a CSV file of the repository, or the layer has no local file.
 */
export function joinSources(layer: LayerConfig, profile: string = REFERENCE_PROFILE): JoinSources {
    const join = joinOf(layer);
    const url = join.table.url;
    if ((join.table.format ?? "csv") !== "csv" || /^[a-z]+:|^\//i.test(url)) {
        throw new Error(`reference-profile: la table de « ${layer.id} » n'est pas un CSV du dépôt`);
    }
    // A table address is relative to the PAGE, whose root is the repository's root here.
    const text = fs.readFileSync(new URL(`../../${url}`, ROOT), "utf-8");
    const [first, ...lines] = parseCsv(text, join.table.delimiter ?? ",");
    const header = (first ?? []).map((name) => name.trim());
    const rows = lines.map((cells) =>
        Object.fromEntries(header.map((name, at): [string, string] => [name, cells[at] ?? ""]))
    );
    const file = layer.data?.file;
    if (typeof file !== "string" || layer.data?.mapping) {
        throw new Error(`reference-profile: « ${layer.id} » ne lit pas de fichier GeoJSON local`);
    }
    const doc = readProfileJson(profile, layerDataFile(layer)) as { features?: ProfileFeature[] };
    const featureKeys = (doc.features ?? []).map((feature) => {
        const raw = feature.properties[join.on.feature];
        return typeof raw === "string" || typeof raw === "number" ? String(raw) : null;
    });
    return { join, header, rows, featureKeys };
}

/** A layer of a deliverable profile other than the reference one. */
export interface DeliverableLayer {
    /** The profile that declares the layer. */
    profile: string;
    /** The layer's configuration. */
    layer: LayerConfig;
    /** Whether that profile's default theme shows the layer. */
    atBoot: boolean;
}

/**
 * The first layer of ANOTHER deliverable profile that holds a property — profiles in sorted
 * order, the reference profile and the former bench aside, layers in declaration order. For a
 * spec whose subject is a capability the reference profile's data cannot show; the spec states
 * the property, and never names the profile that carries it.
 *
 * @param need - The property, read on the candidate (see `joinSources` for a joined layer).
 * @param what - The property in words, for the failure message.
 * @throws When no layer of any other deliverable profile holds it.
 * @example
 * const other = deliverableProfileWith(
 *     ({ layer, atBoot }) => atBoot && layer.join !== undefined,
 *     "une couche jointe montrée au démarrage"
 * );
 */
export function deliverableProfileWith(
    need: (candidate: DeliverableLayer) => boolean,
    what: string
): DeliverableLayer {
    const profiles = fs
        .readdirSync(new URL("../", ROOT), { withFileTypes: true })
        .filter((e) => e.isDirectory() && e.name !== "schemas" && !e.name.startsWith("_"))
        .map((e) => e.name)
        .sort()
        .filter((name) => name !== REFERENCE_PROFILE);
    for (const profile of profiles) {
        const themesDoc = readProfileJson(profile, "config/core/themes.json") as {
            defaultTheme: string;
            themes: ProfileTheme[];
        };
        const start = themesDoc.themes.find((theme) => theme.id === themesDoc.defaultTheme);
        const shown = start ? visibleLayerIds(start) : [];
        const layersDoc = readProfileJson(profile, "config/core/layers.json") as {
            layers: { id: string; configFile: string }[];
        };
        for (const entry of layersDoc.layers) {
            const layer = readProfileJson(profile, entry.configFile) as LayerConfig;
            const candidate = { profile, layer, atBoot: shown.includes(layer.id) };
            if (need(candidate)) return candidate;
        }
    }
    throw new Error(`reference-profile: aucun autre profil livrable n'a ${what}`);
}

/** The layer bound to the development proof backend, and what its two bindings say. */
export interface ProofBinding {
    /** The layer's configuration, as the profile declares it. */
    layer: LayerConfig;
    /** The origin the profile names for the backend — what a build re-points or removes. */
    origin: string;
    /** Path of the pull source under that origin (the OGC API root). */
    sourcePath: string;
    /** Path of the write endpoint under that origin. */
    writePath: string;
    /** The property a write carries its geometry under. */
    geometryProperty: string;
    /** The first feature of the layer's data file — the first row the backend's seed copies. */
    first: ProfileFeature;
}

/**
 * The layer of the reference profile that declares BOTH a pull source and a write endpoint:
 * editable points read from a local file, whose bindings name the proof backend
 * (`docker/backend/README.md`). The specs and probes that speak to that backend read its
 * surfaces here, never from a literal.
 *
 * @throws When no layer declares both bindings, or when one of them is incomplete.
 */
export function proofBinding(): ProofBinding {
    const layer = layerWith(
        {
            geometry: "point",
            editable: true,
            offline: true,
            localFile: true,
            titled: true,
            where: (l) => Boolean(l.offline?.source?.url && l.write?.endpoint),
        },
        "une couche de points modifiable qui déclare une source de rapatriement et une cible d'écriture"
    );
    const source = new URL(layer.offline?.source?.url ?? "");
    const write = new URL(layer.write?.endpoint ?? "");
    const geometryProperty = layer.write?.geometryProperty;
    const first = layerFeatures(layer)[0];
    if (!geometryProperty || !first) {
        throw new Error(
            `reference-profile: « ${layer.id} » ne déclare pas de propriété de géométrie à l'écriture`
        );
    }
    return {
        layer,
        origin: source.origin,
        sourcePath: source.pathname.replace(/\/+$/, ""),
        writePath: write.pathname.replace(/\/+$/, ""),
        geometryProperty,
        first,
    };
}

// ── Any deliverable profile, read by its name ───────────────────────────────────────────────
//
// For the specs that loop over `deliverableProfiles()` (`helpers/profiles.ts`) to prove a
// behaviour on EACH shipped profile: the name comes from the disk, never from the spec.

/** The document of a layer's default style, for any profile. */
export function profileDefaultStyle(profile: string, layer: LayerConfig): Record<string, unknown> {
    const { directory = "styles", default: file = "default.json" } = layer.styles ?? {};
    return readProfileJson(profile, `layers/${layer.id}/${directory}/${file}`) as Record<
        string,
        unknown
    >;
}

/** Whether a layer reads a local GeoJSON file as it is — what `LayerNeed.localFile` asks. */
export function readsLocalGeoJson(layer: LayerConfig): boolean {
    const data = layer.data ?? {};
    return typeof data.file === "string" && !data.mapping && /\.(geo)?json$/.test(data.file);
}

/**
 * The themes of a deliverable profile, and the id of the one it opens on.
 *
 * @param profile - A name `deliverableProfiles()` returned.
 */
export function profileThemes(profile: string): { defaultTheme: string; themes: ProfileTheme[] } {
    return readProfileJson(profile, "config/core/themes.json") as {
        defaultTheme: string;
        themes: ProfileTheme[];
    };
}

/**
 * Every layer a deliverable profile declares, in the order of its layers file.
 *
 * @param profile - A name `deliverableProfiles()` returned.
 */
export function profileLayers(profile: string): LayerConfig[] {
    const doc = readProfileJson(profile, "config/core/layers.json") as {
        layers: { id: string; configFile: string }[];
    };
    return doc.layers.map((entry) => readProfileJson(profile, entry.configFile) as LayerConfig);
}

/**
 * The features of a layer's local data file, in a deliverable profile — `layerFeatures` for a
 * profile given by its name. An empty file gives an empty list: the caller's predicate decides.
 *
 * @param profile - The profile that declares the layer.
 * @param layer - One of `profileLayers(profile)`.
 * @throws When the layer reads no local GeoJSON file (see `readsLocalGeoJson`).
 */
export function profileLayerFeatures(profile: string, layer: LayerConfig): ProfileFeature[] {
    if (!readsLocalGeoJson(layer)) {
        throw new Error(`reference-profile: « ${layer.id} » ne lit pas de fichier GeoJSON local`);
    }
    const doc = readProfileJson(profile, layerDataFile(layer)) as { features?: ProfileFeature[] };
    return Array.isArray(doc.features) ? doc.features : [];
}
