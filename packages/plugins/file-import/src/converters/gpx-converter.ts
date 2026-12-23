/*!
 * GeoLeaf File Import Plugin — GPX Converter
 * Converts GPX (GPS Exchange Format) XML to GeoJSON FeatureCollection.
 *
 * Supports: waypoints <wpt>, tracks <trk>, routes <rte>, elevation <ele>,
 * timestamps <time>, metadata <metadata>, fields <cmt>/<src>/<type>/<link>,
 * Garmin extensions (speed, cadence, heart rate).
 *
 * Only the structure GPX defines is read: `<wpt>`, `<trk>`, `<rte>` and `<metadata>` as children
 * of the root, `<trkseg>` as children of a track, points as children of their segment or route,
 * and the fields of an element among its own children. An element nested elsewhere is ignored,
 * so no point is read twice. `<desc>` is reduced to plain text, a `<link>` is kept only when it
 * is an `http(s)` address, and an extension never takes the place of a property computed here.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { Feature, Geometry, Point, LineString } from "geojson";
import type {
    IFileConverter,
    ConvertResult,
    GeoJSONFeatureCollection,
    WarningSink,
} from "./i-converter.js";
import { boundedWarnings, emptyFC, isLatLon } from "./i-converter.js";
import { isReservedKey, safeWebLink, toPlainText } from "./third-party-text.js";
import { parseXmlDocument } from "@geoleaf/host-runtime";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** The children of `parent` named `tag`, whatever their namespace prefix. Never a descendant. */
function _children(parent: Element, tag: string): Element[] {
    const found: Element[] = [];
    for (const child of parent.children) {
        if (child.localName === tag) found.push(child);
    }
    return found;
}

/** The first child of `parent` named `tag`. */
function _child(parent: Element, tag: string): Element | undefined {
    for (const child of parent.children) {
        if (child.localName === tag) return child;
    }
    return undefined;
}

/**
 * The text of a direct child, reduced to plain text — every text of a GPX goes through here.
 *
 * 🛑 `textContent` is not plain text: markup written as entities (`&lt;img …&gt;`) survives the
 * XML parse as characters, and comes back whole. A host that wrote a name into its page ran it.
 */
function _getOptionalText(parent: Element, tag: string): string | undefined {
    return toPlainText(_child(parent, tag)?.textContent ?? "") || undefined;
}

/** The `<desc>` of an element, as plain text; an empty string without one. */
function _getDescription(parent: Element): string {
    return _getOptionalText(parent, "desc") ?? "";
}

function _getOptionalFloat(parent: Element, tag: string): number | undefined {
    const txt = _getOptionalText(parent, tag);
    if (txt == null) return undefined;
    const n = parseFloat(txt);
    return Number.isFinite(n) ? n : undefined;
}

/** Parse GPX <extensions> child elements into a flat record. */
function _parseExtensions(el: Element): Record<string, unknown> {
    const ext: Record<string, unknown> = {};
    // Guard the value rather than the collection length: same single branch, and it is the
    // one the compiler can follow (qualite Q5).
    const extEl = _child(el, "extensions");
    if (!extEl) return ext;

    const tags: string[] = [];

    for (const child of extEl.childNodes) {
        if (child.nodeType !== 1) continue;
        const childEl = child as Element;
        const localName = childEl.localName;
        if (isReservedKey(localName)) continue;
        const val = toPlainText(childEl.textContent ?? "");

        // Garmin TrackPointExtension fields
        if (localName === "speed" || localName === "hr" || localName === "cad") {
            const n = parseFloat(val);
            if (Number.isFinite(n)) ext[localName] = n;
        } else if (localName === "tag" || localName === "tags") {
            if (val) tags.push(val);
        } else if (val) {
            ext[localName] = val;
        }
    }
    if (tags.length > 0) ext.tags = tags;
    return ext;
}

