/**
 * @fileoverview Writes `search-index.json`: the names of a profile's objects, all maps included.
 *
 * The search of the page reads the layers the map holds; an object of a map never opened is in
 * none of them. This file names it: for each layer declaring `searchable`, one row per object —
 * what its searched fields say, its id, and where it is. The page asks for it at the first search
 * and at no other time, so nothing is added to the boot.
 *
 * What is indexed is what the build can read: a GeoJSON or FlatGeobuf file of the profile, on a
 * layer that at least one theme shows. A layer fed by an address, by tiles or through a mapping is
 * left out, and named in the build log: its objects are found once its map has been opened.
 */

"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

/** The name of the file, next to `profile.json`. */
const SEARCH_INDEX_FILENAME = "search-index.json";

/** The format the core's reader compares before it reads the rows. */
const SEARCH_INDEX_VERSION = 1;

/** Decimals kept: about ten metres, which is what framing an object asks for. */
const DECIMALS = 4;

/** @param {number} n */
const rounded = (n) => Number(n.toFixed(DECIMALS));

/**
 * Every position of a geometry, in order.
 *
 * @param {any} geometry
 * @returns {Array<[number, number]>}
 */
function positionsOf(geometry) {
    if (geometry?.type === "GeometryCollection") return geometry.geometries.flatMap(positionsOf);
    /** @type {Array<[number, number]>} */
    const out = [];
    const walk = (/** @type {any} */ node) => {
        if (!Array.isArray(node)) return;
        if (typeof node[0] === "number") {
            if (Number.isFinite(node[0]) && Number.isFinite(node[1])) out.push([node[0], node[1]]);
        } else node.forEach(walk);
    };
    walk(geometry?.coordinates);
    return out;
}

/**
 * Where an object is, by the rule the core applies to one it holds (`representativePoint`,
 * `geometryBounds`): the two are compared by a test of the core.
 *
 * @param {any} geometry
 * @returns {{ at: [number, number], box: number[] | null } | null}
 */
function placeOf(geometry) {
    const all = positionsOf(geometry);
    if (all.length === 0) return null;
    let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [lng, lat] of all) {
        west = Math.min(west, lng);
        east = Math.max(east, lng);
        south = Math.min(south, lat);
        north = Math.max(north, lat);
    }
    const isLine = geometry.type === "LineString" || geometry.type === "MultiLineString";
    const first =
        geometry.type === "MultiLineString" ? { coordinates: geometry.coordinates[0] } : geometry;
    const line = isLine ? positionsOf(first) : [];
    const at =
        line[line.length >> 1] ??
        (geometry.type.endsWith("Point") ? all[0] : [(west + east) / 2, (south + north) / 2]);
    const isSpread = west !== east || south !== north;
    return {
        at: [rounded(at[0]), rounded(at[1])],
        box: geometry.type !== "Point" && isSpread ? [west, south, east, north].map(rounded) : null,
    };
}

/**
 * The value of a searched field, read at the object's root and then in its properties.
 *
 * @param {any} feature
 * @param {string} field - Bare or dotted.
 * @returns {unknown}
 */
function readField(feature, field) {
    for (const from of [feature, feature.properties]) {
        const value = field.split(".").reduce((o, key) => o?.[key], from);
        if (value !== undefined && value !== null) return value;
    }
    return null;
}

/**
 * The rows of a layer: `[values, id, lng, lat]`, and the bounds `[west, south, east, north]` of
 * what is not a point. An object with nothing to read, or no position, has no row.
 *
 * @param {any[]} features
 * @param {string[]} fields
 * @returns {unknown[][]}
 */
function rowsOf(features, fields) {
    return features.flatMap((feature) => {
        const values = fields
            .flatMap((field) => readField(feature, field))
            .filter((v) => v !== null && v !== undefined && v !== "")
            .map(String);
        const id = feature.properties?.id ?? feature.id ?? null;
        const place = placeOf(feature.geometry);
        if (!place || (values.length === 0 && id === null)) return [];
        const row = [values, id === null ? null : String(id), ...place.at];
        return [place.box ? [...row, place.box] : row];
    });
}

/**
 * The file a layer is read from, relative to the profile, or `null` when it has none to read.
 *
 * @param {string} layerId
 * @param {any} data - The layer's `data` block.
 * @returns {string | null}
 */
function dataFileOf(layerId, data) {
    if (!data || data.mapping) return null;
    if (typeof data.file === "string") {
        return `layers/${layerId}/${data.directory ?? "data"}/${data.file}`;
    }
    const isOwn = typeof data.url === "string" && !data.url.includes("//");
    return isOwn ? data.url : null;
}

/**
 * The objects of a data file, or `null` when the build cannot read it.
 *
 * @param {string} file - Absolute path.
 * @param {(bytes: Uint8Array) => any} readFgb
 * @returns {any[] | null}
 */
