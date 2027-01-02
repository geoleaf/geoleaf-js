/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Search across every map of the profile, and the gesture that shows what was found.
 *
 * Bodies of `GeoLeaf.Layers.searchAll` and `GeoLeaf.Layers.reveal`. To the layers the map holds
 * (`layer-search.ts`) it adds the names a built profile keeps for the others
 * (`config/search-index-source.ts`): an object of a map never opened is found without loading that
 * map, and choosing it opens it.
 *
 * The themes are reached THROUGH THE GLOBAL, like the visibility manager elsewhere in the kernel:
 * the selector is a capability, and a host may not have it. Without it, no other map can be opened,
 * so none is offered.
 */

import { GeoJSONShared } from "./shared.js";
import { readFeaturePropId } from "./geojson-filter.js";
import { focusFeature, framePlace, selectFeature } from "./layer-focus.js";
import {
    RANKS,
    rankText,
    readQuery,
    resultLimit,
    searchStore,
    type ReadQuery,
    type SearchedText,
    type SearchHit,
} from "./layer-search.js";
import {
    readSearchIndex,
    type SearchIndex,
    type SearchIndexRow,
} from "../config/search-index-source.js";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { normalizeText } from "../../utils/general/normalize-text.js";
import { Log } from "../../utils/log/index.js";
import type { GeoJSONFeature } from "./geojson-types.js";
import type { FeatureMatch, LayerSearchOptions } from "../../contracts/layer-data.contract.js";
import { valueText } from "../../utils/general/value-text.js";

/** How long a search waits for the index, in ms: past it, it answers with what the map holds. */
const INDEX_WAIT = 2000;

/** A map of the profile, as read here. */
interface MapEntry {
    readonly id: string;
    readonly label?: string;
    readonly layers?: readonly unknown[];
}

/** The texts of an index, normalized once per index. */
const _texts = new WeakMap<readonly SearchIndexRow[], SearchedText[]>();

function textsOf(rows: readonly SearchIndexRow[]): SearchedText[] {
    let texts = _texts.get(rows);
    if (!texts) {
        texts = rows.map(([values, id]) => ({
            idNorm: id === null ? null : normalizeText(id),
            fieldNorms: values.map(normalizeText),
        }));
        _texts.set(rows, texts);
    }
    return texts;
}

/** Whether a map shows a layer when it opens. */
function doesShow({ layers = [] }: MapEntry, layerId: string): boolean {
    return layers.some((l) => {
        if (typeof l !== "object" || l === null || !("id" in l) || l.id !== layerId) return false;
        return !("visible" in l) || l.visible !== false;
    });
}

/** The maps the interface offers, and the one shown. */
function readMaps(): { offered: readonly MapEntry[]; current: string | null } {
    const themes = getGeoLeaf()?.ThemeSelector;
    return {
        offered: themes?.getOfferedThemes?.() ?? [],
        current: themes?.getCurrentTheme?.() ?? null,
    };
}

/** Whether the map shown has asked for a layer: what matches in it is there. */
function isAskedFor(layerId: string): boolean {
    const manager = getGeoLeaf()?._LayerVisibilityManager;
    // Without a manager nothing says it is off.
    if (typeof manager?.getVisibilityState !== "function") return true;
    return manager.getVisibilityState(layerId)?.logicalState === true;
}

/** Turns a row of the index into the result a caller receives. */
function toMatch(row: SearchIndexRow, layerId: string, layerLabel: string): FeatureMatch {
    const [values, featureId, lng, lat, box] = row;
    const match: FeatureMatch = {
        label: values[0] ?? featureId ?? layerLabel,
        lat,
        lng,
        layerId,
        layerLabel,
        featureId,
    };
    if (box) match.bounds = { west: box[0], south: box[1], east: box[2], north: box[3] };
    return match;
}

/** The matches of the index, by rank, for the layers the map does not hold. */
function searchIndex(
    index: SearchIndex,
    query: ReadQuery,
    layerIds?: readonly string[]
): SearchHit[][] {
    const buckets: SearchHit[][] = Array.from({ length: RANKS }, () => []);
    for (const [layerId, { label, rows }] of Object.entries(index)) {
        if (layerIds && !layerIds.includes(layerId)) continue;
        if (GeoJSONShared.getLayerById(layerId)?.features?.length) continue;
        const kind = normalizeText(label);
        for (const [i, text] of textsOf(rows).entries()) {
            const row = rows[i];
            if (!row) continue;
            buckets[rankText(text, query, kind)]?.push({
                layerId,
                text,
                match: () => toMatch(row, layerId, label),
            });
        }
    }
    return buckets;
}

/** Whether a term begins one of the words of a value, whatever separates them. */
function beginsAWord(value: string, term: string): boolean {
    for (let at = value.indexOf(term); at >= 0; at = value.indexOf(term, at + 1)) {
        if (at === 0 || !/[\p{L}\p{N}]/u.test(value.charAt(at - 1))) return true;
    }
    return false;
}

/**
 * Whether the words found in an object each begin a word of it.
 *
 * Asked of what is on another map only. On the map shown, « rennes » may well be « Rivarennes »:
 * the reader sees the layer. From elsewhere, such a name would come before the town itself.
 */
