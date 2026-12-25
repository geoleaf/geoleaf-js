/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description Reading a layer the profile declares and the map has not loaded — the seam.
 *
 * `GeoLeaf.Layers` belongs to the GeoJSON kernel; what knows where a declared layer's data
 * lives is the theme engine, which loads a layer the first time a theme shows it. The kernel
 * imports nothing from the themes: the theme engine registers its reader here, and the public
 * member calls it.
 */

/**
 * Why a declared layer cannot be read without being shown.
 *
 * - `undeclared` — the active profile declares no layer of that id, or no source for it;
 * - `plugin` — its data is loaded by a plugin's own loader;
 * - `ogcApi` — it is walked page by page from an OGC API Features collection;
 * - `vectorTiles`, `raster` — it is drawn from tiles or an image, there is no collection;
 * - `offline` — it is read from the device's store, which this read does not open;
 * - `unavailable` — no reader is wired (the theme engine is not loaded).
 */
export type DeclaredReadRefusal =
    "undeclared" | "plugin" | "ogcApi" | "vectorTiles" | "raster" | "offline" | "unavailable";

/** Thrown — as a rejection — when a declared layer cannot be read without being shown. */
export class LayerNotReadableError extends Error {
    /** The layer asked for. */
    readonly layerId: string;
    /** Why it cannot be read. */
    readonly reason: DeclaredReadRefusal;

    constructor(layerId: string, reason: DeclaredReadRefusal) {
        super(`The layer "${layerId}" cannot be read without being shown (${reason}).`);
        this.name = "LayerNotReadableError";
        this.layerId = layerId;
        this.reason = reason;
    }
}

/** What a caller may bound a read with. */
export interface DeclaredReadOptions {
    /** Aborts the read: the promise rejects with the signal's reason. */
    signal?: AbortSignal;
    /**
     * How long the read may take, in milliseconds. It only shortens the default of 30 s: a
     * larger value, or anything but a positive finite number, is read as the default.
     */
    timeoutMs?: number;
}

/** The reader the theme engine registers. */
type DeclaredLayerReader = (
    layerId: string,
    options: DeclaredReadOptions
) => Promise<GeoJSON.Feature[]>;

let _reader: DeclaredLayerReader | null = null;

/**
 * Registers the reader of declared layers. Called once, by the theme engine.
 *
 * @param reader - The reader, or `null` to unregister it.
 * @internal
 */
export function setDeclaredLayerReader(reader: DeclaredLayerReader | null): void {
    _reader = reader;
}

/**
 * Reads a declared layer through the registered reader.
 *
 * @param layerId - The layer's id.
 * @param options - The caller's bounds.
 * @returns The layer's features. The promise rejects with a {@link LayerNotReadableError}
 *   (`unavailable`) when no reader is registered.
 * @internal
 */
export function readThroughDeclaredSeam(
    layerId: string,
    options: DeclaredReadOptions
): Promise<GeoJSON.Feature[]> {
    if (!_reader) return Promise.reject(new LayerNotReadableError(layerId, "unavailable"));
    return _reader(layerId, options);
}
