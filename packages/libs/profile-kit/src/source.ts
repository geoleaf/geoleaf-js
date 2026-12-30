/*!
 * @geoleaf/profile-kit — where a layer's data comes from
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A layer has no type: the map picks its source from the keys present, in a fixed order — a
 * plugin, then a raster image, then vector tiles, then OGC API Features, then a GeoJSON file or
 * URL, then inline data — and the first family found wins without a word. Declaring a source here therefore writes ONE
 * family and switches every other one off, so that what the user chose is what the map reads.
 *
 * Two keys are not families but complements of a GeoJSON source: `mapping` (with `itemsPath`)
 * reshapes a third-party JSON, and `realtime` updates the features the file or URL loaded at boot.
 * They are kept with a GeoJSON source and switched off with any other.
 */

import { type JsonObject, type JsonValue } from "./json.js";
import { layerDataDir } from "./assets.js";
import { layerDataPath } from "./paths.js";

/** How a layer gets its data. */
export type SourceDecl =
    /** A file of the layer's data folder, by name. */
    | { readonly kind: "file"; readonly file: string; readonly mapping?: MappingDecl }
    /** A GeoJSON or JSON file served elsewhere, by public `https://` link. */
    | { readonly kind: "httpsFile"; readonly url: string; readonly mapping?: MappingDecl }
    /** A GeoJSON service — a WFS asked for `application/json`, an open-data API. */
    | { readonly kind: "dataUrl"; readonly url: string; readonly mapping?: MappingDecl }
    /** A FlatGeobuf file — of the layer's data folder (`file`) or by `https://` link (`url`). */
    | { readonly kind: "flatgeobuf"; readonly file?: string; readonly url?: string }
    /** An OGC API Features collection. */
    | { readonly kind: "ogcApi"; readonly url: string; readonly collectionId?: string }
    /** Vector tiles (MVT). */
    | { readonly kind: "vectorTiles"; readonly tilesUrl: string; readonly layerName?: string }
    /** An empty layer, filled by the host at run time. */
    | { readonly kind: "inline" }
    /**
     * An image ranked among the layers: the whole `data.raster` block, its own `kind` (`xyz`,
     * `wms`, `wmts`, `image`) included. A raster layer carries no features.
     */
    | { readonly kind: "raster"; readonly raster: JsonObject };

/**
 * The kinds of raster source the map reads (`data.raster.kind`), in the order the form offers
 * them. A guard holds this list equal to the profile schema's enumeration.
 */
export const RASTER_KINDS = ["xyz", "wms", "wmts", "image"] as const;

/** One kind of raster source. */
export type RasterKind = (typeof RASTER_KINDS)[number];

/** A third-party JSON reshaped by a block of `mapping.json`. */
interface MappingDecl {
    /** Name of the block in the profile's mapping file (`mapping.json`, under `config/core`). */
    readonly name: string;
    /** Where the list of items sits in the response (`"results"`), when it is not the root. */
    readonly itemsPath?: string;
}

/** The plugin the `realtime` complement needs. */
const REALTIME_PLUGIN = "realtime-layer";

/** The plugin that reads the `time` block of a layer or of a basemap. */
const TIMELINE_PLUGIN = "timeline";

/**
 * Every key of a layer configuration that selects a source family or complements one. Declaring
 * a source switches off those present that it does not write itself — a GeoJSON source keeps its
 * realtime complement.
 */
export const SOURCE_POINTERS: readonly string[] = [
    "/plugin",
    "/url",
    "/dataFile",
    "/data/directory",
    "/data/file",
    "/data/dataUrl",
    "/data/url",
    "/data/ogcApi",
    "/data/vectorTiles",
    "/data/raster",
    "/data/mapping",
    "/data/itemsPath",
    "/data/realtime",
    "/inlineData",
];

/**
 * The keys of a layer configuration that act on features — style them, join, cluster, list,
 * label, search, edit or store them. An image has none, and the profile schema refuses every
 * one of them beside `data.raster`: declaring a raster source switches them off with the other
 * families. A guard holds this list equal to the schema's.
 */