/** Parse the <link> children to an array of {href, text, type}; only web addresses are kept. */
function _parseLinks(parent: Element): Array<{ href: string; text?: string; type?: string }> {
    const links: Array<{ href: string; text?: string; type?: string }> = [];
    for (const linkEl of _children(parent, "link")) {
        const href = safeWebLink(linkEl.getAttribute("href") ?? "");
        if (!href) continue;
        const text = _getOptionalText(linkEl, "text");
        const type = _getOptionalText(linkEl, "type");
        links.push({
            href,
            ...(text !== undefined && { text }),
            ...(type !== undefined && { type }),
        });
    }
    return links;
}

/** Compute elevation profile stats from an array of elevations. */
function _computeElevationProfile(elevations: number[]): {
    min: number;
    max: number;
    gain: number;
    loss: number;
} {
    let min = Infinity;
    let max = -Infinity;
    let gain = 0;
    let loss = 0;

    // Pairwise walk: the previous elevation is carried, not re-read from an index.
    let prev: number | undefined;
    for (const e of elevations) {
        if (e < min) min = e;
        if (e > max) max = e;
        if (prev !== undefined) {
            const diff = e - prev;
            if (diff > 0) gain += diff;
            else loss += Math.abs(diff);
        }
        prev = e;
    }

    return {
        min: Number.isFinite(min) ? min : 0,
        max: Number.isFinite(max) ? max : 0,
        gain: Math.round(gain * 100) / 100,
        loss: Math.round(loss * 100) / 100,
    };
}

// ─── Track point parsing (shared between <trk> and <rte>) ────────────────────

interface ParsedTrackPoint {
    coord: number[];
    elevation?: number;
    time?: string;
    extensions: Record<string, unknown>;
}

function _parseTrackPoints(points: readonly Element[]): ParsedTrackPoint[] {
    const result: ParsedTrackPoint[] = [];
    for (const pt of points) {
        const lat = parseFloat(pt.getAttribute("lat") || "");
        const lon = parseFloat(pt.getAttribute("lon") || "");
        if (!isLatLon(lat, lon)) continue;

        const ele = _getOptionalFloat(pt, "ele");
        const coord = ele != null ? [lon, lat, ele] : [lon, lat];
        const time = _getOptionalText(pt, "time");
        const extensions = _parseExtensions(pt);

        result.push({
            coord,
            ...(ele != null && { elevation: ele }),
            ...(time !== undefined && { time }),
            extensions,
        });
    }
    return result;
}

// ─── Waypoints ────────────────────────────────────────────────────────────────

function _processWaypoints(
    root: Element,
    features: Feature<Geometry>[],
    warnings: WarningSink
): void {
    // `.entries()` keeps the index the warnings and generated ids need, without paying a second
    // indexed read for the element itself (qualite Q5).
    for (const [i, wpt] of _children(root, "wpt").entries()) {
        const lat = parseFloat(wpt.getAttribute("lat") || "");
        const lon = parseFloat(wpt.getAttribute("lon") || "");

        if (!isLatLon(lat, lon)) {
            warnings.push(`Waypoint ${i}: invalid coordinates, skipped`);
            continue;
        }

        const ele = _getOptionalFloat(wpt, "ele");
        const coord = ele != null ? [lon, lat, ele] : [lon, lat];
        const ext = _parseExtensions(wpt);
        const links = _parseLinks(wpt);
        const name = _getOptionalText(wpt, "name");
        // An `<id>` extension is the one extension read on purpose: it names the waypoint.
        const id = (typeof ext.id === "string" && ext.id) || name || `wpt-${i}`;

        // The extensions first: what the converter computes below always has the last word.
        const properties: Record<string, unknown> = {
            ...ext,
            id,
            title: name || `Waypoint ${i + 1}`,
            description: _getDescription(wpt),
            symbol: _getOptionalText(wpt, "sym") ?? "",
            featureType: "waypoint",
        };

        // Optional GPX standard fields
        const cmt = _getOptionalText(wpt, "cmt");
        if (cmt) properties.comment = cmt;
        const src = _getOptionalText(wpt, "src");
        if (src) properties.source = src;
        const type = _getOptionalText(wpt, "type");
        if (type) properties.type = type;
        if (links.length > 0) properties.links = links;
        if (ele != null) properties.elevation = ele;

        const time = _getOptionalText(wpt, "time");
        if (time) properties.timestamp = time;

        const geometry: Point = { type: "Point", coordinates: coord };
        features.push({ type: "Feature", id, geometry, properties });
    }
}