function isNamedSo({ idNorm, fieldNorms }: SearchedText, { terms }: ReadQuery): boolean {
    return [idNorm ?? "", ...fieldNorms].some((value) => {
        const found = terms.filter((term) => value.includes(term));
        return found.length > 0 && found.every((term) => beginsAWord(value, term));
    });
}

/** The index, unless it takes too long or there is no network to open another map with. */
function readIndexInTime(): Promise<SearchIndex | null> {
    if (typeof navigator !== "undefined" && navigator.onLine === false)
        return Promise.resolve(null);
    return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), INDEX_WAIT);
        void readSearchIndex().then((index) => {
            clearTimeout(timer);
            resolve(index);
        });
    });
}

/**
 * Searches every map of the profile — the body of `GeoLeaf.Layers.searchAll`.
 *
 * @param query - What the user typed.
 * @param opts - `limit` (default 10) and `layerIds` (default: every searchable layer).
 * @returns Matches, best first.
 */
export async function searchEveryMap(
    query: string,
    opts: LayerSearchOptions = {}
): Promise<FeatureMatch[]> {
    const read = readQuery(query);
    const limit = resultLimit(opts);
    if (!read || limit === 0) return [];
    const index = await readIndexInTime();
    const { offered, current } = readMaps();
    const held = searchStore(read, opts.layerIds);
    const named = index ? searchIndex(index, read, opts.layerIds) : [];

    // One of the map shown that its reader switched off stays one of that map.
    const shown = offered.find((m) => m.id === current);
    const isOfCurrent = (layerId: string): boolean => !!shown && doesShow(shown, layerId);

    /** The map to open for a layer: none when it is on the one shown. */
    const mapOf = new Map<string, MapEntry | null>();
    const mapToOpen = (layerId: string): MapEntry | null => {
        const known = mapOf.get(layerId);
        if (known !== undefined) return known;
        const map = offered.find((m) => m.id !== current && doesShow(m, layerId)) ?? null;
        mapOf.set(layerId, map);
        return map;
    };

    const out: FeatureMatch[] = [];
    // What is elsewhere takes half of the answer at most: the rest is for what comes after it in a
    // list of services, the addresses.
    let room = Math.ceil(limit / 2);
    const keep = (hit: SearchHit, isHeld: boolean): void => {
        const isHere = isHeld && (isAskedFor(hit.layerId) || isOfCurrent(hit.layerId));
        const elsewhere = isHere ? null : mapToOpen(hit.layerId);
        if (elsewhere ? room === 0 || !isNamedSo(hit.text, read) : !isHeld) return;
        const match = hit.match();
        if (!match) return;
        if (elsewhere) {
            room -= 1;
            match.themeId = elsewhere.id;
            match.detail = `${match.layerLabel} · ${elsewhere.label ?? elsewhere.id}`;
        }
        out.push(match);
    };
    for (let rank = 0; rank < RANKS; rank += 1) {
        for (const [hits, isHeld] of [
            [held[rank], true],
            [named[rank], false],
        ] as const) {
            for (const hit of hits ?? []) {
                if (out.length >= limit) return out;
                keep(hit, isHeld);
            }
        }
    }
    return out;
}

/** The stored feature a result names, once its layer holds it. */
function storedFeature({ layerId, featureId }: FeatureMatch): GeoJSONFeature | undefined {
    if (featureId === null || featureId === undefined) return undefined;
    return GeoJSONShared.getLayerById(layerId)?.features?.find(
        (f) => valueText(readFeaturePropId(f) ?? f.id) === featureId
    );
}

/** The last result asked for: an earlier one, still waiting for its map, lets go. */
let _asked: FeatureMatch | null = null;

/** Shows a result of the map already open. */
function revealHere(match: FeatureMatch): boolean {
    const feature = storedFeature(match);
    return feature ? focusFeature(match.layerId, feature) : framePlace(match);
}

/** Opens a map and leaves the camera where it is. */
async function openMap(themeId: string): Promise<boolean> {
    try {
        await getGeoLeaf()?.ThemeSelector?.setTheme?.(themeId, { keepView: true });
        return readMaps().current === themeId;
    } catch (e) {
        Log.warn(`[Search] The map "${themeId}" could not be opened:`, e);
        return false;
    }
}

/**
 * Shows what a search found — the body of `GeoLeaf.Layers.reveal`.
 *
 * The place is framed at once, before its map opens: the map is then opened without moving the
 * camera, and a layer loaded by extent asks for the right area.
 *
 * @param match - A result of `search` or `searchAll`.
 * @returns Whether the place is shown, and its map with it when it is on another.
 */
export async function revealMatch(match: FeatureMatch): Promise<boolean> {
    _asked = match;
    const { themeId } = match;
    if (!themeId || themeId === readMaps().current) return revealHere(match);
    if (!framePlace(match)) return false;
    const isOpen = await openMap(themeId);
    // Another result, or another map, may have been chosen while this one loaded.
    if (!isOpen || _asked !== match) return false;
    const feature = storedFeature(match);
    if (feature) selectFeature(match.layerId, feature);
    return true;
}
