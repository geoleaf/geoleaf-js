/*!
 * GeoLeaf File Import Plugin — Conversion issues
 * What a conversion has to say, as a code with its values and as the English sentence.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { ConvertResult } from "./i-converter.js";
import { MAX_WARNINGS, emptyFC } from "./i-converter.js";

/** The English sentence of each issue; `{name}` takes the issue's value of that name. */
const SENTENCES = {
    noFile: "No file provided",
    unsupported: "Unsupported file format: {file}",
    failed: "Conversion failed for {file}: {detail}",
    empty: "Empty {format} input",
    xml: "XML parsing error: {detail}",
    parse: "{format} parsing error: {detail}",
    encoding: "Not UTF-8: read as {encoding}. Check the accents.",
    noHeaders: "No headers found in CSV",
    noGeoColumns:
        "No geographic columns detected. Expected lat/lng columns (lat, latitude, y, lng, lon, longitude, x) or WKT column (wkt, geom, geometry).",
    csvRow: "CSV row {row}: {detail}",
    rowCoordinates: "Row {row}: invalid coordinates, skipped",
    rowProjected:
        "Row {row}: coordinates outside the globe ({x}, {y}), skipped. Convert the file to EPSG:4326.",
    rowAmbiguous:
        "Row {row}: ambiguous coordinates, skipped. Commas separate both columns and decimals.",
    rowWktEmpty: "Row {row}: empty WKT, skipped",
    rowWkt: 'Row {row}: unsupported or invalid WKT "{wkt}", skipped',
    waypoint: "Waypoint {i}: invalid coordinates, skipped",
    trackSegment: "Track {i} segment {j}: no valid points, skipped",
    route: "Route {i}: no valid points, skipped",
    overlays: "{n} GroundOverlay(s) found — raster overlays are not supported and were skipped",
    noGeometry: "{n} placemark(s) without geometry were skipped",
    kmzTooLarge: "KMZ archive exceeds maximum decompressed size ({max} MB)",
    kmzNoKml: "No .kml file found inside KMZ archive",
    kmz: "KMZ decompression error: {detail}",
    topojsonInvalid: "Invalid TopoJSON: no 'objects' property found",
    topojsonNoObjects: "TopoJSON has no objects to convert",
    topojsonTooLarge:
        "TopoJSON refused: too many vertices once its arcs are expanded (more than {max})",
    more: "… and {n} more warning(s)",
} as const;

/** What an issue is about — stable, for a host that words it in its own language. */
export type ConvertIssueCode = keyof typeof SENTENCES;

/** One thing a conversion has to say. */
export interface ConvertIssue {
    /** What it is about. */
    readonly code: ConvertIssueCode;
    /** The values its sentence names — text taken from the file among them. */
    readonly params: Readonly<Record<string, string>>;
}

/** The values of an issue, as a converter gives them. */
type IssueParams = Readonly<Record<string, string | number>>;

/** Builds an issue, its values written as text. */
function _issue(code: ConvertIssueCode, params: IssueParams = {}): ConvertIssue {
    return {
        code,
        params: Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    };
}

/** The English sentence of an issue. */
function _sentence({ code, params }: ConvertIssue): string {
    return SENTENCES[code].replace(/\{(\w+)\}/g, (hole, name: string) => params[name] ?? hole);
}

/** The two forms of a list of issues, as a result carries them. */
function _both(issues: ConvertIssue[]): Pick<ConvertResult, "warnings" | "issues"> {
    return { warnings: issues.map(_sentence), issues };
}

/**
 * A result without a feature, and the reason.
 *
 * @param code - What went wrong.
 * @param params - The values its sentence names.
 * @returns An empty collection carrying that one issue.
 */
export function refused(code: ConvertIssueCode, params?: IssueParams): ConvertResult {
    return { data: emptyFC(), ..._both([_issue(code, params)]) };
}

/**
 * Puts an issue in front of those a result already carries.
 *
 * @param result - The result.
 * @param code - What the issue is about.
 * @param params - The values its sentence names.
 * @returns A new result; its `issues` are dropped when the converter gave warnings without them,
 *   since the two lists would no longer say the same things.
 */
export function withIssue(
    result: ConvertResult,
    code: ConvertIssueCode,
    params?: IssueParams
): ConvertResult {
    const first = _both([_issue(code, params)]);
    const warnings = result.warnings ?? [];
    const issues = result.issues ?? (warnings.length === 0 ? [] : undefined);
    return {
        data: result.data,
        warnings: [...first.warnings, ...warnings],
        ...(issues ? { issues: [...(first.issues ?? []), ...issues] } : {}),
    };
}

/** Where a converter writes what it has to say. */
export interface IssueSink {
    /** Records one issue. */
    push(code: ConvertIssueCode, params?: IssueParams): void;
}

/** An {@link IssueSink} that keeps the first issues and counts the others. */
interface BoundedIssues extends IssueSink {
    /**
     * The issues kept, followed by one counting those that were not — so each list holds
     * `max + 1` entries at most.
     */
    list(): Pick<ConvertResult, "warnings" | "issues">;
}

/**
 * Creates a sink that cannot grow with the file: a file of a million bad rows would otherwise
 * produce a million strings.
 *
 * @param max - Issues kept in full. Defaults to {@link MAX_WARNINGS}.
 * @returns The sink.
 */
export function boundedIssues(max: number = MAX_WARNINGS): BoundedIssues {
    const kept: ConvertIssue[] = [];
    let dropped = 0;
    return {
        push(code, params) {
            if (kept.length < max) kept.push(_issue(code, params));
            else dropped++;
        },
        list() {
            return _both(dropped > 0 ? [...kept, _issue("more", { n: dropped })] : [...kept]);
        },
    };
}
