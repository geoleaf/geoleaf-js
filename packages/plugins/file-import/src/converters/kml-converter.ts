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
import type { Feature, Geometry } from "geojson";
import type { IFileConverter, ConvertResult } from "./i-converter.js";
import { boundedIssues, refused } from "./issues.js";
import { isReservedKey, plainTextDeep, toPlainText } from "./third-party-text.js";
import { parseXmlDocument, errorMessage } from "@geoleaf/host-runtime";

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

/** Folder levels a path names; below, a placemark carries the path of the last one named. */
const MAX_FOLDER_LEVELS = 32;

/** Longest folder path, in characters; a name that would pass it is left out, with what follows. */
const MAX_FOLDER_PATH_LENGTH = 1000;

/** The path down to one element of the file, and whether deeper folders still add to it. */
interface FolderPath {
    readonly text: string;
    readonly levels: number;
    readonly isFull: boolean;
}

/** The path of `el`, given its parent's: a named `<Folder>` adds its own name. */
function _pathBelow(parent: FolderPath, el: Element): FolderPath {
    if (parent.isFull || el.tagName !== "Folder") return parent;
    const name = toPlainText(_ownText(el, "name") ?? "");
    if (!name) return parent;
    const text = parent.text ? `${parent.text}/${name}` : name;
    if (parent.levels === MAX_FOLDER_LEVELS || text.length > MAX_FOLDER_PATH_LENGTH) {
        return { ...parent, isFull: true };
    }
    return { text, levels: parent.levels + 1, isFull: false };
}

/**
 * A reader of folder paths for one file, each folder read once.
 *
 * Climbing to the root from every placemark cost the depth times the number of placemarks: a
 * small file of nested folders froze the page.
 */
function _folderPathReader(): (placemark: Element) => string | undefined {
    const known = new Map<Element, FolderPath>();
    return (placemark) => {
        const unread: Element[] = [];
        let el = placemark.parentElement;
        while (el && !known.has(el)) {
            unread.push(el);
            el = el.parentElement;
        }
        let path = (el && known.get(el)) || { text: "", levels: 0, isFull: false };
        for (const step of unread.reverse()) {
            path = _pathBelow(path, step);
            known.set(step, path);
        }
        return path.text || undefined;
    };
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

// ─── Shape ────────────────────────────────────────────────────────────────────

/** Elements that hold placemarks: folders may nest as deep as the file likes. */
const CONTAINERS: ReadonlySet<string> = new Set([
    "kml",
    "Document",
    "Folder",
    "NetworkLinkControl",
    "Update",
    "Create",
    "Change",
    "Delete",
]);

/** Levels of elements a placemark, a style or a schema may hold. */
const MAX_ELEMENT_LEVELS = 64;

/**
 * Whether an element is a placemark or inside one.
 *
 * @param el - The element.
 * @param isHeld - Whether its parent is a placemark or inside one.
 * @throws RangeError when it is a placemark inside another.
 */
function _isInPlacemark(el: Element, isHeld: boolean): boolean {
    if (el.tagName !== "Placemark") return isHeld;
    if (isHeld) throw new RangeError("nested Placemark");
    return true;
}

/**
 * Refuses a placemark inside another, and elements nested past any real file.
 *
 * Every placemark is searched for its name, its times, its data and its geometry, down to its
 * last descendant: one held by another is searched again by each of those around it, and a small
 * file froze the page. Each element is looked at once here, whatever the nesting.
 *
 * @throws RangeError when the document is refused.
 */
function _assertShallow(doc: Document): void {
    const levels = new Map<Element, number>();
    const inPlacemark = new Set<Element>();
    for (const el of [...doc.getElementsByTagName("*")]) {
        const parent = el.parentElement;
        const above = (parent && levels.get(parent)) ?? 0;
        if (above > 0 || !CONTAINERS.has(el.tagName)) levels.set(el, above + 1);
        if (above >= MAX_ELEMENT_LEVELS) {
            throw new RangeError(`elements nested deeper than ${MAX_ELEMENT_LEVELS} levels`);
        }
        const isHeld = parent !== null && inPlacemark.has(parent);
        if (_isInPlacemark(el, isHeld)) inPlacemark.add(el);
    }
}

// ─── Main converter ───────────────────────────────────────────────────────────

/**
 * KML → GeoJSON converter.
 * Uses @tmcw/togeojson for geometry extraction, then enriches with
 * ExtendedData, folders, temporal info, and a name and description reduced to plain text.
 *
 * Never throws: a file that cannot be read gives an empty collection and a warning, and so does
 * one that nests a placemark in another.
 */
export const kmlConverter: IFileConverter = {
    formatName: "KML",

    convert(input: string | ArrayBuffer): ConvertResult {
        const kmlString = typeof input === "string" ? input : new TextDecoder().decode(input);

        if (!kmlString || kmlString.trim().length === 0) {
            return refused("empty", { format: "KML" });
        }

        const warnings = boundedIssues();

        try {
            const kmlDoc = parseXmlDocument(kmlString, "text/xml");

            const parseError = kmlDoc.getElementsByTagName("parsererror")[0];
            if (parseError) {
                return refused("xml", { detail: parseError.textContent ?? "" });
            }

            _assertShallow(kmlDoc);

            // Check for GroundOverlay (not convertible to vector)
            const overlays = kmlDoc.getElementsByTagName("GroundOverlay");
            if (overlays.length > 0) {
                warnings.push("overlays", { n: overlays.length });
            }

            // Base conversion via @tmcw/togeojson
            // ⚠️ `Geometry | null`: the library answers one feature per placemark, and a
            // placemark that is located nowhere comes back with `geometry: null`.
            const fc = kmlToGeoJSON(kmlDoc);

            // Everything the library wrote, for EVERY feature, whether or not a placemark is
            // paired with it below: the library is the one that knows which properties it writes.
            for (const feature of fc.features) {
                feature.properties = plainTextDeep(feature.properties ?? {}) as Record<
                    string,
                    unknown
                >;
            }

            // Enrich features with folder paths, temporal info, extended data
            const folderPathOf = _folderPathReader();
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
                const folder = folderPathOf(placemark);
                if (folder) feature.properties.folder = folder;

                // Temporal info
                const timeInfo = _extractTimeInfo(placemark);
                if (timeInfo.timeStart) feature.properties.timeStart = timeInfo.timeStart;
                if (timeInfo.timeEnd) feature.properties.timeEnd = timeInfo.timeEnd;
                if (timeInfo.timestamp) feature.properties.timestamp = timeInfo.timestamp;
            }

            // Dropped LAST, after the positional pairing above, which counts on one feature per
            // placemark. A layer is made of things that are somewhere: what is nowhere is
            // told to the user, not handed on as a feature the map cannot draw.
            const located = fc.features.filter(
                (feature): feature is Feature<Geometry> => feature.geometry !== null
            );
            const dropped = fc.features.length - located.length;
            if (dropped > 0) {
                warnings.push("noGeometry", { n: dropped });
            }

            return { data: { ...fc, features: located }, ...warnings.list() };
        } catch (err) {
            return refused("parse", { format: "KML", detail: errorMessage(err) });
        }
    },
};
