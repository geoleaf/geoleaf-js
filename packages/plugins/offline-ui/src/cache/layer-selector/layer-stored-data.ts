/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Storage - Layer Selector / what a layer's stored copy is made of
 *
 * Reads a layer's configuration and says which file holds its ENTITIES once the profile is
 * prepared — the one address the "cached" mark of its row is judged on. Pure: no DOM, no I/O.
 *
 * 🛑 A COPY of two rules of the core's preparation, which its export map does not publish: how
 * a data file is named (`data.directory` + `data.file`), and which plugin file is downloaded
 * whole. Both are held equal to the originals by `layer-stored-data.parity.test.ts`, which
 * runs the two sides on the same table and reddens on the first divergence.
 */

import { isAbsoluteHttpUrl, resolveProfileDataPath } from "@geoleaf/host-runtime";

/** Directory assumed when a layer names a data file without saying where it lives. */
const DEFAULT_DATA_DIRECTORY = "data";

/** A plugin layer's `data.url` that a plain request reads whole — a FlatGeobuf file. */
const WHOLE_FILE_PATTERN = /\.fgb(?:[?#]|$)/i;

/**
 * What the preparation stores of a layer's entities.
 *
 * - `file` — its data file, placed by the loader's rule under the layer directory;
 * - `wholeFile` — the file a plugin layer names in `data.url`, downloaded whole;
 * - `windowed` — a plugin file read by window (`data.bbox`): never downloaded, so the layer
 *   has nothing to show off the network;
 * - `online` — a source read from the network that the preparation does not download: a
 *   GeoTIFF or another remote file, tiles, a raster service, a live feed without a snapshot;
 * - `none` — nothing to download, or nothing this reading can judge: an empty layer, a raster
 *   layer that declares its offline tiles, a layer whose entities are pulled from a source.
 */
type LayerStoredData =
    | { kind: "file"; path: string }
    | { kind: "wholeFile"; url: string }
    | { kind: "windowed" }
    | { kind: "online" }
    | { kind: "none" };

/** The data block's keys that name a source read from the network. */
interface NetworkSourceBlock {
    url?: unknown;
    raster?: unknown;
    vectorTiles?: unknown;
    realtime?: unknown;
}

const _isObject = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === "object";

/**
 * True when a layer WITHOUT a data file reads a network source the preparation leaves alone.
 *
 * Two sources are kept by other means and are not judged here: a raster layer that declares
 * `offline: true` with its `offlineBounds` (its tiles are prepared), and a layer that declares
 * `offline.source` (its entities are pulled into the local base).
 */
function _readsOnlineOnly(config: { offline?: unknown }, block: NetworkSourceBlock): boolean {
    if (_isObject(config.offline) && _isObject(config.offline["source"])) return false;
    if (_isObject(block.raster)) {
        return !(block.raster["offline"] === true && !!block.raster["offlineBounds"]);
    }
    if (typeof block.url === "string" && block.url) return true;
    return _isObject(block.vectorTiles) || _isObject(block.realtime);
}

/**
 * Tells which file holds a layer's entities in the prepared profile.
 *
 * @param config - The layer's configuration, raw from its file or normalised by the core.
 * @returns The stored data, by kind; `online` for a network source that is not downloaded,
 *   `none` for a configuration that names nothing to download.
 * @example
 * layerStoredData({ data: { file: "sites.geojson" } });
 * // { kind: "file", path: "data/sites.geojson" }
 * layerStoredData({ plugin: "flatgeobuf", data: { url: "layers/a/data/a.fgb" } });
 * // { kind: "wholeFile", url: "layers/a/data/a.fgb" }
 * layerStoredData({ plugin: "flatgeobuf", data: { url: "a.fgb", bbox: [0, 0, 1, 1] } });
 * // { kind: "windowed" }
 * layerStoredData({ plugin: "cog", data: { url: "https://open.test/relief.tif" } });
 * // { kind: "online" }
 */
export function layerStoredData(config: unknown): LayerStoredData {
    if (!config || typeof config !== "object") return { kind: "none" };
    const { plugin, dataFile, data } = config as {
        plugin?: unknown;
        dataFile?: unknown;
        data?: unknown;
    };
    const block = (data && typeof data === "object" ? data : {}) as NetworkSourceBlock & {
        bbox?: unknown;
        directory?: unknown;
        file?: unknown;
    };

    // A plugin layer is read from its `data.url`, whatever else the block names.
    if (
        typeof plugin === "string" &&
        typeof block.url === "string" &&
        WHOLE_FILE_PATTERN.test(block.url)
    ) {
        return block.bbox ? { kind: "windowed" } : { kind: "wholeFile", url: block.url };
    }

    // The normalised key wins when it is there, as in the core.
    if (typeof dataFile === "string" && dataFile) return { kind: "file", path: dataFile };
    if (typeof block.file !== "string" || !block.file) {
        return _readsOnlineOnly(config as { offline?: unknown }, block)
            ? { kind: "online" }
            : { kind: "none" };
    }
    if (isAbsoluteHttpUrl(block.file)) return { kind: "file", path: block.file };
    const directory =
        typeof block.directory === "string" && block.directory
            ? block.directory
            : DEFAULT_DATA_DIRECTORY;
    return { kind: "file", path: `${directory}/${block.file}` };
}

/**
 * The address the preparation stores a layer's entities under, or `null` when it stores none.
 *
 * @param stored - What {@link layerStoredData} answered for the layer.
 * @param profile - The profiles base, already normalised, and the active profile id.
 * @param layerDirectory - The layer's directory within the profile, when it has one.
 * @returns The address, or `null` for a layer read by window, read online only, or without a
 *   file.
 */
export function storedDataAddress(
    stored: LayerStoredData,
    profile: { base: string; profileId: string },
    layerDirectory?: string | null
): string | null {
    if (stored.kind === "file") {
        return resolveProfileDataPath(stored.path, profile.base, profile.profileId, layerDirectory);
    }
    if (stored.kind === "wholeFile") {
        const rooted = isAbsoluteHttpUrl(stored.url) || stored.url.startsWith("/");
        return rooted ? stored.url : `${profile.base}/${profile.profileId}/${stored.url}`;
    }
    return null;
}