function featuresOf(file, readFgb) {
    if (!fs.existsSync(file)) return null;
    const bytes = fs.readFileSync(file);
    const read = file.endsWith(".fgb")
        ? readFgb(new Uint8Array(bytes))
        : JSON.parse(bytes.toString("utf-8"));
    return Array.isArray(read?.features) ? read.features : null;
}

/** @param {any} bundle @returns {Set<string>} The layers at least one theme shows. */
function shownLayers(bundle) {
    const themes = bundle.themes?.themes ?? [];
    return new Set(
        themes.flatMap((/** @type {any} */ theme) =>
            (theme.layers ?? [])
                .filter((/** @type {any} */ layer) => layer.visible !== false)
                .map((/** @type {any} */ layer) => layer.id)
        )
    );
}

/**
 * Builds the index of an assembled profile.
 *
 * @param {any} bundle - The profile's bundle, as `assembleBundle` returns it.
 * @param {(rel: string) => string} resolve - Absolute path of a file of the profile; refuses one
 *   that leaves its directory.
 * @param {(bytes: Uint8Array) => any} readFgb - Reads a FlatGeobuf file into a feature collection.
 * @returns {{ index: { version: number, layers: Record<string, { label: string, rows: unknown[][] }> } | null, skipped: string[] }}
 *   `null` when nothing is indexed; `skipped` names the searchable layers the build cannot read.
 */
function buildSearchIndex(bundle, resolve, readFgb) {
    const shown = shownLayers(bundle);
    /** @type {Array<[string, { label: string, rows: unknown[][] }]>} */
    const layers = [];
    /** @type {string[]} */
    const skipped = [];
    for (const [id, config] of Object.entries(bundle.layerConfigs ?? {})) {
        const searchable = /** @type {any} */ (config).searchable;
        if (!searchable?.fields || searchable.otherMaps === false || !shown.has(id)) continue;
        const rel = dataFileOf(id, /** @type {any} */ (config).data);
        const features = rel && featuresOf(resolve(rel), readFgb);
        if (!features) skipped.push(id);
        else {
            const label = String(/** @type {any} */ (config).label ?? id);
            layers.push([id, { label, rows: rowsOf(features, searchable.fields) }]);
        }
    }
    const filled = layers.filter(([, { rows }]) => rows.length > 0);
    return {
        index:
            filled.length > 0
                ? { version: SEARCH_INDEX_VERSION, layers: Object.fromEntries(filled) }
                : null,
        skipped,
    };
}

/**
 * Writes the index of a profile directory beside its `profile.json`, when it has one.
 *
 * @param {string} profileDir
 * @param {Parameters<typeof buildSearchIndex>} source
 * @returns {{ file: string | null, objects: number, skipped: string[] }}
 */
function writeSearchIndex(profileDir, ...source) {
    const { index, skipped } = buildSearchIndex(...source);
    const target = path.join(profileDir, SEARCH_INDEX_FILENAME);
    if (!index) {
        // A previous build may have written one, for layers that are no longer searched.
        fs.rmSync(target, { force: true });
        return { file: null, objects: 0, skipped };
    }
    fs.writeFileSync(target, JSON.stringify(index), "utf-8");
    const objects = Object.values(index.layers).reduce((n, { rows }) => n + rows.length, 0);
    return { file: SEARCH_INDEX_FILENAME, objects, skipped };
}

/**
 * Reads every FlatGeobuf file under a directory, ahead of a build that is synchronous from end to
 * end while that format's reader is not. The build copies data files byte for byte: what it meets
 * in a deliverable is looked up by content.
 *
 * @param {string} dir
 * @param {(bytes: Uint8Array) => AsyncIterable<unknown>} deserialize - FlatGeobuf's own reader.
 * @returns {Promise<(bytes: Uint8Array) => { features: unknown[] } | null>} `null` for a file that
 *   was not under `dir`.
 */
async function loadFgbReader(dir, deserialize) {
    const keyOf = (/** @type {Uint8Array} */ bytes) =>
        crypto.createHash("sha256").update(bytes).digest("hex");
    /** @type {Map<string, { features: unknown[] }>} */
    const known = new Map();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
        if (!entry.isFile() || !entry.name.endsWith(".fgb")) continue;
        const bytes = new Uint8Array(fs.readFileSync(path.join(entry.parentPath, entry.name)));
        /** @type {unknown[]} */
        const features = [];
        for await (const feature of deserialize(bytes)) features.push(feature);
        known.set(keyOf(bytes), { features });
    }
    return (bytes) => known.get(keyOf(bytes)) ?? null;
}

module.exports = { buildSearchIndex, writeSearchIndex, loadFgbReader };
