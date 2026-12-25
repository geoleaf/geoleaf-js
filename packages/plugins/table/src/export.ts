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

import { mintFeatureIds, resolveFeatureId, syntheticRank, _str } from "./feature-id.js";
import { _g } from "./table-state.js";
import { readField } from "./view-model.js";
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

/**
 * Minimal geometry shape read by the KML/GPX writers. Its coordinates are `unknown` on purpose:
 * they come from a data source, and every position is judged by {@link _position} before it is
 * written.
 */
interface ExportGeometry {
    type?: string;
    coordinates?: unknown;
}

/** A position ready to be written: finite numbers only. */
interface Position {
    readonly lon: number;
    readonly lat: number;
    /** Absent when the source has none, or one that is not a finite number. */
    readonly alt?: number;
}

/** Supported export formats. */
export type ExportFormat = "geojson" | "csv" | "kml" | "gpx" | "excel";

/** Options for tabular formats. */
export interface ExportOptions {
    /** CSV column separator. Default: ','. */
    csvSeparator?: "," | ";";
    /** Include geometry as a JSON column in CSV. Default: false. */
    csvIncludeGeometry?: boolean;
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

/** Generic browser file download. */
export function downloadFile(
    content: string | Uint8Array,
    filename: string,
    mimeType: string
): void {
    const part: BlobPart = typeof content === "string" ? content : (content.buffer as ArrayBuffer);
    const blob = new Blob([part], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

/** Backward-compatible GeoJSON download (selection). */
export function downloadGeoJSON(geojson: unknown, layerId?: string): void {
    const json = JSON.stringify(geojson, null, 2);
    downloadFile(json, (layerId || "export") + "_selection.geojson", "application/geo+json");
}

/**
 * Is a signed cell a number written as text — `-5`, `+3.2`, `-0,75`, `-1.5e-3`?
 *
 * @param cell - A cell that starts with `+` or `-`.
 */
function _isSignedNumber(cell: string): boolean {
    const [mantissa = "", exponent, ...rest] = cell.slice(1).replace(",", ".").split(/e/i);
    if (rest.length > 0 || !/^[\d.]+$/.test(mantissa)) return false;
    if (exponent !== undefined && !/^[+-]?\d+$/.test(exponent)) return false;
    return Number.isFinite(Number(mantissa));
}

/**
 * Keeps a spreadsheet from running a cell as a formula.
 *
 * A cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return is evaluated by the
 * spreadsheet that opens the file: it is written behind an apostrophe, which the spreadsheet
 * reads as "this is text". A cell that is a NUMBER is left as it is — `-5` and `+3.2` are data,
 * and an apostrophe would turn them into text.
 */
function _neutraliseFormula(cell: string): string {
    const first = cell.charAt(0);
    if (first === "+" || first === "-") return _isSignedNumber(cell) ? cell : "'" + cell;
    return first === "=" || first === "@" || first === "\t" || first === "\r" ? "'" + cell : cell;
}

/**
 * Builds a CSV string with UTF-8 BOM (Excel Windows compatibility).
 *
 * A cell — or a column name — that a spreadsheet would run as a formula is written behind an
 * apostrophe; a number keeps its sign untouched.
 *
 * @param features - The features to export; their properties become the columns.
 * @param options - Separator, and whether the geometry is written as a JSON column.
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

    const rows: string[] = [keys.map(escCsv).join(sep)];
    for (const f of features) {
        rows.push(
            keys
                .map((k) => {
                    if (k === "__geometry") {
                        return escCsv(f.geometry ? JSON.stringify(f.geometry) : "");
                    }
                    return escCsv(f.properties?.[k]);
                })
                .join(sep)
        );
    }
    // \uFEFF = UTF-8 BOM
    return "\uFEFF" + rows.join("\r\n");
}

/** Escapes XML special chars (incl. quotes) for text and attribute content. */
function _escXml(s: string): string {
    return s
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
}

/** Text for a CDATA section: the `]]>` that would close it is split across two sections. */
function _cdata(text: string): string {
    return text.replaceAll("]]>", "]]]]><![CDATA[>");
}

/** A finite number, from a number or from a string that writes one — `null` otherwise. */
function _finite(value: unknown): number | null {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value !== "string" || value.trim() === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

/**
 * A position as numbers, or `null` when its longitude or latitude is not one.
 *
 * Coordinates come from a data source and are written between tags and inside attributes: only
 * what {@link _finite} read as a number is ever written, so a coordinate cannot carry markup.
 * An altitude that is not a number is dropped, the position kept.
 */
function _position(value: unknown): Position | null {
    if (!Array.isArray(value)) return null;
    const c: unknown[] = value;
    const lon = _finite(c[0]);
    const lat = _finite(c[1]);
    if (lon === null || lat === null) return null;
    const alt = _finite(c[2]);
    return alt === null ? { lon, lat } : { lon, lat, alt };
}

/** The positions of a line or ring that are numbers — the others are left out. */
function _positions(value: unknown): Position[] {
    if (!Array.isArray(value)) return [];
    const out: Position[] = [];
    for (const item of value as unknown[]) {
        const position = _position(item);
        if (position) out.push(position);
    }
    return out;
}

/** The members of a multi-geometry, or none when it is not a list. */
function _parts(value: unknown): unknown[] {
    return Array.isArray(value) ? (value as unknown[]) : [];
}

/** A position as KML writes it: "lon,lat[,alt]". */
function _kmlPosition(p: Position): string {
    return p.alt === undefined ? `${p.lon},${p.lat}` : `${p.lon},${p.lat},${p.alt}`;
}

/** Serializes a coordinate ring to a KML "lon,lat[,alt] …" string. */
function _kmlCoordStr(ring: unknown): string {
    return _positions(ring).map(_kmlPosition).join(" ");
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
    const p = _position(value);
    if (!p) return "";
    const text = withAltitude ? _kmlPosition(p) : `${p.lon},${p.lat}`;
    return `<Point><coordinates>${text}</coordinates></Point>`;
}

/** Converts a single geometry to its KML element string (empty if unsupported). */
function _geomToKml(geom: ExportGeometry | null | undefined): string {
    if (!geom) return "";
    const { type, coordinates } = geom;
    if (type === "Point") return _kmlPoint(coordinates, true);
    if (type === "LineString")
        return `<LineString><coordinates>${_kmlCoordStr(coordinates)}</coordinates></LineString>`;
    if (type === "Polygon") return _kmlPolygon(_parts(coordinates));
    if (type === "MultiPoint") {
        const points = _parts(coordinates)
            .map((c) => _kmlPoint(c, false))
            .join("");
        return `<MultiGeometry>${points}</MultiGeometry>`;
    }
    if (type === "MultiLineString") {
        const lines = _parts(coordinates)
            .map((ls) => `<LineString><coordinates>${_kmlCoordStr(ls)}</coordinates></LineString>`)
            .join("");
        return `<MultiGeometry>${lines}</MultiGeometry>`;
    }
    if (type === "MultiPolygon") {
        const polys = _parts(coordinates)
            .map((poly) => _kmlPolygon(_parts(poly)))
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
            const name = _escXml(ids[i] ?? "");
            const desc = _cdata(
                Object.entries(f.properties || {})
                    .map(([k, v]) => `${k}: ${_str(v)}`)
                    .join("\n")
            );
            return `  <Placemark>\n    <name>${name}</name>\n    <description><![CDATA[${desc}]]></description>\n    ${_geomToKml(f.geometry as ExportGeometry | null | undefined)}\n  </Placemark>`;
        })
        .join("\n");

    return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n<Document>\n  <name>${_escXml(layerId || "GeoLeaf Export")}</name>\n${placemarks}\n</Document>\n</kml>`;
}

/** Serializes a position to a GPX <trkpt>. */
function _gpxTrkpt(p: Position): string {
    const ele = p.alt === undefined ? "" : `<ele>${p.alt}</ele>`;
    return `      <trkpt lat="${p.lat}" lon="${p.lon}">${ele}</trkpt>`;
}

/** A GPX <trkseg> over the positions of a line that are numbers. */
function _gpxTrkseg(line: unknown): string {
    return `    <trkseg>\n${_positions(line).map(_gpxTrkpt).join("\n")}\n    </trkseg>`;
}

/**
 * Builds the GPX element (wpt / trk / rte) for one feature — or nothing for a point whose
 * position is not a pair of numbers.
 * Polygon / MultiPolygon / MultiPoint are exported as a route over the exterior ring.
 */
function _gpxElementForFeature(geom: ExportGeometry, name: string, desc: string): string {
    const { type, coordinates } = geom;
    const element = (tag: string, attributes: string, content: string): string =>
        `  <${tag}${attributes}>\n    <name>${name}</name>\n    <desc>${desc}</desc>\n${content}  </${tag}>`;

    if (type === "Point") {
        const p = _position(coordinates);
        return p ? element("wpt", ` lat="${p.lat}" lon="${p.lon}"`, "") : "";
    }
    if (type === "LineString") return element("trk", "", `${_gpxTrkseg(coordinates)}\n`);
    if (type === "MultiLineString") {
        return element("trk", "", `${_parts(coordinates).map(_gpxTrkseg).join("\n")}\n`);
    }

    let ring: unknown = coordinates;
    if (type === "MultiPolygon") ring = _parts(_parts(coordinates)[0])[0];
    else if (type === "Polygon") ring = _parts(coordinates)[0];
    const rtepts = _positions(ring)
        .map((p) => `    <rtept lat="${p.lat}" lon="${p.lon}"></rtept>`)
        .join("\n");
    return element("rte", "", `${rtepts}\n`);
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
    const elements: string[] = [];
    for (const [i, f] of features.entries()) {
        const geom = f.geometry as ExportGeometry | null | undefined;
        if (!geom) continue;
        const name = _escXml(ids[i] ?? "");
        const desc = _escXml(JSON.stringify(f.properties || {}));
        const element = _gpxElementForFeature(geom, name, desc);
        if (element !== "") elements.push(element);
    }

    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="GeoLeaf" xmlns="http://www.topografix.com/GPX/1/1">\n  <metadata><name>${_escXml(layerId || "GeoLeaf Export")}</name></metadata>\n${elements.join("\n")}\n</gpx>`;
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
    switch (format) {
        case "geojson":
            downloadFile(
                JSON.stringify(buildGeoJSONCollection(features), null, 2),
                base + ".geojson",
                "application/geo+json"
            );
            break;
        case "csv":
            downloadFile(buildCSV(features, options), base + ".csv", "text/csv;charset=utf-8;");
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
            const data = mod.buildExcelBuffer(features);
            downloadFile(
                data,
                base + ".xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            );
            break;
        }
    }
}