export const FEATURE_POINTERS: readonly string[] = [
    "/styles",
    "/join",
    "/cluster",
    "/clustering",
    "/table",
    "/write",
    "/offline",
    "/realtimeLayer",
    "/edition",
    "/editableGeometryTypes",
    "/attributes",
    "/labels",
    "/searchable",
    "/geometry",
    "/geometryType",
];

/** Kinds that read GeoJSON, and so may carry `mapping` and `realtime`. */
const GEOJSON_KINDS: ReadonlySet<SourceDecl["kind"]> = new Set(["file", "httpsFile", "dataUrl"]);

/**
 * Tells whether a kind reads GeoJSON — the only kind `mapping` and `realtime` complement.
 *
 * @param kind - A source kind.
 * @returns `true` for a file, a link or a GeoJSON service.
 */
export function readsGeoJson(kind: SourceDecl["kind"]): boolean {
    return GEOJSON_KINDS.has(kind);
}

/**
 * The keys a source writes in its layer's configuration, as JSON pointers and values.
 *
 * Paths follow the map's own rules: a file of the layer is named relative to the layer's data
 * folder; a FlatGeobuf file relative to the PROFILE root, as the plugin resolves it; a link
 * passes as it is.
 *
 * @param layerId - The layer, a checked identifier.
 * @param decl - The source.
 * @returns The entries to set, in writing order.
 * @example
 * sourceEntries("sites", { kind: "dataUrl", url: "https://example.org/wfs?outputFormat=application/json" });
 * // [["/data/dataUrl", "https://example.org/wfs?outputFormat=application/json"]]
 */
export function sourceEntries(layerId: string, decl: SourceDecl): Array<[string, JsonValue]> {
    const out: Array<[string, JsonValue]> = [];
    switch (decl.kind) {
        case "file":
            out.push(["/data/directory", "data"], ["/data/file", decl.file]);
            break;
        case "httpsFile":
            out.push(["/data/file", decl.url]);
            break;
        case "dataUrl":
            out.push(["/data/dataUrl", decl.url]);
            break;
        case "flatgeobuf": {
            const url = decl.file ? `${layerDataDir(layerId)}/${decl.file}` : (decl.url ?? "");
            out.push(["/plugin", "flatgeobuf"], ["/data/url", url]);
            break;
        }
        case "ogcApi":
            out.push(["/data/ogcApi", compact({ url: decl.url, collectionId: decl.collectionId })]);
            break;
        case "vectorTiles":
            out.push([
                "/data/vectorTiles",
                compact({ enabled: true, tilesUrl: decl.tilesUrl, layerName: decl.layerName }),
            ]);
            break;
        case "inline":
            out.push(["/inlineData", { type: "FeatureCollection", features: [] }]);
            break;
        case "raster":
            out.push(["/data/raster", decl.raster]);
            break;
    }
    if ("mapping" in decl && decl.mapping) {
        out.push(["/data/mapping", decl.mapping.name]);
        if (decl.mapping.itemsPath) out.push(["/data/itemsPath", decl.mapping.itemsPath]);
    }
    return out;
}

/**
 * The profile file a FlatGeobuf layer reads: its `data.url` when relative, which the plugin
 * resolves from the profile's root. An address — absolute, `data:`, or rooted at the server — is
 * no file of the profile.
 *
 * @param config - The layer configuration.
 * @returns The profile-relative path, or `null`.
 * @example
 * flatgeobufPath({ plugin: "flatgeobuf", data: { url: "layers/z/data/z.fgb" } }); // "layers/z/data/z.fgb"
 */
export function flatgeobufPath(config: JsonObject): string | null {
    if (config.plugin !== "flatgeobuf" || !isObject(config.data)) return null;
    const url = config.data.url;
    return typeof url !== "string" || !url || isOutsideProfile(url) ? null : url;
}

