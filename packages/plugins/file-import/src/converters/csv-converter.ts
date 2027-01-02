/*!
 * GeoLeaf File Import Plugin — CSV Converter
 * Converts CSV/TSV data to GeoJSON FeatureCollection.
 *
 * Uses PapaParse for robust CSV parsing. The column separator is the one that makes the
 * geographic columns appear, and the decimal separator is read on the coordinates themselves:
 * a French spreadsheet writes `4,9372;-52,3260`, and both have to be recognised together.
 * Heuristic column detection for lat/lng or WKT geometry.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import Papa from "papaparse";
import type { Feature, Geometry, Point } from "geojson";
import type { IFileConverter, ConvertResult } from "./i-converter.js";
import { isLatLon } from "./i-converter.js";
import { boundedIssues, type IssueSink, refused } from "./issues.js";
import { errorMessage } from "@geoleaf/host-runtime";

// ─── Column detection heuristics ──────────────────────────────────────────────

const LAT_PATTERNS = ["lat", "latitude", "y", "lat_y", "coordy"];
const LNG_PATTERNS = ["lng", "lon", "long", "longitude", "x", "lng_x", "lon_x", "coordx"];
const WKT_PATTERNS = ["wkt", "geom", "geometry", "the_geom", "shape"];

interface GeoColumns {
    type: "latlng" | "wkt";
    latCol?: string;
    lngCol?: string;
    wktCol?: string;
}

function _detectGeoColumns(headers: string[]): GeoColumns | null {
    const lower = headers.map((h) => h.toLowerCase().trim());

    // Try lat/lng first
    // Branch on the resolved COLUMN, not on the index: `headers[-1]` is undefined anyway, so
    // this subsumes the `!== -1` test instead of duplicating it (qualite Q5).
    const latCol = headers[lower.findIndex((h) => LAT_PATTERNS.includes(h))];
    const lngCol = headers[lower.findIndex((h) => LNG_PATTERNS.includes(h))];
    if (latCol !== undefined && lngCol !== undefined) {
        return { type: "latlng", latCol, lngCol };
    }

    // Try WKT column
    const wktCol = headers[lower.findIndex((h) => WKT_PATTERNS.includes(h))];
    if (wktCol !== undefined) {
        return { type: "wkt", wktCol };
    }

    return null;
}

// ─── Minimal WKT POINT parser ─────────────────────────────────────────────────

/**
 * Parse a WKT POINT string to a GeoJSON Point geometry.
 * Only supports POINT (no multi-geometry for CSV rows).
 */
function _parseWktPoint(wkt: string): Point | null {
    // Justified suppression, not an unexamined one.
    //
    // `safe-regex` (behind this rule) is a STRUCTURAL heuristic: it raises the star height
    // for the optional third-coordinate group `(?:\s+([\d.eE+-]+))?` wrapping a `+`, and
    // reports it without checking whether the quantifiers can actually compete. Here they
    // cannot: `[\d.eE+-]` and `\s` are DISJOINT character sets, so every token boundary is
    // unambiguous — a space can only match `\s`, a digit only the class. Catastrophic
    // backtracking needs two quantifiers that can both claim the same character, and no
    // pair here can. Measured on adversarial inputs (400 KB of `"1 "` repeats, of digits,
    // and of whitespace, all without the closing paren): < 1 ms each, i.e. linear.
    //
    // ⚠️ This justification rests on that disjointness. Adding `\s`, `\w` or `.` to the
    // coordinate class would make the quantifiers overlap and make the rule RIGHT — re-run
    // the timing check before touching the class rather than carrying this comment over.
    // eslint-disable-next-line security/detect-unsafe-regex
    const match = wkt.match(/POINT\s*\(\s*([\d.eE+-]+)\s+([\d.eE+-]+)(?:\s+([\d.eE+-]+))?\s*\)/i);
    if (!match) return null;
    const x = parseFloat(match[1] ?? "");
    const y = parseFloat(match[2] ?? "");
    if (!isLatLon(y, x)) return null;
    const z = match[3] ? parseFloat(match[3]) : undefined;
    const coordinates = z != null && Number.isFinite(z) ? [x, y, z] : [x, y];
    return { type: "Point", coordinates };
}

// ─── Numbers and separators ───────────────────────────────────────────────────

/** Column separators tried in turn; the empty string lets PapaParse guess. */
const DELIMITERS = ["", ";", "\t", ",", "|"];

/** The characters of a decimal number; `Number` judges their order. */
const NUMERIC = /^[\d.,e+-]+$/i;

/** A number written whole, its decimals after a point or a comma; `NaN` for any other text. */
function _decimal(text: string): number {
    const bare = text.trim();
    return NUMERIC.test(bare) ? Number(bare.replace(",", ".")) : Number.NaN;
}

/**
 * Reads a coordinate WHOLE, or not at all: `parseFloat` stops at the first character it does not
 * know, so `4,9372` became 4 and the point moved by a hundred kilometres without a word.
 */
