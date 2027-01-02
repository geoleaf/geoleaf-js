/*!
 * @geoleaf-plugins/studio — turning a dropped file into a data file of the profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The studio writes no data file the map cannot read. A dropped file is therefore routed by what
 * the map reads — GeoJSON and FlatGeobuf as they are, the formats `file-import` converts to
 * GeoJSON, the icon sprite once sanitized — and everything else is refused with the reason.
 *
 * The guards come before the reading: a file over the limits is refused on its declared size,
 * its bytes never read. Then the content is checked for what its name claims — a `.fgb` must
 * carry a FlatGeobuf header a reader survives, a `.geojson` must parse as features — because a
 * name is only a claim.
 *
 * Nothing here touches the browser: reading the bytes, converting and sanitizing SVG are handed
 * in by the adapters, which keeps every rule testable under Node.
 */

import {
    assetFileName,
    isOffGlobe,
    isUnsafeKey,
    type JsonObject,
    type JsonValue,
    MAX_FILE_BYTES,
    readPlace,
    summarize,
    summarizeFlatGeobuf,
} from "@geoleaf/profile-kit";
import { checkFgbHeader } from "./flatgeobuf-header.js";

/** A file as the user dropped it: a name, a declared size, and its bytes on request. */
export interface DroppedFile {
    readonly name: string;
    /** Size declared by the browser — read before any byte is. */
    readonly size: number;
    /** Reads every byte. Called at most once, and only once the size passed. */
    read(): Promise<ArrayBuffer>;
}

/** A message for the user, as a translation key and its values. */
export interface Notice {
    readonly key: string;
    readonly params?: Readonly<Record<string, string>>;
}

/** What a conversion gives back: features, and what it has to say. */
export interface Converted {
    readonly data: unknown;
    /** English sentences. */
    readonly warnings: readonly string[];
    /** The same, one for one, as codes and values; absent from an older `file-import`. */
    readonly issues?: ReadonlyArray<{
        readonly code: string;
        readonly params: Readonly<Record<string, string>>;
    }>;
}

/** What the adapters lend the import. */
export interface ImportDeps {
    /**
     * Converts a GPX, KML, KMZ, CSV, TSV or TopoJSON file into a feature collection —
     * `file-import`'s conversion. Absent when the host has no `file-import`.
     */
    readonly convert?: (file: DroppedFile) => Promise<Converted>;
    /** Sanitizes an SVG document — the core's sanitizer; `null` when it is not SVG at all. */
    readonly sanitizeSvg?: (text: string) => string | null;
}

/** Where the file goes: a layer's data, or the icon sprite. */
export type ImportTarget = "layer" | "icons";

/** What an import produced. */
export type ImportResult =
    | {
          readonly ok: true;
          /** What is written: the content as checked, never the dropped bytes when they changed. */
          readonly bytes: Uint8Array<ArrayBuffer>;
          /** The profile file name (`stations.geojson`). */
          readonly fileName: string;
          readonly mediaType: string;
          /** `geojson` and `json` are read by the core; `flatgeobuf` needs its plugin. */
          readonly kind: "geojson" | "json" | "flatgeobuf" | "svg";
          readonly convertedFrom?: string;
          /** The features — present for `geojson` only. */
          readonly collection?: JsonObject;
          /** What the data holds, kept with the file: for a FlatGeobuf, only where it lies. */
          readonly summary?: JsonObject;
          readonly notices: readonly Notice[];
      }
    | {
          readonly ok: false;
          readonly reason: Notice;
          /** What the conversion said, when it is why nothing came out. */
          readonly notices?: readonly Notice[];
      };

/** What remains of the limits when the file arrives. */
interface ImportBudget {
    /** Bytes the profile may still take: its limit, less the data files this one does not replace. */
    readonly remainingBytes: number;
}

/** Formats `file-import` converts, by extension. */
const CONVERTED = new Set(["gpx", "kml", "kmz", "csv", "tsv", "topojson"]);

