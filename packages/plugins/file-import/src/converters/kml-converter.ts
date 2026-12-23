/*!
 * GeoLeaf File Import Plugin — KML Converter
 * Converts KML (Keyhole Markup Language) XML to GeoJSON FeatureCollection.
 *
 * Uses @tmcw/togeojson for base conversion, then enriches:
 * - ExtendedData/SchemaData → custom properties
 * - Style stroke/fill → style properties
 * - Folders → folder property
 * - TimeSpan/TimeStamp → temporal properties
 * - Name, description and extended data → reduced to plain text, whether the description is
 *   written as text or as HTML (the library then hands it over as an object)
 * - GroundOverlay → warning (not convertible to vector)
 *
 * Extended data never takes the place of the name, the description, the folder or the times.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { Geometry, FeatureCollection } from "geojson";
import type { IFileConverter, ConvertResult } from "./i-converter.js";
import { emptyFC } from "./i-converter.js";
import { isReservedKey, plainTextDeep, toPlainText } from "./third-party-text.js";
import { parseXmlDocument } from "@geoleaf/host-runtime";

// @tmcw/togeojson — built-in TypeScript typings, zero runtime dependencies
import { kml as kmlToGeoJSON } from "@tmcw/togeojson";

// ─── Enrichment helpers ───────────────────────────────────────────────────────

/** Properties the converter computes: extended data named like one of them is not copied. */
const COMPUTED_KEYS: ReadonlySet<string> = new Set([
    "name",
    "description",
    "folder",
    "timeStart",
    "timeEnd",
    "timestamp",
]);

/** Extract folder path for a Placemark by walking up parent <Folder> elements. */
function _extractFolderPath(placemark: Element): string | undefined {
    const parts: string[] = [];
    let parent = placemark.parentElement;
    while (parent) {
        if (parent.tagName === "Folder") {
            const nameEl = parent.getElementsByTagName("name")[0];
            const name = toPlainText(nameEl?.textContent ?? "");
            if (name) parts.unshift(name);
        }
        parent = parent.parentElement;
    }
    return parts.length > 0 ? parts.join("/") : undefined;
}

/** Extract TimeSpan or TimeStamp from a Placemark. */
function _extractTimeInfo(placemark: Element): {
    timeStart?: string;
    timeEnd?: string;
    timestamp?: string;
} {
    const result: { timeStart?: string; timeEnd?: string; timestamp?: string } = {};

    const timeSpan = placemark.getElementsByTagName("TimeSpan")[0];
    if (timeSpan) {
        const begin = toPlainText(timeSpan.getElementsByTagName("begin")[0]?.textContent ?? "");
        const end = toPlainText(timeSpan.getElementsByTagName("end")[0]?.textContent ?? "");
        if (begin) result.timeStart = begin;
        if (end) result.timeEnd = end;
    }

    const timeStamp = placemark.getElementsByTagName("TimeStamp")[0];
    if (timeStamp) {
        const when = toPlainText(timeStamp.getElementsByTagName("when")[0]?.textContent ?? "");
        if (when) result.timestamp = when;
    }

    return result;
}

/** The names the ExtendedData of a Placemark gives its values (`Data` and `SimpleData`). */
function _extendedDataNames(placemark: Element): Set<string> {
    const names = new Set<string>();
    const extData = placemark.getElementsByTagName("ExtendedData")[0];
    if (!extData) return names;
    for (const tag of ["SimpleData", "Data"]) {
        for (const el of extData.getElementsByTagName(tag)) {
            const name = el.getAttribute("name");
            if (name) names.add(name);
        }
    }
    return names;
}

/** The text of the first child of `parent` named `tag` — a child, never a descendant. */
function _ownText(parent: Element, tag: string): string | undefined {
    for (const child of parent.children) {
        if (child.localName === tag) return child.textContent ?? "";
    }
    return undefined;
}

/**
 * Brings what the library copied from the file back to plain text, in place.
 *
 * The library writes the extended data over the properties it has just read, raw. Here a value
 * named like a property the converter computes is dropped, the others are reduced to text (and
 * dropped when nothing is left), and the name and description are read again from the Placemark's
 * own children. A description the library handed over in its object form ends as text too.
 */