function _coordinate(text: string | undefined): number {
    return _decimal(
        (text ?? "")
            .trim()
            .replace(/^\u2212/, "-")
            .replace(/°$/, "")
    );
}

/** The header row read with one separator. */
function _headerOf(csv: string, delimiter: string): string[] {
    const options = { preview: 1, skipEmptyLines: true, delimiter };
    return Papa.parse<string[]>(csv, options).data[0] ?? [];
}

/** The separator whose header row names geographic columns; PapaParse's own guess when none does. */
function _delimiterOf(csv: string): string {
    return DELIMITERS.find((d) => _detectGeoColumns(_headerOf(csv, d)) !== null) ?? "";
}

// ─── Size ─────────────────────────────────────────────────────────────────────

/** Most columns a file may have. */
const MAX_COLUMNS = 2000;

/** Most cells a file may have, rows times columns. */
const MAX_CELLS = 5_000_000;

/** A data row: its values by column, and the ones that had no column to go to. */
type CsvRow = Record<string, string> & { __parsed_extra?: string[] };

/** Whether a row carries more values than there are columns: no value has a sure column then. */
function _overflows(row: CsvRow): boolean {
    return row.__parsed_extra?.some((value) => value.trim() !== "") === true;
}

/** Whether the coordinates of a file write their decimals after a comma. */
function _usesDecimalComma(rows: readonly CsvRow[], geoCols: GeoColumns): boolean {
    if (geoCols.type !== "latlng") return false;
    return rows.some((row) =>
        [geoCols.latCol, geoCols.lngCol].some((col) => {
            const value = row[col ?? ""];
            return value?.includes(",") === true && Number.isFinite(_decimal(value));
        })
    );
}

/**
 * Reads the rows, no further than `MAX_CELLS` cells.
 *
 * @throws RangeError when the file has more columns or more cells than that.
 */
function _parseRows(csv: string): Papa.ParseResult<CsvRow> {
    const delimiter = _delimiterOf(csv);
    const columns = _headerOf(csv, delimiter).length;
    if (columns > MAX_COLUMNS) throw new RangeError(`more than ${MAX_COLUMNS} columns`);
    const maxRows = Math.floor(MAX_CELLS / Math.max(1, columns));
    const parsed = Papa.parse<CsvRow>(csv, {
        header: true,
        delimiter,
        skipEmptyLines: true,
        dynamicTyping: false, // Keep as strings for explicit parsing
        preview: maxRows + 1,
    });
    if (parsed.meta.truncated || parsed.data.length > maxRows) {
        throw new RangeError(`more than ${MAX_CELLS} cells (rows × columns)`);
    }
    return parsed;
}

// ─── Main converter ───────────────────────────────────────────────────────────

/** Collects the column names used for geometry so they are excluded from feature properties. */
function _collectGeoColumnNames(geoCols: GeoColumns): Set<string> {
    const names = new Set<string>();
    if (geoCols.latCol) names.add(geoCols.latCol);
    if (geoCols.lngCol) names.add(geoCols.lngCol);
    if (geoCols.wktCol) names.add(geoCols.wktCol);
    return names;
}

/** Builds the geometry for a single CSV row (lat/lng or WKT), pushing a warning on failure. */
function _buildRowGeometry(
    row: CsvRow,
    geoCols: GeoColumns,
    rowIndex: number,
    warnings: IssueSink
): Geometry | null {
    const line = rowIndex + 1;
    if (geoCols.type === "latlng") {
        if (_overflows(row)) {
            warnings.push("rowAmbiguous", { row: line });
            return null;
        }
        const lat = _coordinate(row[geoCols.latCol!]);
        const lng = _coordinate(row[geoCols.lngCol!]);
        if (!isLatLon(lat, lng)) {
            // Two numbers, and no place on the globe: not a typing slip, another coordinate system.
            const isProjected = Number.isFinite(lat) && Number.isFinite(lng);
            if (isProjected) warnings.push("rowProjected", { row: line, x: lng, y: lat });
            else warnings.push("rowCoordinates", { row: line });
            return null;
        }
        return { type: "Point", coordinates: [lng, lat] };
    }
    if (geoCols.type === "wkt") {
        const wktVal = row[geoCols.wktCol!];
        if (!wktVal || !wktVal.trim()) {
            warnings.push("rowWktEmpty", { row: line });
            return null;
        }
        const geometry = _parseWktPoint(wktVal.trim());
        if (!geometry) {
            warnings.push("rowWkt", { row: line, wkt: wktVal.trim().substring(0, 50) });
            return null;
        }
        return geometry;
    }
    return null;
}

/** A zero ahead of another digit: `01053` is a code, `0.5` and `0` are numbers. */
const LEADING_ZERO = /^[+-]?0\d/;