/** Formats the map does not read, by extension, with the reason to give. */
const REFUSED: Readonly<Record<string, string>> = {
    shp: "shapefile",
    shx: "shapefile",
    dbf: "shapefile",
    prj: "shapefile",
    cpg: "shapefile",
    zip: "archive",
    gpkg: "geopackage",
    tif: "raster",
    tiff: "raster",
    pmtiles: "pmtiles",
    mbtiles: "pmtiles",
};

/** Geometry types a GeoJSON feature may carry. */
const GEOMETRY_TYPES = new Set([
    "Point",
    "MultiPoint",
    "LineString",
    "MultiLineString",
    "Polygon",
    "MultiPolygon",
    "GeometryCollection",
]);

/** Displayed form of the per-file limit. */
const MAX_FILE_LABEL = `${MAX_FILE_BYTES / (1024 * 1024)}`;

/**
 * Imports a dropped file.
 *
 * @param file - The file.
 * @param target - Where it goes.
 * @param budget - What the profile can still take.
 * @param deps - Conversion and SVG sanitizing, lent by the adapters.
 * @returns The checked content, or the reason it was refused. Never rejects on a bad file.
 */
export async function importFile(
    file: DroppedFile,
    target: ImportTarget,
    budget: ImportBudget,
    deps: ImportDeps
): Promise<ImportResult> {
    const ext = extensionOf(file.name);
    const refused = refusal(ext, target, deps);
    if (refused) return { ok: false, reason: refused };
    const tooBig = sizeProblem(file.size, budget);
    if (tooBig) return { ok: false, reason: tooBig };
    if (target === "icons") return importSprite(file, deps);
    if (ext === "fgb") return importFlatGeobuf(file);
    if (CONVERTED.has(ext)) return importConverted(file, ext, budget, deps);
    return importJson(file, budget);
}

