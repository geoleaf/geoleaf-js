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
import { emptyFC } from "./i-converter.js";

/** Most vertices a topology may expand to. */
export const MAX_TOPOJSON_VERTICES = 2_000_000;

/**
 * Counts the vertices the objects of a topology expand to, without building any geometry.
 * Stops as soon as `ceiling` is passed.
 *
 * @param topology - The parsed topology.
 * @param ceiling - Count past which the walk gives up.
 * @returns The count, or a number above `ceiling` when it was passed.
 */
function countTopologyVertices(topology: Topology, ceiling: number): number {
    const arcs: unknown[] = Array.isArray(topology.arcs) ? topology.arcs : [];
    const arcLength = (index: number): number => {
        const arc = arcs[index < 0 ? ~index : index];
        return Array.isArray(arc) ? arc.length : 0;
    };
    let total = 0;
    // An explicit stack: a file may nest collections deeper than the call stack allows.
    const pending: unknown[] = Object.values(topology.objects ?? {});
    while (pending.length > 0 && total <= ceiling) {
        const item = pending.pop();
        if (typeof item === "number") {
            if (Number.isInteger(item)) total += arcLength(item);
        } else if (Array.isArray(item)) {
            for (const entry of item) pending.push(entry);
        } else if (item !== null && typeof item === "object") {
            const {
                type,
                arcs: cited,
                geometries,
            } = item as {
                type?: unknown;
                arcs?: unknown;
                geometries?: unknown;
            };
            if (Array.isArray(geometries)) pending.push(geometries);
            if (Array.isArray(cited)) pending.push(cited);
            else if (type === "Point") total += 1;
            else if (type === "MultiPoint")
                total += arrayLength((item as { coordinates?: unknown }).coordinates);
        }
    }
    return total;
}

function arrayLength(value: unknown): number {
    return Array.isArray(value) ? value.length : 0;
}

// ─── Main converter ───────────────────────────────────────────────────────────

/**
 * TopoJSON → GeoJSON converter.
 * Iterates all objects in the topology and merges them into a single
 * GeoJSON FeatureCollection using topojson-client.feature().
 *
 * Never throws. A topology that would expand to more than `MAX_TOPOJSON_VERTICES` vertices gives
 * an empty collection and a warning.
 */
export const topojsonConverter: IFileConverter = {
    formatName: "TopoJSON",

    convert(input: string | ArrayBuffer): ConvertResult {
        const str = typeof input === "string" ? input : new TextDecoder().decode(input);

        if (!str || str.trim().length === 0) {
            return { data: emptyFC(), warnings: ["Empty TopoJSON input"] };
        }

        const warnings: string[] = [];

        try {
            const topology = JSON.parse(str) as Topology;

            if (!topology.objects || typeof topology.objects !== "object") {
                return {
                    data: emptyFC(),
                    warnings: ["Invalid TopoJSON: no 'objects' property found"],
                };
            }

            const objectNames = Object.keys(topology.objects);
            if (objectNames.length === 0) {
                return {
                    data: emptyFC(),
                    warnings: ["TopoJSON has no objects to convert"],
                };
            }

            if (countTopologyVertices(topology, MAX_TOPOJSON_VERTICES) > MAX_TOPOJSON_VERTICES) {
                return {
                    data: emptyFC(),
                    warnings: [
                        `TopoJSON refused: too many vertices once its arcs are expanded (more than ${MAX_TOPOJSON_VERTICES})`,
                    ],
                };
            }

            const allFeatures: Feature<Geometry>[] = [];

            for (const name of objectNames) {
                const obj = topology.objects[name];
                const fc = topojsonClient.feature(topology, obj as GeometryCollection);

                if (fc.type === "FeatureCollection") {
                    for (const f of fc.features) {
                        if (!f.properties) (f as Feature<Geometry>).properties = {};
                        (f.properties as Record<string, unknown>)._topoObjectName = name;
                        allFeatures.push(f as Feature<Geometry>);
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
                warnings,
            };
        } catch (err) {
            return {
                data: emptyFC(),
                warnings: [`TopoJSON parsing error: ${(err as Error).message}`],
            };
        }
    },
};