/** Whether reading a text as a number would lose digits: those of a code, or of a long identifier. */
function _isCode(text: string): boolean {
    const bare = text.trim();
    return (
        LEADING_ZERO.test(bare) || (/^\d+$/.test(bare) && Number(bare) > Number.MAX_SAFE_INTEGER)
    );
}

/**
 * The columns of codes — a postal code, an INSEE code, an identifier — left as text WHOLE: one
 * value a number would shorten is enough. Judged value by value, `01053` stayed a text beside a
 * `75056` read as a number, and a join on the column found neither all nor none.
 */
function _codeColumns(rows: readonly CsvRow[], columns: ReadonlySet<string>): Set<string> {
    const codes = new Set<string>();
    for (const row of rows) {
        for (const [name, value] of _attributesOf(row, columns)) {
            if (!codes.has(name) && _isCode(value)) codes.add(name);
        }
    }
    return codes;
}

/**
 * The attributes a row really carries. Walking the row, not the columns: a short row costs what
 * it holds, however wide the header is.
 */
function _attributesOf(row: CsvRow, columns: ReadonlySet<string>): [string, string][] {
    // The values that had no column come as a list, under a name of PapaParse's own.
    return Object.entries<string | string[]>(row).filter(
        (entry): entry is [string, string] => columns.has(entry[0]) && typeof entry[1] === "string"
    );
}

/** How the attributes of a file are read: judged once, on all its rows. */
interface AttributeReading {
    attributeColumns: ReadonlySet<string>;
    codeColumns: ReadonlySet<string>;
    hasDecimalComma: boolean;
}

/**
 * Builds feature properties from the attribute columns, coercing numeric strings — those
 * written after a comma too, when the coordinates of the file are — but in the columns of codes.
 */
function _buildRowProperties(
    row: CsvRow,
    { attributeColumns, codeColumns, hasDecimalComma }: AttributeReading
): Record<string, unknown> {
    const properties: Record<string, unknown> = {};
    for (const [key, val] of _attributesOf(row, attributeColumns)) {
        if (val === "") continue;
        if (codeColumns.has(key)) {
            properties[key] = val;
            continue;
        }
        // Attempt numeric coercion
        const num = hasDecimalComma ? _decimal(val) : Number(val);
        properties[key] = Number.isFinite(num) && val.trim() !== "" ? num : val;
    }
    return properties;
}

/**
 * CSV/TSV → GeoJSON converter.
 * Finds the separator that names lat/lng or WKT columns, reads decimals after a point or a comma,
 * builds Point features with all other columns as properties — numbers read as such, except in a
 * column of codes, whose leading zeros are kept.
 *
 * Never throws. A row whose latitude or longitude is not a number inside the globe is skipped
 * with a warning, and so is a row with more values than columns: written with commas for both
 * the columns and the decimals, its coordinates cannot be told apart. At most `MAX_WARNINGS` warnings are
 * returned, then one line counting the others. A file of more than `MAX_COLUMNS` columns, or
 * `MAX_CELLS` cells, gives an empty collection and a warning.
 */
export const csvConverter: IFileConverter = {
    formatName: "CSV",

    convert(input: string | ArrayBuffer): ConvertResult {
        const csvString = typeof input === "string" ? input : new TextDecoder().decode(input);

        if (!csvString || csvString.trim().length === 0) {
            return refused("empty", { format: "CSV" });
        }

        const warnings = boundedIssues();

        try {
            const parsed = _parseRows(csvString);

            for (const err of parsed.errors) {
                // A row too long is judged below, by what it does to its coordinates; and the
                // separator PapaParse could not guess was chosen on the header.
                if (err.code === "TooManyFields" || err.code === "UndetectableDelimiter") continue;
                const row = err.row === undefined ? "?" : err.row + 1;
                warnings.push("csvRow", { row, detail: err.message });
            }

            const headers = parsed.meta.fields || [];
            if (headers.length === 0) {
                return refused("noHeaders");
            }

            const geoCols = _detectGeoColumns(headers);
            if (!geoCols) return refused("noGeoColumns");

            const geoColumnNames = _collectGeoColumnNames(geoCols);
            const attributeColumns = new Set(headers.filter((name) => !geoColumnNames.has(name)));
            const reading = {
                attributeColumns,
                codeColumns: _codeColumns(parsed.data, attributeColumns),
                hasDecimalComma: _usesDecimalComma(parsed.data, geoCols),
            };

            const features: Feature<Geometry>[] = [];

            for (const [i, rowData] of parsed.data.entries()) {
                const geometry = _buildRowGeometry(rowData, geoCols, i, warnings);
                if (!geometry) continue;

                features.push({
                    type: "Feature",
                    geometry,
                    properties: _buildRowProperties(rowData, reading),
                });
            }

            return { data: { type: "FeatureCollection", features }, ...warnings.list() };
        } catch (err) {
            return refused("parse", { format: "CSV", detail: errorMessage(err) });
        }
    },
};
