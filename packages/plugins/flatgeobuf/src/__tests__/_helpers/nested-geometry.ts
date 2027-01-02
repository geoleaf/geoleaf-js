/*!
 * Test helpers — FlatGeobuf features written by hand, with the geometries no writer produces.
 */
import { Builder, ByteBuffer } from "flatbuffers";
import { Geometry } from "flatgeobuf/lib/mjs/flat-geobuf/geometry.js";
import { Feature } from "flatgeobuf/lib/mjs/flat-geobuf/feature.js";

const POINT = 1;
const POLYGON = 3;
const COLLECTION = 7;

function featureOf(builder: Builder, geometry: number): Uint8Array {
    Feature.startFeature(builder);
    Feature.addGeometry(builder, geometry);
    builder.finishSizePrefixed(Feature.endFeature(builder));
    return builder.asUint8Array().slice();
}

/** A point under `depth` collections, each naming the SAME child `width` times. */
export function sharedParts(depth: number, width: number): Uint8Array {
    const b = new Builder(256);
    const xy = Geometry.createXyVector(b, [1, 2]);
    Geometry.startGeometry(b);
    Geometry.addXy(b, xy);
    Geometry.addType(b, POINT);
    let geometry = Geometry.endGeometry(b);
    for (let level = 0; level < depth; level++) {
        const parts = Geometry.createPartsVector(b, Array<number>(width).fill(geometry));
        Geometry.startGeometry(b);
        Geometry.addParts(b, parts);
        Geometry.addType(b, COLLECTION);
        geometry = Geometry.endGeometry(b);
    }
    return featureOf(b, geometry);
}

/** A polygon of these vertices, cut into rings at these ends. */
export function polygonWithEnds(xy: number[], ends: number[]): Uint8Array {
    const b = new Builder(256);
    const xyAt = Geometry.createXyVector(b, xy);
    const endsAt = Geometry.createEndsVector(b, ends);
    Geometry.startGeometry(b);
    Geometry.addEnds(b, endsAt);
    Geometry.addXy(b, xyAt);
    Geometry.addType(b, POLYGON);
    return featureOf(b, Geometry.endGeometry(b));
}

/** The same feature, announcing `count` parts where it holds one. */
export function withPartsCount(feature: Uint8Array, count: number): Uint8Array {
    const geometry = Feature.getSizePrefixedRootAsFeature(new ByteBuffer(feature)).geometry();
    if (!geometry?.bb) throw new Error("The feature has no geometry.");
    const at =
        geometry.bb.__vector(geometry.bb_pos + geometry.bb.__offset(geometry.bb_pos, 18)) - 4;
    new DataView(feature.buffer).setUint32(at, count, true);
    return feature;
}

/** A spatial index over points of the equator: one root, one leaf per entry. */
export function indexOf(entries: readonly { x: number; offset: number }[]): Uint8Array {
    const out = new DataView(new ArrayBuffer(40 * (entries.length + 1)));
    const put = (node: number, box: number[], offset: number): void => {
        box.forEach((v, k) => out.setFloat64(node * 40 + k * 8, v, true));
        out.setBigUint64(node * 40 + 32, BigInt(offset), true);
    };
    put(0, [-180, -90, 1000, 90], 1);
    entries.forEach((e, i) => put(i + 1, [e.x, 0, e.x, 0], e.offset));
    return new Uint8Array(out.buffer);
}

/** Puts byte arrays end to end. */
export function join(...parts: Uint8Array[]): Uint8Array {
    const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
    let at = 0;
    for (const part of parts) {
        out.set(part, at);
        at += part.length;
    }
    return out;
}
