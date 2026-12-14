/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Basemap-switch style transform for the MapLibre adapter.
 *
 * A vector basemap switch calls `map.setStyle(next)`, which by default destroys
 * every source and layer of the current style — including the GeoLeaf data
 * layers (GeoJSON, POI clusters, sentinel). Historically the adapter re-injected
 * all of them from JS after `style.load` (the `geoleaf:style:rebuild` dance),
 * an O(layers × features) rebuild flagged by the native-alignment audit
 * (redundancy #1).
 *
 * `setStyle(next, { diff, transformStyle })` — introduced in MapLibre v5, still there in v6 —
 * lets us merge the GeoLeaf-owned sources/layers of the **current** style into the
 * **incoming** one, so they survive the swap natively — no teardown, no re-injection, no
 * listener churn. This module builds that `transformStyle` callback around a reader of
 * the ids GeoLeaf owns, called when MapLibre RUNS the callback.
 *
 * 🛑 WHEN MATTERS. For a style given by URL, MapLibre downloads it first and runs the
 * callback only once it has arrived, with the live style as `previous` (6.7.0,
 * `Style.setState`). Ownership copied when the callback was BUILT missed every layer
 * created during the download — and the arriving style erased them, while the layer
 * registry still reported them present. A vector basemap applied at boot is exactly that
 * window: the data layers land while its style downloads.
 *
 * WHAT is carried is what GeoLeaf DECLARES it owns — the adapter's registry, and what code
 * outside it declared through `IMapAdapter.declareOwnedStyleIds` (a plugin's own layers) —,
 * never what an id's shape suggests. A label layer is deliberately NOT declared: its font is
 * resolved against the outgoing style's glyph server, so the labels capability rebuilds it on
 * `style.load` instead of letting it travel.
 *
 * Runtime images added via `map.addImage()` (hatch patterns, POI sprite icons) are **not**
 * part of the style spec, and this transform does not carry them. The engine keeps them when
 * it can diff the two styles and loses them when it rebuilds the style from scratch; the
 * adapter puts back what is missing after the swap (`reregisterStyleImages`).
 */

import { sanitizeAttribution } from "../../kernel/security/map-credit.js";
import { boldFontStack, type FontStyleLike } from "./maplibre-font-stack.js";

/** The id suffix of a cluster count sub-layer (`toSubLayerId(id, "cluster-count")`). */
const CLUSTER_COUNT_SUFFIX = "-cluster-count";

/** Set of MapLibre source + layer ids that GeoLeaf owns and must preserve. */
export interface OwnedStyleIds {
    /**
     * MapLibre layer ids to carry over (GeoJSON sub-layers, POI cluster layers, sentinel, and the
     * layers declared by code outside the adapter).
     */
    readonly layerIds: ReadonlySet<string>;
    /** MapLibre source ids to carry over (GeoJSON sources, POI cluster sources, declared ones). */
    readonly sourceIds: ReadonlySet<string>;
}

/** Minimal structural view of a MapLibre layer spec (id + optional source). */
interface StyleLayerLike {
    id: string;
    source?: string;
    layout?: Record<string, unknown>;
}

/** Minimal structural view of a MapLibre style spec (sources map + ordered layers). */
export interface StyleSpecLike {
    sources?: Record<string, unknown>;
    layers?: StyleLayerLike[];
    [key: string]: unknown;
}

/** Options of {@link buildGeoLeafStyleTransform}. */
export interface StyleTransformOptions {
    /**
     * The incoming basemap's declared credit (`basemaps.{id}.attribution`). Set on every source of
     * the incoming style that carries none, so MapLibre's attribution control shows it; a source's
     * own credit is never replaced. Cleaned first (`sanitizeAttribution`): inline formatting and
     * safe links are kept, any other markup becomes text.
     */
    readonly attribution?: string;
}

/**
 * A MapLibre `transformStyle` callback: given the previous and next style specs,
 * returns the style to actually apply.
 */
export type StyleTransform = (
    previous: StyleSpecLike | undefined,
    next: StyleSpecLike
) => StyleSpecLike;

/**
 * Builds a `transformStyle` callback that carries the GeoLeaf-owned sources and
 * layers from the previous style into the next one, appending the layers **after**
 * the incoming basemap layers so they render on top (correct z-order). The raster
 * basemap injection path re-inserts its layer at the bottom independently, so a
 * vector→raster swap keeps GeoLeaf layers on top as well.
 *
 * Ownership is read through `readOwned` (the adapter's layer registry, and what code outside
 * the adapter declared to it) rather than inferred from id conventions, so the merge is
 * authoritative. It is read when the callback RUNS, never when it is built: a layer created
 * while a style URL downloads is GeoLeaf's too, and "nothing to preserve" is decided against
 * the real `previous`.
 * Preserved layers keep their serialized paint/layout (e.g. taxonomy `match` expressions
 * and `visibility`), and GeoJSON sources keep their serialized `data` — hence the
 * rebuild is unnecessary.
 *
 * A declared basemap credit is set on the incoming style's own sources FIRST, before the merge,
 * so it never lands on a GeoLeaf data source. It applies on the first style load too.
 *
 * @param readOwned - Returns the source/layer ids GeoLeaf owns at the moment it is called —
 *   which is when MapLibre runs the transform.
 * @param options - The incoming basemap's declared credit, if any.
 * @returns A `transformStyle` callback for `map.setStyle(next, { transformStyle })`.
 * @example
 * // `layerIds` / `sourceIds`: live sets, kept up to date as layers come and go.
 * const transform = buildGeoLeafStyleTransform(() => ({ layerIds, sourceIds }), {
 *     attribution: "© Provider",
 * });
 * map.setStyle(styleUrl, { diff: true, transformStyle: transform });
 */
export function buildGeoLeafStyleTransform(
    readOwned: () => OwnedStyleIds,
    options: StyleTransformOptions = {}
): StyleTransform {
    // Cleaned here too, not only by the basemap registry that calls this: the adapter's
    // `buildStyleChangeTransform` is a member of the contract, and a caller reaches it directly.
    const credit = sanitizeAttribution(options.attribution ?? "");
    return (previous, incoming) => {
        const next = credit ? _withCredit(incoming, credit) : incoming;
        // First style load (no previous) → apply next as-is.
        if (!previous) return next;
        // Read NOW: for a style URL, this runs only once the style has downloaded.
        const owned = readOwned();
        if (owned.layerIds.size === 0) return next;

        const previousLayers = Array.isArray(previous.layers) ? previous.layers : [];
        const preservedLayers = previousLayers.filter((layer) => owned.layerIds.has(layer.id));
        if (preservedLayers.length === 0) return next;

        // Carry every owned source, plus any source a preserved layer references
        // (defensive against registry/style drift). Background layers (sentinel)
        // have no source and contribute nothing here.
        const neededSourceIds = new Set<string>(owned.sourceIds);
        for (const layer of preservedLayers) {
            if (layer.source) neededSourceIds.add(layer.source);
        }

        const previousSources = previous.sources ?? {};
        const mergedSources: Record<string, unknown> = { ...(next.sources ?? {}) };
        for (const sourceId of neededSourceIds) {
            if (sourceId in previousSources) mergedSources[sourceId] = previousSources[sourceId];
        }

        // Append preserved layers on top of the incoming basemap, skipping any id
        // the next style already defines (guards against an accidental collision).
        const nextLayers = Array.isArray(next.layers) ? next.layers : [];
        const nextLayerIds = new Set(nextLayers.map((layer) => layer.id));
        const layersToAppend = preservedLayers
            .filter((layer) => !nextLayerIds.has(layer.id))
            .map((layer) => _withIncomingFont(layer, next));

        return { ...next, sources: mergedSources, layers: [...nextLayers, ...layersToAppend] };
    };
}

/**
 * Gives a carried cluster count the font the incoming style's glyph server serves: the one it
 * was built with was read from the outgoing style, whose server may be another
 * (`maplibre-font-stack.ts`). Any other layer is carried as it is.
 */
function _withIncomingFont(layer: StyleLayerLike, next: StyleSpecLike): StyleLayerLike {
    if (!layer.id.endsWith(CLUSTER_COUNT_SUFFIX)) return layer;
    const font = boldFontStack(next as FontStyleLike);
    return { ...layer, layout: { ...(layer.layout ?? {}), "text-font": font } };
}

/**
 * Sets a credit on the sources of a style that carry none.
 *
 * Built with `Object.fromEntries` — the keys come from a style fetched from a server, and a
 * computed-key assignment is the prototype-pollution shape this repository refuses.
 *
 * @param style - The incoming basemap style.
 * @param credit - The declared credit, trimmed and non-empty.
 * @returns The same style when every source already carries a credit, a copy otherwise.
 */
function _withCredit(style: StyleSpecLike, credit: string): StyleSpecLike {
    const entries = Object.entries(style.sources ?? {});
    const bare = (spec: unknown): boolean =>
        !!spec && typeof spec === "object" && !(spec as { attribution?: unknown }).attribution;
    if (!entries.some(([, spec]) => bare(spec))) return style;
    const sources = Object.fromEntries(
        entries.map(([id, spec]) => [
            id,
            bare(spec) ? { ...(spec as object), attribution: credit } : spec,
        ])
    );
    return { ...style, sources };
}
