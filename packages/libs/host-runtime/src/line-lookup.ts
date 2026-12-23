/*!
 * @geoleaf/host-runtime — The line behind a clicked feature
 *
 * A click says which feature it hit and where, never its geometry. This finds the line again, in
 * the layer the map holds, with the altitudes its data carries.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getGeoLeaf } from "./host.js";
import { metresBetween, type LinePosition } from "./line-chain.js";

/** The feature a button of its card was pressed on. */
export interface LineTarget {
    /** Layer of the feature. */
    readonly layerId?: string;
    /** Its identifier, `null` when the click carried none: the data has no `id` property. */
    readonly featureId?: string | number | null;
    /** Where it was clicked. */
    readonly lngLat?: { readonly lat: number; readonly lng: number };
    /** The properties the button sends with it: what tells two lines apart that share a path. */
    readonly properties?: Record<string, unknown>;
}

/** The slice of a GeoJSON feature read here. */
export interface LineFeature {
    readonly id?: unknown;
    readonly properties?: Record<string, unknown> | null;
    readonly geometry?: LineGeometry | null;
}

/** The slice of a GeoJSON geometry read here. */
interface LineGeometry {
    readonly type?: string;
    readonly coordinates?: unknown;
    readonly geometries?: unknown;
}

/**
 * What the lookup answers.
 *
 * `not-a-line`: the feature is a point or a surface, an ordinary answer. `not-found`: nothing says
 * which feature was clicked — a vector-tile layer, whose features the core does not keep, or a
 * layer mixing lines and points without an `id` property.
 */
export type LineLookup =
    | {
          readonly ok: true;
          readonly feature: LineFeature;
          /** Each part of the line, two positions or more, in the order of the data. */
          readonly parts: readonly (readonly LinePosition[])[];
      }
    | { readonly ok: false; readonly reason: "not-found" | "not-a-line" };

/**
 * Reads a list of positions, dropping anything that is not one.
 *
 * @param coordinates A GeoJSON `LineString` coordinate array.
 * @returns The positions, in order.
 */
function positions(coordinates: unknown): LinePosition[] {
    if (!Array.isArray(coordinates)) return [];
    const out: LinePosition[] = [];
    for (const c of coordinates as unknown[]) {
        if (!Array.isArray(c)) continue;
        const [lon, lat, z] = c as unknown[];
        if (Number.isFinite(lon) && Number.isFinite(lat)) {
            // An altitude that is not a number is left out, and the position kept.
            const at = [lon as number, lat as number] as const;
            out.push(typeof z === "number" && Number.isFinite(z) ? [...at, z] : at);
        }
    }
    return out;
}

/**
 * The coordinate lists a geometry writes its line in, none when it is not a line.
 *
 * @param geometry The geometry.
 * @returns One list per part.
 */
function rawParts(geometry: LineGeometry): unknown[] {
    const { type, coordinates } = geometry;
    if (type === "LineString") return [coordinates];
    return type === "MultiLineString" && Array.isArray(coordinates) ? coordinates : [];
}

/**
 * The parts of a line, or `null` when the feature is not one.
 *
 * A collection holding a line is that line: data that writes a trail with its starting point as
 * one feature still describes a trail. Its points are left out, and a collection inside it too.
 *
 * @param feature The feature.
 * @returns One part for a `LineString`, several for a `MultiLineString`.
 */
export function linePartsOf(feature: LineFeature): LinePosition[][] | null {
    const { geometry } = feature;
    const members =
        geometry?.type === "GeometryCollection" && Array.isArray(geometry.geometries)
            ? (geometry.geometries as (LineGeometry | null)[])
            : [geometry];
    const parts = members
        .flatMap((member) => (member ? rawParts(member) : []))
        .map(positions)
        .filter((part) => part.length > 1);
    return parts.length > 0 ? parts : null;
}

/**
 * Distance from a point to a segment, in METRES, on a plane tangent at the point: exact enough to
 * tell which of two lines was clicked.
 *
 * @param at The point.
 * @param a One end of the segment.
 * @param b The other end.
 * @returns The distance.
 */
