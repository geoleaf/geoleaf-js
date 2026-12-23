/*!
 * Test helpers — real FlatGeobuf bytes, and the responses that serve them.
 */
import { serialize } from "flatgeobuf/lib/mjs/geojson.js";
import type { Feature, FeatureCollection } from "geojson";

/** A point feature. */
export function pointFeature(id: number): Feature {
    return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [id, id] },
        properties: { id, name: `feature-${id}` },
    };
}

/** The bytes of a real FlatGeobuf file holding these features (no spatial index). */
export function fgbOf(features: Feature[]): Uint8Array {
    const collection: FeatureCollection = { type: "FeatureCollection", features };
    return serialize(collection);
}

/**
 * A FlatGeobuf made of a header alone, with the two numbers a reader sizes its index from.
 * `headerOnly(0n, 16)` is the file a trusting reader never returns from.
 */
export function headerOnly(featuresCount: bigint, indexNodeSize: number): Uint8Array {
    const header = new Uint8Array(44);
    const view = new DataView(header.buffer);
    view.setUint32(0, 28, true); // root table
    view.setUint16(4, 24, true); // size of the field table (10 fields)
    view.setUint16(6, 16, true); // size of the table
    view.setUint16(8 + 2 * 8, 4, true); // features_count, 4 bytes into the table
    view.setUint16(8 + 2 * 9, 12, true); // index_node_size, 12 bytes into the table
    view.setInt32(28, 24, true); // back to the field table
    view.setBigUint64(32, featuresCount, true);
    view.setUint16(40, indexNodeSize, true);

    const file = new Uint8Array(12 + header.length);
    file.set([0x66, 0x67, 0x62, 0x03, 0x66, 0x67, 0x62, 0x00]);
    new DataView(file.buffer).setUint32(8, header.length, true);
    file.set(header, 12);
    return file;
}

/** A stream that serves `bytes` in chunks of `chunk` bytes. */
export function streamOf(bytes: Uint8Array, chunk = 7): ReadableStream<Uint8Array> {
    let at = 0;
    return new ReadableStream<Uint8Array>({
        pull(controller) {
            if (at >= bytes.length) return controller.close();
            controller.enqueue(bytes.slice(at, at + chunk));
            at += chunk;
        },
    });
}

/** What `fetch` resolves with for a whole file. */
export function fileResponse(
    body: ReadableStream<Uint8Array>,
    headers: Record<string, string> = {}
): Response {
    return { ok: true, status: 200, headers: new Headers(headers), body } as unknown as Response;
}

/** A `fetch` that serves the byte ranges of one file, as a host that honours `Range` does. */
export function rangeFetch(
    file: Uint8Array
): (url: string, init?: RequestInit) => Promise<Response> {
    return async (_url, init) => {
        const range = new Headers(init?.headers).get("Range") ?? "";
        const match = /^bytes=(\d+)-(\d+)$/.exec(range);
        if (!match) return fileResponse(streamOf(file));
        const begin = Number(match[1]);
        const end = Math.min(Number(match[2]) + 1, file.length);
        if (begin >= file.length) return { ok: false, status: 416, body: null } as Response;
        return {
            ok: true,
            status: 206,
            headers: new Headers(),
            body: streamOf(file.slice(begin, end), 64),
        } as unknown as Response;
    };
}