function _normaliseProperties(props: Record<string, unknown>, placemark: Element): void {
    for (const key of _extendedDataNames(placemark)) {
        if (!Object.hasOwn(props, key)) continue;
        if (isReservedKey(key) || COMPUTED_KEYS.has(key)) {
            delete props[key];
        } else if (typeof props[key] === "string") {
            const text = toPlainText(props[key]);
            if (text) props[key] = text;
            else delete props[key];
        }
    }
    // The two keys are written by name, never through a variable: nothing a file says picks them.
    const name = _ownText(placemark, "name");
    if (name !== undefined) props.name = toPlainText(name);
    else if (Object.hasOwn(props, "name")) props.name = toPlainText(props.name);
    const description = _ownText(placemark, "description");
    if (description !== undefined) props.description = toPlainText(description);
    else if (Object.hasOwn(props, "description")) {
        props.description = toPlainText(props.description);
    }
}

// ─── Main converter ───────────────────────────────────────────────────────────

/**
 * KML → GeoJSON converter.
 * Uses @tmcw/togeojson for geometry extraction, then enriches with
 * ExtendedData, folders, temporal info, and a name and description reduced to plain text.
 *
 * Never throws: a file that cannot be read gives an empty collection and a warning.
 */
export const kmlConverter: IFileConverter = {
    formatName: "KML",

    convert(input: string | ArrayBuffer): ConvertResult {
        const kmlString = typeof input === "string" ? input : new TextDecoder().decode(input);

        if (!kmlString || kmlString.trim().length === 0) {
            return { data: emptyFC(), warnings: ["Empty KML input"] };
        }

        const warnings: string[] = [];

        try {
            const kmlDoc = parseXmlDocument(kmlString, "text/xml");

            const parseError = kmlDoc.getElementsByTagName("parsererror")[0];
            if (parseError) {
                return {
                    data: emptyFC(),
                    warnings: [`XML parsing error: ${parseError.textContent}`],
                };
            }

            // Check for GroundOverlay (not convertible to vector)
            const overlays = kmlDoc.getElementsByTagName("GroundOverlay");
            if (overlays.length > 0) {
                warnings.push(
                    `${overlays.length} GroundOverlay(s) found — raster overlays are not supported and were skipped`
                );
            }

            // Base conversion via @tmcw/togeojson
            const fc = kmlToGeoJSON(kmlDoc) as FeatureCollection<Geometry>;

            // Everything the library wrote, for EVERY feature, whether or not a placemark is
            // paired with it below: the library is the one that knows which properties it writes.
            for (const feature of fc.features) {
                feature.properties = plainTextDeep(feature.properties ?? {}) as Record<
                    string,
                    unknown
                >;
            }

            // Enrich features with folder paths, temporal info, extended data
            const placemarksArr = [...kmlDoc.getElementsByTagName("Placemark")];

            // Walk the features and pair each with its placemark; the pairing is positional,
            // so a missing counterpart ends the walk exactly as the old length guard did.
            for (const [i, feature] of fc.features.entries()) {
                const placemark = placemarksArr[i];
                if (!placemark) break;

                if (!feature.properties) feature.properties = {};

                // Third-party text first, so that what is computed below has the last word.
                _normaliseProperties(feature.properties, placemark);

                // Folder path
                const folder = _extractFolderPath(placemark);
                if (folder) feature.properties.folder = folder;

                // Temporal info
                const timeInfo = _extractTimeInfo(placemark);
                if (timeInfo.timeStart) feature.properties.timeStart = timeInfo.timeStart;
                if (timeInfo.timeEnd) feature.properties.timeEnd = timeInfo.timeEnd;
                if (timeInfo.timestamp) feature.properties.timestamp = timeInfo.timestamp;
            }

            return { data: fc, warnings };
        } catch (err) {
            return {
                data: emptyFC(),
                warnings: [`KML parsing error: ${(err as Error).message}`],
            };
        }
    },
};