function metresToSegment(at: LinePosition, a: LinePosition, b: LinePosition): number {
    const shrink = Math.cos((at[1] * Math.PI) / 180);
    const ax = (a[0] - at[0]) * shrink;
    const ay = a[1] - at[1];
    const dx = (b[0] - a[0]) * shrink;
    const dy = b[1] - a[1];
    const length2 = dx * dx + dy * dy;
    const t = length2 > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length2)) : 0;
    return metresBetween(at, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
}

/**
 * Distance from a point to a line, in METRES.
 *
 * @param at The point.
 * @param parts The parts of the line.
 * @returns The distance to the nearest of them.
 */
function metresToLine(at: LinePosition, parts: readonly (readonly LinePosition[])[]): number {
    let best = Infinity;
    for (const part of parts) {
        for (let i = 1; i < part.length; i++) {
            const d = metresToSegment(at, part[i - 1] as LinePosition, part[i] as LinePosition);
            if (d < best) best = d;
        }
    }
    return best;
}

/**
 * Whether a click on the feature would have carried its identifier: the map promotes
 * `properties.id`, and that one only. An `id` at the root of the feature never reaches the click.
 */
function hasId(feature: LineFeature): boolean {
    return feature.properties?.["id"] != null;
}

/** Whether a feature holds every plain value the button sent. */
function holds(feature: LineFeature, sent: Record<string, unknown>): boolean {
    return Object.entries(sent).every(
        ([key, value]) => typeof value === "object" || feature.properties?.[key] === value
    );
}

/**
 * The line of a layer nearest to where it was clicked — for a click that carried no identifier.
 *
 * Circuits share paths: where two of them do, the click is on both, and the one whose properties the
 * button sent is the one of the card.
 *
 * ⚠️ Only among the features without an `id` property: a feature that had one would have come
 * with it. And only when all of those are lines: beside a point, the nearest line may not be what was
 * clicked, and leading someone to the start of another feature is worse than the clicked point.
 *
 * @param features The features of the layer.
 * @param at Where the click landed.
 * @param sent The properties the button sent, none when the profile lets none out.
 * @returns The lookup's answer.
 */
function nearestLine(
    features: readonly LineFeature[],
    at: LinePosition,
    sent: Record<string, unknown>
): LineLookup {
    const anonymous = features.filter((f) => !hasId(f) && holds(f, sent));
    let best: LineLookup | null = null;
    let bestDistance = Infinity;
    let lines = 0;
    for (const feature of anonymous) {
        const parts = linePartsOf(feature);
        if (!parts) continue;
        lines++;
        const distance = metresToLine(at, parts);
        if (!best || distance < bestDistance) {
            best = { ok: true, feature, parts };
            bestDistance = distance;
        }
    }
    if (!best) return { ok: false, reason: anonymous.length > 0 ? "not-a-line" : "not-found" };
    return lines < anonymous.length ? { ok: false, reason: "not-found" } : best;
}

/**
 * Finds the line behind a clicked feature, in the layer the map holds. No request is made.
 *
 * @param target The feature, as the card's button names it.
 * @returns The feature and the parts of its line, in the order of the data, or why there is none.
 * @example
 * const found = findLine({ layerId: "trails", featureId: 12 });
 * const line = found.ok ? sewLine(found.parts) : null;
 */
export function findLine(target: LineTarget): LineLookup {
    const { layerId, featureId, lngLat, properties = {} } = target;
    const layers = getGeoLeaf()?.Layers;
    if (!layers || !layerId) return { ok: false, reason: "not-found" };

    if (featureId !== null && featureId !== undefined) {
        const feature = layers.getFeatureById?.(layerId, featureId) as LineFeature | null;
        if (!feature) return { ok: false, reason: "not-found" };
        const parts = linePartsOf(feature);
        return parts ? { ok: true, feature, parts } : { ok: false, reason: "not-a-line" };
    }
    if (!lngLat) return { ok: false, reason: "not-found" };
    const features = (layers.getFeatures?.(layerId) ?? []) as readonly LineFeature[];
    return nearestLine(features, [lngLat.lng, lngLat.lat], properties);
}
