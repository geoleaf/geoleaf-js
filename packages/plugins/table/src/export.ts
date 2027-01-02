/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table – Export Utilities
 * Pure export helpers: GeoJSON (existing), CSV, KML, GPX, Excel (lazy).
 */

import {
    downloadBlob,
    escapeXml,
    geometryParts,
    writeGpx,
    writtenPosition,
    writtenPositions,
    type WrittenGeometry,
    type WrittenPosition,
} from "@geoleaf/host-runtime";
import { mintFeatureIds, resolveFeatureId, syntheticRank, _str } from "./feature-id.js";
import { _g } from "./table-state.js";
import { readField } from "./view-model.js";
import { exportColumns } from "./export-columns.js";
import type { TableColumnDef } from "./types.js";
import { DEFAULTS } from "./config.js";

// Re-exported so `import { resolveFeatureId } from "./export.js"` keeps working
// for `table-api` and the existing test suites; the implementation is shared
// with the renderer to keep DOM ids and `_featureIdMap` keys in one space.
export { resolveFeatureId };

interface GeoJSONFeature {
    id?: string | number;
    properties?: Record<string, unknown>;
    geometry?: unknown;
}

/** Supported export formats. */
export type ExportFormat = "geojson" | "csv" | "kml" | "gpx" | "excel";

/** Options for tabular formats. */
export interface ExportOptions {
    /** CSV column separator. Default: ','. */
    csvSeparator?: "," | ";";
    /** Include geometry as a JSON column in CSV. Default: false. */
    csvIncludeGeometry?: boolean;
    /**
     * Column titles of a CSV or Excel file: those the table shows (`"labels"`, the default), or the
     * names of the source (`"fields"`), for a file another program reads.
     */
    exportHeaders?: "labels" | "fields";
    /** The layer's columns, whose titles are written. Read from the layer by an export. */
    columns?: readonly TableColumnDef[];
}

/**
 * Builds a GeoJSON FeatureCollection from an array of features.
 */
export function buildGeoJSONCollection(features: GeoJSONFeature[]): {
    type: string;
    features: unknown[];
} {
    return {
        type: "FeatureCollection",
        features: features.map((f) => ({
            type: "Feature",
            properties: f.properties || {},
            geometry: f.geometry || null,
        })),
    };
}

/** Hands a file over, through the save path every plugin shares. */
export function downloadFile(
    content: string | Uint8Array,
    filename: string,
    mimeType: string
): void {
    const part: BlobPart = typeof content === "string" ? content : (content.buffer as ArrayBuffer);
    void downloadBlob(new Blob([part], { type: mimeType }), filename);
}

/** Backward-compatible GeoJSON download (selection). */
export function downloadGeoJSON(geojson: unknown, layerId?: string): void {
    const json = JSON.stringify(geojson, null, 2);
    downloadFile(json, (layerId || "export") + "_selection.geojson", "application/geo+json");
}

