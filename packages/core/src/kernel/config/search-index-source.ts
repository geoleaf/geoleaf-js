/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The search index of the active profile — where it is, and its content once asked for.
 *
 * A profile built for deployment may declare `searchIndexFile`, which names the objects of every
 * map it holds (`scripts/lib/search-index.cjs` writes it). The profile loader says here where the
 * file is; nothing is requested before {@link readSearchIndex}, hence nothing at boot.
 */

import { ConfigLoader } from "./loader.js";
import { Log } from "../../utils/log/index.js";
import type { LoadUrlOptions } from "./geoleaf-config/config-types.js";

/** The format this reader understands. */
const INDEX_VERSION = 1;

/** One object: its searched values, its id, its position, and its bounds when it is not a point. */
export type SearchIndexRow = readonly [
    values: readonly string[],
    id: string | null,
    lng: number,
    lat: number,
    bounds?: readonly [west: number, south: number, east: number, north: number],
];

/** What each layer names, by layer id. */
export type SearchIndex = Readonly<
    Record<string, { readonly label: string; readonly rows: readonly SearchIndexRow[] }>
>;

let _source: { url: string; options: LoadUrlOptions } | null = null;
let _index: Promise<SearchIndex | null> | null = null;

/**
 * Says where the index of the profile being loaded is, and forgets the previous one.
 *
 * @param url - Its address, or `null` for a profile without one.
 * @param options - The fetch options of the profile's other files.
 */
export function setSearchIndexSource(url: string | null, options: LoadUrlOptions = {}): void {
    _source = url === null ? null : { url, options };
    _index = null;
}

/** Whether a fetched document is an index this reader understands. */
function isIndex(doc: unknown): doc is { version: number; layers: SearchIndex } {
    if (typeof doc !== "object" || doc === null) return false;
    if (!("version" in doc && "layers" in doc) || doc.version !== INDEX_VERSION) return false;
    return typeof doc.layers === "object" && doc.layers !== null;
}

/**
 * Reads the index, requested once. A failure is not kept: the next call asks again.
 *
 * @returns The rows by layer, or `null` when the profile has no index or it cannot be read.
 */
export function readSearchIndex(): Promise<SearchIndex | null> {
    if (!_source) return Promise.resolve(null);
    const { url, options } = _source;
    _index ??= ConfigLoader.fetchJson(url, options)
        .then((doc) => {
            if (isIndex(doc)) return doc.layers;
            Log.warn(`[Search] ${url} is not a search index this version reads: ignored.`);
            return null;
        })
        .catch(() => {
            // Said by the loader. Another profile may have been declared meanwhile.
            if (_source?.url === url) _index = null;
            return null;
        });
    return _index;
}