/**
 * Whether a layer's `data` arms vector tiles. The map reads them only under `enabled: true`: a
 * block without it, or with `false`, is a disarmed promise and the layer loads its file.
 *
 * @param data - The layer's `data` object.
 * @returns `true` when the vector tiles are armed.
 */
export function armedVectorTiles(data: JsonObject): boolean {
    return isObject(data.vectorTiles) && data.vectorTiles.enabled === true;
}

/**
 * Reads which source family a layer configuration declares — in the order the map applies, so
 * that what is shown is what the map will load.
 *
 * @param config - The layer configuration as it will be written.
 * @returns The family's kind, or `null` when the layer declares no source yet.
 */
export function sourceKindOf(config: JsonObject): SourceDecl["kind"] | null {
    const data = isObject(config.data) ? config.data : {};
    if (typeof config.plugin === "string" && config.plugin) {
        return config.plugin === "flatgeobuf" ? "flatgeobuf" : null;
    }
    if (isObject(data.raster)) return "raster";
    if (armedVectorTiles(data)) return "vectorTiles";
    if (isObject(data.ogcApi)) return "ogcApi";
    if (typeof data.file === "string" && data.file) {
        return /^https:\/\//i.test(data.file) ? "httpsFile" : "file";
    }
    if (typeof data.dataUrl === "string" && data.dataUrl) return "dataUrl";
    if (isObject(config.inlineData)) return "inline";
    return null;
}

/**
 * The plugins a layer configuration needs: the one its source family names, the one its `realtime`
 * complement needs, and the timeline when the layer is dated.
 *
 * @param config - The layer configuration as it will be written.
 * @returns Plugin identifiers, without duplicates.
 */
export function pluginsRequiredBy(config: JsonObject): string[] {
    const out: string[] = [];
    if (typeof config.plugin === "string" && config.plugin) out.push(config.plugin);
    const data = isObject(config.data) ? config.data : {};
    if (isObject(data.realtime) && data.realtime.enabled !== false) out.push(REALTIME_PLUGIN);
    if (isObject(config["time"])) out.push(TIMELINE_PLUGIN);
    return [...new Set(out)];
}

/**
 * The plugins the basemaps of a profile need: the timeline, when one of them is dated.
 *
 * @param file - The basemaps document of the profile; `undefined` without one.
 * @returns Plugin identifiers, without duplicates.
 */
export function pluginsRequiredByBasemaps(file: JsonObject | undefined): string[] {
    const basemaps = file?.["basemaps"];
    const entries = isObject(basemaps) ? Object.values(basemaps) : [];
    return entries.some((entry) => isObject(entry) && isObject(entry["time"]))
        ? [TIMELINE_PLUGIN]
        : [];
}

function isObject(value: JsonValue | undefined): value is JsonObject {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Drops the keys left undefined, so an absent option is not written as `null`. */
function compact(entries: Record<string, JsonValue | undefined>): JsonObject {
    return Object.fromEntries(
        Object.entries(entries).filter(
            (entry): entry is [string, JsonValue] => entry[1] !== undefined
        )
    );
}

/** Tells a name that is no file of the profile: an address, or a path from the server's root. */
export function isOutsideProfile(file: string): boolean {
    return /^[a-z][a-z0-9+.-]*:/i.test(file) || file.startsWith("/");
}

/**
 * The profile-relative path of the GeoJSON file a layer's `data` block names.
 *
 * @param layerId - The layer.
 * @param data - Its `data` block.
 * @returns The path, by the rule of {@link layerDataPath}, `data.directory` defaulting to `data`;
 *   `null` when the block names no file, or an address.
 * @example
 * declaredDataPath("sites", { file: "sites.geojson" }); // "layers/sites/data/sites.geojson"
 */
export function declaredDataPath(layerId: string, data: JsonObject): string | null {
    const file = data["file"];
    if (typeof file !== "string" || !file || isOutsideProfile(file)) return null;
    const directory = data["directory"] ?? "data";
    return layerDataPath(layerId, typeof directory === "string" ? directory : null, file);
}
