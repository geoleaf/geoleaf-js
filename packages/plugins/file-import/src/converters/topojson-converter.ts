/*!
 * GeoLeaf File Import Plugin — TopoJSON Converter
 * Converts TopoJSON topology to GeoJSON FeatureCollection.
 *
 * Uses topojson-client to convert topology objects,
 * merges all objects into a single FeatureCollection.
 *
 * A topology shares its arcs: a small file may cite one arc thousands of times and expand to
 * hundreds of millions of vertices. The vertices are counted before the library is called, and a
 * topology past `MAX_TOPOJSON_VERTICES` is refused.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import * as topojsonClient from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, Geometry } from "geojson";
import type { IFileConverter, ConvertResult } from "./i-converter.js";
import { refused } from "./issues.js";
import { errorMessage } from "@geoleaf/host-runtime";

/** Most vertices a topology may expand to. */
export const MAX_TOPOJSON_VERTICES = 2_000_000;

/** The list the decoder is about to walk; anything else — a text, an object with a `length` — throws. */
function _list(value: unknown, what: string): unknown[] {
    if (!Array.isArray(value)) throw new TypeError(`${what} is not a list`);
    return value as unknown[];
}

/**
 * What decoding one position costs, in vertices: one, and more when it carries more numbers than
 * a position has, since each of them is copied.
 */
function _positionWeight(position: unknown): number {
    return Math.max(1, Math.ceil(_list(position, "a position").length / 4));
}

/** What the positions of a list cost together. */
function _positionsWeight(positions: unknown, what: string): number {
    return _list(positions, what).reduce<number>((sum, p) => sum + _positionWeight(p), 0);
}

/**
 * A reader of the cost of what a geometry cites: an arc's index, or lists of them. Each arc is
 * weighed once.
 *
 * 🛑 The decoder indexes the arcs with whatever it finds: a text `"0"` names the first one as
 * well as the number does. A reference that is not a whole number is refused, not skipped.
 */
function _citedWeight(topology: Topology): (reference: unknown) => number {
    const arcs: readonly unknown[] = Array.isArray(topology.arcs) ? topology.arcs : [];
    const known = new Map<number, number>();
    return (reference) => {
        if (typeof reference !== "number" || !Number.isInteger(reference)) {
            throw new TypeError("an arc reference is not an integer");
        }
        const index = reference < 0 ? ~reference : reference;
        let weight = known.get(index);
        if (weight === undefined) {
            weight = _positionsWeight(arcs[index], `arc ${index}`);
            known.set(index, weight);
        }
        return weight;
    };
}

/**
 * Counts the vertices the objects of a topology expand to, without building any geometry.
 * Stops as soon as `ceiling` is passed. A geometry or an arc whose shape the count could not
 * trust ends it with a `TypeError`, raised by the readers below.
 *
 * @param topology - The parsed topology.
 * @param ceiling - Count past which the walk gives up.
 * @returns The count, or a number above `ceiling` when it was passed.
 */
function countTopologyVertices(topology: Topology, ceiling: number): number {
    const weightOf = _citedWeight(topology);
    let total = 0;
    // Explicit stacks: a file may nest collections deeper than the call stack allows.
    const objects: unknown[] = Object.values(topology.objects);
    const references: unknown[] = [];
    while ((objects.length > 0 || references.length > 0) && total <= ceiling) {
        if (references.length > 0) {
            const item = references.pop();
            if (Array.isArray(item)) for (const entry of item) references.push(entry);
            else total += weightOf(item);
            continue;
        }
        const object = objects.pop();
        if (!_isRecord(object)) continue;
        const { type, arcs, geometries, coordinates } = object;
        if (geometries != null) for (const g of _list(geometries, "geometries")) objects.push(g);
        if (arcs != null) references.push(_list(arcs, "arcs"));
        if (type === "Point") total += _positionWeight(coordinates);
        else if (type === "MultiPoint") total += _positionsWeight(coordinates, "coordinates");
    }
    return total;
}

/** True for a keyed object: not `null`, not a list. */
function _isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * True for a keyed document carrying keyed `objects` — all that is checked of a topology
 * here. The rest of its shape is the decoder's to read, inside the converter's `try`.
 */
function _hasNamedObjects(value: unknown): value is Topology {
    return _isRecord(value) && _isRecord(value.objects);
}

// ─── Main converter ───────────────────────────────────────────────────────────

/**
 * TopoJSON → GeoJSON converter.
 * Iterates all objects in the topology and merges them into a single
 * GeoJSON FeatureCollection using topojson-client.feature().
 *
 * Never throws. A topology that would expand to more than `MAX_TOPOJSON_VERTICES` vertices gives
 * an empty collection and a warning, and so does one whose arcs are cited otherwise than by a
 * whole number.
 */
export const topojsonConverter: IFileConverter = {
    formatName: "TopoJSON",

    convert(input: string | ArrayBuffer): ConvertResult {
        const str = typeof input === "string" ? input : new TextDecoder().decode(input);

        if (!str || str.trim().length === 0) {
            return refused("empty", { format: "TopoJSON" });
        }

        try {
            const parsed: unknown = JSON.parse(str);

            if (!_hasNamedObjects(parsed)) {
                return refused("topojsonInvalid");
            }
            const topology = parsed;

            const objectNames = Object.keys(topology.objects);
            if (objectNames.length === 0) {
                return refused("topojsonNoObjects");
            }

            if (countTopologyVertices(topology, MAX_TOPOJSON_VERTICES) > MAX_TOPOJSON_VERTICES) {
                return refused("topojsonTooLarge", { max: MAX_TOPOJSON_VERTICES });
            }

            const allFeatures: Feature<Geometry>[] = [];

            for (const name of objectNames) {
                const obj = topology.objects[name];
                const fc = topojsonClient.feature(topology, obj as GeometryCollection);

                if (fc.type === "FeatureCollection") {
                    for (const f of fc.features) {
                        if (!f.properties) (f as Feature<Geometry>).properties = {};
                        (f.properties as Record<string, unknown>)._topoObjectName = name;
                        allFeatures.push(f);
                    }
                } else if (fc.type === "Feature") {
                    const feat = fc as unknown as Feature<Geometry>;
                    if (!feat.properties) feat.properties = {};
                    (feat.properties as Record<string, unknown>)._topoObjectName = name;
                    allFeatures.push(feat);
                }
            }

            return {
                data: { type: "FeatureCollection", features: allFeatures },
                warnings: [],
                issues: [],
            };
        } catch (err) {
            return refused("parse", { format: "TopoJSON", detail: errorMessage(err) });
        }
    },
};