// ─── Tracks ───────────────────────────────────────────────────────────────────

function _processTracks(root: Element, features: Feature<Geometry>[], warnings: WarningSink): void {
    for (const [i, trk] of _children(root, "trk").entries()) {
        const trkName = _getOptionalText(trk, "name");
        const trkDesc = _getDescription(trk);
        const ext = _parseExtensions(trk);
        const links = _parseLinks(trk);

        for (const [j, segment] of _children(trk, "trkseg").entries()) {
            const parsed = _parseTrackPoints(_children(segment, "trkpt"));

            if (parsed.length === 0) {
                warnings.push(`Track ${i} segment ${j}: no valid points, skipped`);
                continue;
            }

            const coordinates = parsed.map((p) => p.coord);
            const elevations = parsed.filter((p) => p.elevation != null).map((p) => p.elevation!);
            const timestamps = parsed.filter((p) => p.time != null).map((p) => p.time!);
            const fid = trkName ? `${trkName}-seg${j}` : `trk-${i}-seg${j}`;

            const properties: Record<string, unknown> = {
                ...ext,
                id: fid,
                title: trkName || `Track ${i + 1}`,
                description: trkDesc,
                featureType: "track",
                segmentIndex: j,
                pointCount: parsed.length,
            };

            if (elevations.length > 0) {
                properties.elevationProfile = _computeElevationProfile(elevations);
            }
            if (timestamps.length > 0) {
                properties.startTime = timestamps[0];
                properties.endTime = timestamps[timestamps.length - 1];
            }
            if (links.length > 0) properties.links = links;

            // Aggregate per-point Garmin extensions
            _aggregatePointExtensions(parsed, properties);

            const geometry: LineString = { type: "LineString", coordinates };
            features.push({ type: "Feature", id: fid, geometry, properties });
        }
    }
}

// ─── Routes ───────────────────────────────────────────────────────────────────

function _processRoutes(root: Element, features: Feature<Geometry>[], warnings: WarningSink): void {
    for (const [i, rte] of _children(root, "rte").entries()) {
        const rteName = _getOptionalText(rte, "name");
        const rteDesc = _getDescription(rte);
        const ext = _parseExtensions(rte);
        const links = _parseLinks(rte);
        const parsed = _parseTrackPoints(_children(rte, "rtept"));

        if (parsed.length === 0) {
            warnings.push(`Route ${i}: no valid points, skipped`);
            continue;
        }

        const coordinates = parsed.map((p) => p.coord);
        const elevations = parsed.filter((p) => p.elevation != null).map((p) => p.elevation!);
        const timestamps = parsed.filter((p) => p.time != null).map((p) => p.time!);
        const fid = rteName || `rte-${i}`;

        const properties: Record<string, unknown> = {
            ...ext,
            id: fid,
            title: rteName || `Route ${i + 1}`,
            description: rteDesc,
            featureType: "route",
            pointCount: parsed.length,
        };

        if (elevations.length > 0) {
            properties.elevationProfile = _computeElevationProfile(elevations);
        }
        if (timestamps.length > 0) {
            properties.startTime = timestamps[0];
            properties.endTime = timestamps[timestamps.length - 1];
        }
        if (links.length > 0) properties.links = links;

        const geometry: LineString = { type: "LineString", coordinates };
        features.push({ type: "Feature", id: fid, geometry, properties });
    }
}

