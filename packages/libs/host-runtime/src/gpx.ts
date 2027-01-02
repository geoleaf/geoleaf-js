/*!
 * @geoleaf/host-runtime — Writing GPX
 *
 * One writer for every plugin that lets a track leave the map: the table's entities, a computed
 * itinerary, a circuit. Coordinates come from data sources, so every one of them is judged before
 * it is written.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** A position ready to be written: finite numbers only. */
export interface WrittenPosition {
    readonly lon: number;
    readonly lat: number;
    /** Absent when the source has none, or one that is not a finite number. */
    readonly alt?: number;
}

/** A geometry as a source gives it: its coordinates are judged position by position. */
export interface WrittenGeometry {
    readonly type?: string;
    readonly coordinates?: unknown;
}

/** One element of a GPX file. */
export interface GpxEntity {
    readonly name: string;
    /** Free text. Absent, no description is written. */
    readonly description?: string;
    readonly geometry: WrittenGeometry;
}

/** What XML 1.0 forbids in a document: control characters, half a surrogate pair, U+FFFE, U+FFFF. */
const NOT_XML = /(?![\t\n\r\x7f-\x9f])[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu;

/**
 * Escapes XML special characters (quotes included) for text and attribute content.
 *
 * The characters XML 1.0 forbids — control characters, an isolated half of a surrogate pair,
 * U+FFFE and U+FFFF — are dropped: no escape makes them legal, and a single one in an attribute of a third-party source makes the whole document unreadable.
 *
 * @param text Any text.
 * @returns What can be written between tags or in a quoted attribute.
 */
export function escapeXml(text: string): string {
    return text
        .replace(NOT_XML, "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
}

/** A finite number, from a number or from a string that writes one — `null` otherwise. */
function finite(value: unknown): number | null {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value !== "string" || value.trim() === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

/**
 * A position as numbers, or `null` when its longitude or latitude is not one.
 *
 * Coordinates are written between tags and inside attributes: only what was read as a number is
 * ever written, so a coordinate cannot carry markup. An altitude that is not a number is dropped,
 * the position kept.
 *
 * @param value A GeoJSON position, or anything.
 * @returns The position, or `null`.
 */
export function writtenPosition(value: unknown): WrittenPosition | null {
    if (!Array.isArray(value)) return null;
    const c: unknown[] = value;
    const lon = finite(c[0]);
    const lat = finite(c[1]);
    if (lon === null || lat === null) return null;
    const alt = finite(c[2]);
    return alt === null ? { lon, lat } : { lon, lat, alt };
}

/**
 * The positions of a line or ring that are numbers — the others are left out.
 *
 * @param value A GeoJSON list of positions, or anything.
 * @returns The positions, in order.
 */
export function writtenPositions(value: unknown): WrittenPosition[] {
    return geometryParts(value).flatMap((item) => writtenPosition(item) ?? []);
}

/**
 * The members of a multi-geometry.
 *
 * @param value Its coordinates.
 * @returns The members, none when it is not a list.
 */
export function geometryParts(value: unknown): unknown[] {
    return Array.isArray(value) ? (value as unknown[]) : [];
}

/** Serializes a position to a GPX <trkpt>. */
function trackPoint(p: WrittenPosition): string {
    const ele = p.alt === undefined ? "" : `<ele>${p.alt}</ele>`;
    return `      <trkpt lat="${p.lat}" lon="${p.lon}">${ele}</trkpt>`;
}

/** A GPX <trkseg> over the positions of a line that are numbers. */
function trackSegment(line: unknown): string {
    return `    <trkseg>\n${writtenPositions(line).map(trackPoint).join("\n")}\n    </trkseg>`;
}

/**
 * The GPX element (wpt / trk / rte) of one entity — nothing for a point whose position is not a
 * pair of numbers. A surface is written as a route over its exterior ring.
 */
function gpxElement({ name, description, geometry }: GpxEntity): string {
    const { type, coordinates } = geometry;
    const desc = description === undefined ? "" : `    <desc>${escapeXml(description)}</desc>\n`;
    const element = (tag: string, attributes: string, content: string): string =>
        `  <${tag}${attributes}>\n    <name>${escapeXml(name)}</name>\n${desc}${content}  </${tag}>`;

    if (type === "Point") {
        const p = writtenPosition(coordinates);
        return p ? element("wpt", ` lat="${p.lat}" lon="${p.lon}"`, "") : "";
    }
    if (type === "LineString") return element("trk", "", `${trackSegment(coordinates)}\n`);
    if (type === "MultiLineString") {
        const segments = geometryParts(coordinates).map(trackSegment).join("\n");
        return element("trk", "", `${segments}\n`);
    }

    let ring: unknown = coordinates;
    if (type === "MultiPolygon") ring = geometryParts(geometryParts(coordinates)[0])[0];
    else if (type === "Polygon") ring = geometryParts(coordinates)[0];
    const points = writtenPositions(ring)
        .map((p) => `    <rtept lat="${p.lat}" lon="${p.lon}"></rtept>`)
        .join("\n");
    return element("rte", "", `${points}\n`);
}

/**
 * Writes a GPX 1.1 document.
 *
 * Entities are written in the order given; the format wants waypoints before tracks, which is the
 * caller's to arrange. A position whose longitude or latitude is not a number is left out, and a
 * point that has none is not written at all.
 *
 * @param entities What to write.
 * @param title The document's name.
 * @param credits Who made the data, as plain text; in the document's own description.
 * @returns The document.
 * @example
 * writeGpx(
 *     [{ name: "Loop", geometry: { type: "LineString", coordinates: [[6, 45, 900], [6.1, 45]] } }],
 *     "Loop",
 *     ["© OpenStreetMap contributors"]
 * );
 */
export function writeGpx(
    entities: readonly GpxEntity[],
    title: string,
    credits: readonly string[] = []
): string {
    const elements = entities.map(gpxElement).filter((element) => element !== "");
    const desc = credits.length > 0 ? `<desc>${escapeXml(credits.join(" — "))}</desc>` : "";
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="GeoLeaf" xmlns="http://www.topografix.com/GPX/1/1">\n  <metadata><name>${escapeXml(title)}</name>${desc}</metadata>\n${elements.join("\n")}\n</gpx>`;
}
