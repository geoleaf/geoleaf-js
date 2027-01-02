/*!
 * GeoLeaf FlatGeobuf Plugin — Full-file Loader
 *
 * Fetches a FlatGeobuf file from a URL and deserializes it to a GeoJSON FeatureCollection
 * via the flatgeobuf async iterator API.
 *
 * Security:
 *   - URL validated via validateUrl() before any network request.
 *   - maxFeatures limit enforced (default 100 000) to prevent memory exhaustion.
 *   - maxBytes ceiling enforced on the bytes read (default 50 MB), whatever the host announces.
 *   - Header judged before the library reads it: a file no reader survives is refused.
 *   - Each feature walked before it is unfolded: vertices, nesting and repeats are limited.
 *   - AbortSignal propagated to both fetch() and the deserialization loop.
 *   - FlatBuffers deserialization is binary-read-only (no eval, no code execution).
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { deserializeStream } from "flatgeobuf/lib/mjs/generic/featurecollection.js";
import type { Feature } from "geojson";
import type { FgbLoadOptions, FgbLoadResult } from "./types.js";
import { validateLoadPreconditions, collectFeatures } from "./internal.js";
import { watchSilence } from "./silence.js";
import { assertAnnouncedLength, DEFAULT_MAX_BYTES, guardFgbStream } from "./fgb-guards.js";
import { guardedFromFeature } from "./fgb-feature-guard.js";

/**
 * Loads a FlatGeobuf file from `url` and returns a GeoJSON FeatureCollection.
 *
 * The entire file is streamed and deserialized by the FlatGeobuf library. The response body
 * (ReadableStream) is fed to the deserializer through a guard that counts its bytes and judges
 * its header — no full file buffering in memory.
 *
 * @param url - Remote URL of the .fgb file.
 * @param options - Load options (maxFeatures, maxBytes, signal, onHeader).
 * @returns The deserialized FeatureCollection with header metadata.
 * @throws Error if the URL is invalid, aborted, the fetch fails, or the server sends nothing for
 *   fifteen seconds.
 * @throws {FgbRefusedError} If the header is one no reader survives, the file carries more
 *   than `maxBytes`, or a geometry is malformed or unfolds past the vertices a load may hold.
 */
export async function loadFgb(url: string, options: FgbLoadOptions = {}): Promise<FgbLoadResult> {
    const safeUrl = validateLoadPreconditions(url, options.signal);

    const watch = watchSilence(safeUrl, options.signal);
    try {
        const response = await fetch(safeUrl, { signal: watch.signal });
        watch.heard();
        if (!response.ok) {
            throw new Error(`[GeoLeaf.FlatGeobuf] HTTP ${response.status} from "${safeUrl}"`);
        }

        const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
        assertAnnouncedLength(response, maxBytes);
        const body = guardFgbStream(
            response.body as ReadableStream<Uint8Array>,
            maxBytes,
            watch.heard
        );

        // The signal is not handed to the library: `fetch` already fails the body on abort, and the
        // collecting loop stops by itself, keeping what was read.
        // 🛑 The header comes through the library's callback: it sets no `header` on the iterator, so
        // reading it there always found nothing, and `onHeader` received `{}`.
        let header: Record<string, unknown> | undefined;
        const iter = deserializeStream(body, {
            fromFeature: guardedFromFeature(maxBytes),
            headerMetaFn: (meta) => {
                header = { ...meta };
            },
        }) as AsyncIterable<Feature>;
        return await collectFeatures(iter, options, () => header);
    } finally {
        watch.end();
    }
}