/** A whole cell a spreadsheet could run. */
const RUNNABLE_CELL = /^(?:"*[=+@-]|[\t\r])/;
/** A whole cell that is one signed number, its decimal written with a point or a comma. */
const SIGNED_NUMBER = /^[+-](?=[.,]?\d)\d*(?:|[.,]\d*)(?:|e[+-]?\d+)$/i;
/** Where a part of a cell a spreadsheet could run starts: right after what may be a separator. */
const RUNNABLE_PART = /([,;|\t\r\n])"*[=+@-]/g;
/** Signed numbers and what separates them, with no operator between two of them: `-5]`, `-1,5;-2`. */
const SIGNED_NUMBERS =
    /^"*[+-][\d.,]+(?:|e[+-]?\d+)(?:|(?:[\s;|[\]{})"]|[,;|[]-(?=\d))(?:[\d\s.,;|[\]{})"]|[,;|[]-(?=\d))*)$/i;
/** A dash before plain words: a list mark (`- two items`), or one word (`-north`). */
const DASHED_WORDS = /^-(?: [\p{L}\p{M}\p{N} .,:;'’«»°?…]*|[\p{L}\p{M}\p{N}_]+)$/u;

/** What a spreadsheet may take for one cell: up to the same separator, or the end of the line. */
function _partFrom(text: string, start: number, separator: string): string {
    let end = start;
    while (end < text.length && !["\r", "\n", separator].includes(text.charAt(end))) end++;
    return text.slice(start, end);
}

/**
 * Keeps a spreadsheet from running a cell, or a part of one, as a formula.
 *
 * A cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return is evaluated by the
 * spreadsheet that opens the file: it is written behind an apostrophe, which the spreadsheet
 * reads as "this is text". A cell that is a NUMBER is left as it is — `-5` and `-0,75` are data,
 * and an apostrophe would turn them into text. The cell is judged whole: cut at its comma,
 * `-1,5+cmd|…` would pass for a number.
 *
 * So is what follows a `,`, a `;`, a `|`, a tab or a line break inside the cell: the reader
 * chooses the separator, not the file, and a file written with commas and opened with semicolons
 * makes a cell of its own of that part. Numbers are left there too, and so is a dash before plain
 * words: with no operator, parenthesis or reference behind it, there is nothing to run.
 */
function _neutraliseFormula(cell: string): string {
    const text = cell.replace(RUNNABLE_PART, (match: string, before: string, at: number) => {
        const part = _partFrom(cell, at + 1, before);
        const isPlain = SIGNED_NUMBERS.test(part) || DASHED_WORDS.test(part);
        return isPlain ? match : `${before}'${match.slice(1)}`;
    });
    return RUNNABLE_CELL.test(cell) && !SIGNED_NUMBER.test(cell) ? `'${text}` : text;
}

/**
 * Builds a CSV string with UTF-8 BOM (Excel Windows compatibility).
 *
 * A cell — or a column name — that a spreadsheet would run as a formula is written behind an
 * apostrophe, and so is the part of a cell that follows a separator, whichever one the
 * spreadsheet reads the file with; a number keeps its sign untouched, and a dash that opens a line
 * of plain words inside a cell stays a list mark.
 *
 * A moment whose zone is known is written in the reader's time, with its offset.
 *
 * @param features - The features to export; their properties become the columns.
 * @param options - Separator, column titles, and whether the geometry is written as a JSON column.
 * @returns The CSV document, CRLF line breaks.
 */
export function buildCSV(features: GeoJSONFeature[], options?: ExportOptions): string {
    const sep = options?.csvSeparator ?? DEFAULTS.csvSeparator;
    const includeGeom = options?.csvIncludeGeometry ?? DEFAULTS.csvIncludeGeometry;

    const allKeys = new Set<string>();
    for (const f of features) {
        if (f.properties) {
            for (const k of Object.keys(f.properties)) allKeys.add(k);
        }
    }
    const keys = Array.from(allKeys);
    if (includeGeom) keys.push("__geometry");

    const escCsv = (v: unknown): string => {
        const s = _neutraliseFormula(_str(v));
        if (s.includes(sep) || s.includes('"') || s.includes("\n") || s.includes("\r")) {
            return '"' + s.replaceAll('"', '""') + '"';
        }
        return s;
    };

    const { titles, cell } = exportColumns(keys, options);
    const rows: string[] = [titles.map(escCsv).join(sep)];
    for (const f of features) {
        rows.push(
            keys
                .map((k) => {
                    if (k === "__geometry") {
                        return escCsv(f.geometry ? JSON.stringify(f.geometry) : "");
                    }
                    return escCsv(cell(k, f.properties?.[k]));
                })
                .join(sep)
        );
    }
    // \uFEFF = UTF-8 BOM
    return "\uFEFF" + rows.join("\r\n");
}

/** What XML 1.0 forbids in a document, as `escapeXml` drops it: no CDATA section makes it legal. */
const NOT_XML = /(?![\t\n\r\x7f-\x9f])[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu;

/**
 * Text for a CDATA section: the `]]>` that would close it is split across two sections, and the
 * characters a document may not hold are dropped.
 */
function _cdata(text: string): string {
    return text.replace(NOT_XML, "").replaceAll("]]>", "]]]]><![CDATA[>");
}

/** A position as KML writes it: "lon,lat[,alt]". */
function _kmlPosition(p: WrittenPosition): string {
    return p.alt === undefined ? `${p.lon},${p.lat}` : `${p.lon},${p.lat},${p.alt}`;
}

/** Serializes a coordinate ring to a KML "lon,lat[,alt] …" string. */
function _kmlCoordStr(ring: unknown): string {
    return writtenPositions(ring).map(_kmlPosition).join(" ");
}

/** Renders a single KML <Polygon> from its rings (outer + optional holes). */
function _kmlPolygon(rings: unknown[]): string {
    const [outer, ...holes] = rings.map(
        (ring) => `<LinearRing><coordinates>${_kmlCoordStr(ring)}</coordinates></LinearRing>`
    );
    const inner = holes.map((hole) => `<innerBoundaryIs>${hole}</innerBoundaryIs>`).join("");
    return `<Polygon><outerBoundaryIs>${outer ?? ""}</outerBoundaryIs>${inner}</Polygon>`;
}

/** A KML <Point>, or nothing when the position is not a pair of numbers. */
function _kmlPoint(value: unknown, withAltitude: boolean): string {
    const p = writtenPosition(value);
    if (!p) return "";
    const text = withAltitude ? _kmlPosition(p) : `${p.lon},${p.lat}`;
    return `<Point><coordinates>${text}</coordinates></Point>`;
}

/** Converts a single geometry to its KML element string (empty if unsupported). */
function _geomToKml(geom: WrittenGeometry | null | undefined): string {
    if (!geom) return "";
    const { type, coordinates } = geom;
    if (type === "Point") return _kmlPoint(coordinates, true);
    if (type === "LineString")
        return `<LineString><coordinates>${_kmlCoordStr(coordinates)}</coordinates></LineString>`;
    if (type === "Polygon") return _kmlPolygon(geometryParts(coordinates));
    if (type === "MultiPoint") {
        const points = geometryParts(coordinates)
            .map((c) => _kmlPoint(c, false))
            .join("");
        return `<MultiGeometry>${points}</MultiGeometry>`;
    }
    if (type === "MultiLineString") {
        const lines = geometryParts(coordinates)
            .map((ls) => `<LineString><coordinates>${_kmlCoordStr(ls)}</coordinates></LineString>`)
            .join("");
        return `<MultiGeometry>${lines}</MultiGeometry>`;
    }
    if (type === "MultiPolygon") {
        const polys = geometryParts(coordinates)
            .map((poly) => _kmlPolygon(geometryParts(poly)))
            .join("");
        return `<MultiGeometry>${polys}</MultiGeometry>`;
    }
    return "";
}

/**
 * Builds a KML string from features (no external dependency).
 *
 * The attributes go into each placemark's description as text: nothing in them can close the
 * section that holds them. A position whose longitude or latitude is not a number is left out,
 * and a point that has none writes no geometry.
 *
 * @param features - The features to export.
 * @param layerId - The document's name.
 * @param ids - The name of each feature, aligned with `features`. Required for a SUBSET of a
 *   layer — a selection —, whose features already have their identifiers; omitted, `features`
 *   is taken for a whole layer and numbered as the table numbers it.
 * @returns The KML document.
 */
export function buildKML(
    features: GeoJSONFeature[],
    layerId?: string,
    ids: readonly string[] = mintFeatureIds(features)
): string {
    const placemarks = features
        .map((f, i) => {
            const name = escapeXml(ids[i] ?? "");
            const desc = _cdata(
                Object.entries(f.properties || {})
                    .map(([k, v]) => `${k}: ${_str(v)}`)
                    .join("\n")
            );
            return `  <Placemark>\n    <name>${name}</name>\n    <description><![CDATA[${desc}]]></description>\n    ${_geomToKml(f.geometry as WrittenGeometry | null | undefined)}\n  </Placemark>`;
        })
        .join("\n");

    return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n<Document>\n  <name>${escapeXml(layerId || "GeoLeaf Export")}</name>\n${placemarks}\n</Document>\n</kml>`;
}

/**
 * Builds a GPX string from features (no external dependency).
 *
 * A position whose longitude or latitude is not a number is left out; a point feature that has
 * none is not written at all.
 *
 * @param features - The features to export.
 * @param layerId - The document's name.
 * @param ids - The name of each feature, aligned with `features` — see {@link buildKML}.
 * @returns The GPX document.
 */
export function buildGPX(
    features: GeoJSONFeature[],
    layerId?: string,
    ids: readonly string[] = mintFeatureIds(features)
): string {
    const entities = features.flatMap((f, i) => {
        const geometry = f.geometry as WrittenGeometry | null | undefined;
        const description = JSON.stringify(f.properties || {});
        return geometry ? [{ name: ids[i] ?? "", description, geometry }] : [];
    });
    return writeGpx(entities, layerId || "GeoLeaf Export");
}

/** What GeoLeaf writes INTO the features to draw them: no attribute of the source. */
const INTERNAL_PROP = /^(symbolId|_syncStatus|_topoObjectName|_realtime.*)$/;

/** The features as the source gave them, without what GeoLeaf added to draw them. */
function _sourceFeatures(features: GeoJSONFeature[]): GeoJSONFeature[] {
    return features.map((f) => ({
        ...f,
        properties: Object.fromEntries(
            Object.entries(f.properties ?? {}).filter(([key]) => !INTERNAL_PROP.test(key))
        ),
    }));
}

/**
 * Names each entity of a KML or GPX file: the value of the layer's title field, else the
 * identifier the source gave it, else its rank behind the layer's name — never the internal
 * identifier the table gives a row without one, which meant nothing in another tool.
 */
function _entityNames(
    features: GeoJSONFeature[],
    layerId: string,
    ids: readonly string[]
): string[] {
    const layer = _g.GeoLeaf.GeoJSON?.getLayerById?.(layerId);
    const { attributes, capabilities, title } = layer?.config ?? {};
    const field = attributes?.titleField ?? capabilities?.["feature-info"]?.titleField;
    return features.map((feature, i) => {
        const named = field ? _str(readField(feature, field)).trim() : "";
        const id = ids[i] ?? "";
        const rank = syntheticRank(id);
        return named || (rank ? `${layer?.label || title || layerId} ${rank}` : id);
    });
}

/** The columns the table declares for a layer. */
function _columnsOf(layerId: string): readonly TableColumnDef[] {
    return _g.GeoLeaf.GeoJSON?.getLayerById?.(layerId)?.config?.table?.columns ?? [];
}

/**
 * Orchestrates download for all formats.
 * Excel is loaded lazily from the export-excel chunk.
 *
 * @param all - The features to export. What GeoLeaf added to them to draw them is left out.
 * @param format - The file's format.
 * @param layerId - The layer they come from; it names the file, and a KML or GPX document.
 * @param suffix - What of the layer is exported, at the end of the file's name.
 * @param options - Options of the tabular formats.
 * @param ids - The identifiers of the features, aligned with them. Required for a SUBSET of the
 *   layer; omitted, the features are numbered as a whole layer.
 */
export async function downloadFeatures(
    all: GeoJSONFeature[],
    format: ExportFormat,
    layerId: string,
    suffix: string,
    options?: ExportOptions,
    ids: readonly string[] = mintFeatureIds(all)
): Promise<void> {
    const base = (layerId || "export") + "_" + suffix;
    const features = _sourceFeatures(all);
    const names = _entityNames(features, layerId, ids);
    const tabular = { ...options, columns: _columnsOf(layerId) };
    switch (format) {
        case "geojson":
            downloadFile(
                JSON.stringify(buildGeoJSONCollection(features), null, 2),
                base + ".geojson",
                "application/geo+json"
            );
            break;
        case "csv":
            downloadFile(buildCSV(features, tabular), base + ".csv", "text/csv;charset=utf-8;");
            break;
        case "kml":
            downloadFile(
                buildKML(features, layerId, names),
                base + ".kml",
                "application/vnd.google-earth.kml+xml"
            );
            break;
        case "gpx":
            downloadFile(buildGPX(features, layerId, names), base + ".gpx", "application/gpx+xml");
            break;
        case "excel": {
            const mod = await import("./lazy/export-excel.js");
            const data = mod.buildExcelBuffer(features, tabular);
            downloadFile(
                data,
                base + ".xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            );
            break;
        }
    }
}