/** The extension of a file name, lowercase; `""` when it has none. */
function extensionOf(name: string): string {
    const dot = name.lastIndexOf(".");
    return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/** Why a format is not imported here, decided on the name alone. */
function refusal(ext: string, target: ImportTarget, deps: ImportDeps): Notice | null {
    if (target === "icons") {
        return ext === "svg" ? null : { key: "studio.import.refused.notSvg" };
    }
    const reason = REFUSED[ext];
    if (reason) return { key: `studio.import.refused.${reason}`, params: { ext } };
    if (CONVERTED.has(ext)) {
        return deps.convert ? null : { key: "studio.import.needsFileImport", params: { ext } };
    }
    if (ext === "geojson" || ext === "json" || ext === "fgb") return null;
    if (!ext) return { key: "studio.import.refused.noExtension" };
    return { key: "studio.import.refused.unknown", params: { ext } };
}

function sizeProblem(size: number, budget: ImportBudget): Notice | null {
    if (size > MAX_FILE_BYTES)
        return { key: "studio.import.tooLarge", params: { max: MAX_FILE_LABEL } };
    if (size > budget.remainingBytes) return { key: "studio.import.profileFull" };
    return null;
}

/** A character no XML document may hold: a control other than tab and line breaks. */
const NOT_XML = /[^\t\n\r\u0020-\uFFFD]/;

/** The XML declaration, wherever it stands, and the encoding it gives. */
const XML_DECLARATION = /<\?xml\s[^?]*/gi;
const DECLARED_ENCODING = /encoding\s*=\s*["']?([^"'\s?]*)/gi;
const READ_AS_UTF8 = /^(?:utf-?8|us-ascii)$/i;

/**
 * Why an SVG may read otherwise in a browser than here, or `null`. A browser follows the encoding
 * a file declares: the sanitizer would then judge another text than the one displayed.
 */
function svgMisread(text: string): Notice | null {
    if (NOT_XML.test(text)) return { key: "studio.import.badSvg" };
    const encodings = (text.match(XML_DECLARATION) ?? []).flatMap((declaration) =>
        Array.from(declaration.matchAll(DECLARED_ENCODING), (found) => found[1] ?? "")
    );
    return encodings.every((name) => READ_AS_UTF8.test(name))
        ? null
        : { key: "studio.import.svgNotUtf8" };
}

async function importSprite(file: DroppedFile, deps: ImportDeps): Promise<ImportResult> {
    const text = decodeText(await file.read());
    if (text === null) return { ok: false, reason: { key: "studio.import.svgNotUtf8" } };
    const misread = svgMisread(text);
    if (misread) return { ok: false, reason: misread };
    const clean = deps.sanitizeSvg ? deps.sanitizeSvg(text) : null;
    if (clean === null) return { ok: false, reason: { key: "studio.import.badSvg" } };
    const notices: Notice[] = clean === text ? [] : [{ key: "studio.import.svgCleaned" }];
    return {
        ok: true,
        bytes: new TextEncoder().encode(clean),
        fileName: assetFileName(file.name, "svg"),
        mediaType: "image/svg+xml",
        kind: "svg",
        notices,
    };
}

async function importFlatGeobuf(file: DroppedFile): Promise<ImportResult> {
    const bytes = new Uint8Array(await file.read());
    // The whole file is at hand: a header that still asks for more bytes is a cut file.
    const header = checkFgbHeader(bytes);
    if (header.status !== "ok") {
        const notFgb = header.status === "refused" && header.reason === "not-flatgeobuf";
        const key = notFgb ? "studio.import.notFlatGeobuf" : "studio.import.badFlatGeobuf";
        return { ok: false, reason: { key } };
    }
    const summary = summarizeFlatGeobuf(bytes);
    const projected = projectedProblem(summary);
    if (projected) return { ok: false, reason: projected };
    return {
        ok: true,
        bytes,
        ...(summary ? { summary } : {}),
        fileName: assetFileName(file.name, "fgb"),
        mediaType: "application/flatgeobuf",
        kind: "flatgeobuf",
        // The plugin it needs is said once, by the badge of the Data tab.
        notices: [],
    };
}

/** The refusal of data that is not in longitudes and latitudes, or `null`. */
function projectedProblem(summary: JsonObject | null): Notice | null {
    const { bbox, crs } = readPlace(summary ?? undefined);
    if (!bbox || !isOffGlobe(bbox)) return null;
    const corner = `${Math.round(bbox[0])}, ${Math.round(bbox[1])}`;
    return { key: "studio.import.projected", params: { detail: crs ?? corner } };
}

/** What `file-import` can say, by code: each has its sentence in the studio's dictionaries. */
const CONVERT_CODES: ReadonlySet<string> = new Set([
    ...["noFile", "unsupported", "failed", "empty", "xml", "parse", "encoding", "more"],
    ...["noHeaders", "noGeoColumns", "csvRow", "rowCoordinates", "rowProjected", "rowAmbiguous"],
    ...["rowWktEmpty", "rowWkt", "waypoint", "trackSegment", "route", "overlays", "noGeometry"],
    ...["kmzTooLarge", "kmzNoKml", "kmz", "topojsonInvalid", "topojsonNoObjects"],
    "topojsonTooLarge",
]);

/** What a conversion said, in the reader's language — in its own words for a code unknown here. */
function converterNotices({ warnings, issues }: Converted): Notice[] {
    const codes = issues?.length === warnings.length ? issues : [];
    return warnings.map((text, i) => {
        const issue = codes[i];
        return issue && CONVERT_CODES.has(issue.code)
            ? { key: `studio.convert.${issue.code}`, params: issue.params }
            : { key: "studio.import.converterSaid", params: { text } };
    });
}

async function importConverted(
    file: DroppedFile,
    ext: string,
    budget: ImportBudget,
    deps: ImportDeps
): Promise<ImportResult> {
    const converted = await (deps.convert as NonNullable<ImportDeps["convert"]>)(file);
    const parsed = readCollection(converted.data);
    const notices = converterNotices(converted);
    // `convert` never rejects: a failure comes back as an empty collection and a warning.
    if (!parsed.collection || !featuresOf(parsed.collection).length) {
        return { ok: false, reason: { key: "studio.import.convertFailed" }, notices };
    }
    return geoJsonResult(
        file.name,
        parsed.collection,
        budget,
        [...notices, ...parsed.notices],
        ext
    );
}

async function importJson(file: DroppedFile, budget: ImportBudget): Promise<ImportResult> {
    const text = decodeText(await file.read());
    let dropped = 0;
    let value: unknown;
    try {
        // A reviver that returns `undefined` deletes the key: `__proto__` and its kin never
        // survive the parse, at any depth.
        value =
            text === null
                ? undefined
                : JSON.parse(text, (key: string, v: unknown) => {
                      if (!isUnsafeKey(key)) return v;
                      dropped += 1;
                      return undefined;
                  });
    } catch {
        value = undefined;
    }
    if (value === undefined) return { ok: false, reason: { key: "studio.import.badJson" } };
    const unsafe: Notice[] = dropped
        ? [{ key: "studio.import.unsafeKeys", params: { n: String(dropped) } }]
        : [];
    const parsed = readCollection(value);
    if (parsed.problem) return { ok: false, reason: parsed.problem };
    if (parsed.collection) {
        return geoJsonResult(file.name, parsed.collection, budget, [...unsafe, ...parsed.notices]);
    }
    // JSON that is no GeoJSON: kept as it is, for a `mapping` block to reshape.
    return {
        ok: true,
        bytes: new TextEncoder().encode(JSON.stringify(value)),
        fileName: assetFileName(file.name, "json"),
        mediaType: "application/json",
        kind: "json",
        notices: [...unsafe, { key: "studio.import.needsMapping" }],
    };
}

function geoJsonResult(
    name: string,
    collection: JsonObject,
    budget: ImportBudget,
    notices: Notice[],
    convertedFrom?: string
): ImportResult {
    const bytes = new TextEncoder().encode(JSON.stringify(collection));
    const summary = summarize(collection);
    const problem = sizeProblem(bytes.byteLength, budget) ?? projectedProblem(summary);
    if (problem) return { ok: false, reason: problem };
    return {
        ok: true,
        bytes,
        fileName: assetFileName(name, "geojson"),
        mediaType: "application/geo+json",
        kind: "geojson",
        ...(convertedFrom ? { convertedFrom } : {}),
        collection,
        summary,
        notices,
    };
}

/**
 * Reads a parsed value as GeoJSON features. A Feature alone is wrapped into a collection; a
 * value that is not GeoJSON at all comes back with neither collection nor problem.
 */
function readCollection(value: unknown): {
    collection?: JsonObject;
    problem?: Notice;
    notices: Notice[];
} {
    if (!value || typeof value !== "object" || Array.isArray(value)) return { notices: [] };
    const root = value as JsonObject;
    if (root.type === "Feature") {
        return readCollection({ type: "FeatureCollection", features: [root] });
    }
    if (root.type !== "FeatureCollection") return { notices: [] };
    if (!Array.isArray(root.features)) {
        return { problem: { key: "studio.import.badGeoJson" }, notices: [] };
    }
    const bad = root.features.findIndex((f) => !isFeature(f));
    if (bad >= 0) {
        return {
            problem: { key: "studio.import.badFeature", params: { n: String(bad + 1) } },
            notices: [],
        };
    }
    return { collection: root, notices: [] };
}

function isFeature(value: JsonValue): boolean {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    if (value.type !== "Feature") return false;
    const geometry = value.geometry;
    if (geometry === null) return true;
    if (!geometry || typeof geometry !== "object" || Array.isArray(geometry)) return false;
    return typeof geometry.type === "string" && GEOMETRY_TYPES.has(geometry.type);
}

function featuresOf(collection: JsonObject): JsonValue[] {
    return Array.isArray(collection.features) ? collection.features : [];
}

/** Decodes UTF-8 strictly: bytes that are not text give `null`, never replacement characters. */
function decodeText(buffer: ArrayBuffer): string | null {
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
        return null;
    }
}