/** The largest value of a non-empty list — a loop, since spreading a long list overflows the stack. */
function _maxOf(values: readonly number[]): number {
    let max = -Infinity;
    for (const value of values) {
        if (value > max) max = value;
    }
    return max;
}

// ─── Garmin extensions aggregation ────────────────────────────────────────────

function _aggregatePointExtensions(
    parsed: ParsedTrackPoint[],
    properties: Record<string, unknown>
): void {
    const speeds: number[] = [];
    const hrs: number[] = [];
    const cads: number[] = [];

    for (const pt of parsed) {
        if (typeof pt.extensions.speed === "number") speeds.push(pt.extensions.speed);
        if (typeof pt.extensions.hr === "number") hrs.push(pt.extensions.hr);
        if (typeof pt.extensions.cad === "number") cads.push(pt.extensions.cad);
    }

    if (speeds.length > 0) {
        properties.avgSpeed =
            Math.round((speeds.reduce((a, b) => a + b, 0) / speeds.length) * 100) / 100;
        properties.maxSpeed = _maxOf(speeds);
    }
    if (hrs.length > 0) {
        properties.avgHeartRate = Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length);
        properties.maxHeartRate = _maxOf(hrs);
    }
    if (cads.length > 0) {
        properties.avgCadence = Math.round(cads.reduce((a, b) => a + b, 0) / cads.length);
    }
}

// ─── Metadata ─────────────────────────────────────────────────────────────────

function _parseMetadata(root: Element): Record<string, unknown> | undefined {
    const metaEl = _child(root, "metadata");
    if (!metaEl) return undefined;

    const meta: Record<string, unknown> = {};
    const name = _getOptionalText(metaEl, "name");
    if (name) meta.name = name;
    const desc = _getDescription(metaEl);
    if (desc) meta.description = desc;
    const author = _child(metaEl, "author");
    if (author) meta.author = _getOptionalText(author, "name");
    const time = _getOptionalText(metaEl, "time");
    if (time) meta.time = time;
    const links = _parseLinks(metaEl);
    if (links.length > 0) meta.links = links;

    return Object.keys(meta).length > 0 ? meta : undefined;
}

// ─── Main converter ───────────────────────────────────────────────────────────

/**
 * GPX → GeoJSON converter.
 * Parses waypoints, tracks and routes with full enrichment:
 * elevation profiles, timestamps, metadata, Garmin extensions.
 *
 * Never throws: a file that cannot be read gives an empty collection and a warning. A point whose
 * latitude or longitude is outside the globe is skipped. At most `MAX_WARNINGS` warnings are
 * returned, then one line counting the others.
 */
export const gpxConverter: IFileConverter = {
    formatName: "GPX",

    convert(input: string | ArrayBuffer): ConvertResult {
        const gpxString = typeof input === "string" ? input : new TextDecoder().decode(input);

        if (!gpxString || gpxString.trim().length === 0) {
            return { data: emptyFC(), warnings: ["Empty GPX input"] };
        }

        const warnings = boundedWarnings();

        try {
            const gpxDoc = parseXmlDocument(gpxString, "text/xml");

            const parseError = gpxDoc.getElementsByTagName("parsererror")[0];
            if (parseError) {
                return {
                    data: emptyFC(),
                    warnings: [`XML parsing error: ${parseError.textContent}`],
                };
            }

            const features: Feature<Geometry>[] = [];

            const root = gpxDoc.documentElement;
            _processWaypoints(root, features, warnings);
            _processTracks(root, features, warnings);
            _processRoutes(root, features, warnings);

            const metadata = _parseMetadata(root);
            const fc: GeoJSONFeatureCollection = { type: "FeatureCollection", features };

            // Attach metadata as a foreign member (valid per RFC 7946 §6.1)
            if (metadata) (fc as unknown as Record<string, unknown>).metadata = metadata;

            return { data: fc, warnings: warnings.list() };
        } catch (err) {
            return {
                data: emptyFC(),
                warnings: [`GPX parsing error: ${(err as Error).message}`],
            };
        }
    },
};
