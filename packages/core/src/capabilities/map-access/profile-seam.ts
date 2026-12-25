/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Map-access capability — what the list reads from the profile, through the globals.
 *
 * A layer's label comes from `GeoLeaf.GeoJSON.getLayerConfig`, then — for a layer no profile
 * declares — from the label it was added to the map with; an entity's title from the fields
 * the layer already declares for display (see `titleOf`); whether a layer is listed at all, from
 * the two same sources (see `isListedLayer`); whether its entities answer a click, from its
 * definition (see `opensOnActivation`).
 * Read at call time: a capability imports no other capability, and both may be absent.
 */

import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { getMapAdapter } from "./map-ref.js";

/** A layer's config as read here — only what the list uses. */
interface LayerConfigLike {
    label?: unknown;
    interactiveShape?: unknown;
    attributes?: { titleField?: unknown } | null;
    capabilities?: Record<string, { titleField?: unknown } | undefined> | null;
    searchable?: { fields?: unknown } | null;
    table?: { columns?: unknown } | null;
}

/** The layer config, or `null`. */
function _layerConfig(layerId: string): LayerConfigLike | null {
    const geojson = getGeoLeaf()?.GeoJSON as
        { getLayerConfig?: (id: string) => unknown } | undefined;
    const cfg = geojson?.getLayerConfig?.(layerId);
    return cfg && typeof cfg === "object" ? cfg : null;
}

/**
 * A layer's display label: the one its profile declares, else the one it was added to the map
 * with (`addGeoJSONLayer`'s `label` option — a layer drawn by code has no profile entry), else
 * its id.
 */
export function layerLabel(layerId: string): string {
    const label = _layerConfig(layerId)?.label;
    if (typeof label === "string" && label.trim()) return label;
    return getMapAdapter()?.getLayerLabel?.(layerId) ?? layerId;
}

/**
 * Whether a layer drawn on the map belongs in the list of the map's entities.
 *
 * A layer of the map is one GeoLeaf holds a definition for (a profile's, or one created through
 * `GeoLeaf.Layers`), or one that code drew under a label (a computed zone). What is drawn
 * straight on the map with neither is a drawing aid of another layer — the markers at the ends
 * of a route — and its features are not entities: listed, they made a group titled by a raw
 * identifier, full of entries without a name.
 *
 * Everything is listed when that cannot be told: no GeoJSON module to ask, or a map adapter
 * that predates `getLayerLabel`.
 *
 * @param layerId - The id of a layer the map draws.
 * @returns `false` only for a layer known to have neither a definition nor a label.
 */
export function isListedLayer(layerId: string): boolean {
    const geojson = getGeoLeaf()?.GeoJSON as { getLayerConfig?: unknown } | undefined;
    if (typeof geojson?.getLayerConfig !== "function") return true;
    if (_layerConfig(layerId)) return true;
    const adapter = getMapAdapter();
    if (typeof adapter?.getLayerLabel !== "function") return true;
    return adapter.getLayerLabel(layerId) !== null;
}

/** What an activation asks of the `feature-info` surface. */
interface SurfaceProbe {
    canOpen?: (layerId: string, properties: Record<string, unknown>) => boolean;
}

/**
 * Whether activating an entity can open anything.
 *
 * Two layers open nothing. One declared not interactive (`interactiveShape: false`): the map
 * binds no listener on it. And one whose reading declares nothing to show for the entity: the
 * surface paints what a declaration names, and nothing without one. The list follows the map —
 * such an entity is read in the list, and is not a button.
 *
 * @param layerId - The id of a layer the map draws.
 * @param properties - The entity's properties, as drawn.
 * @returns `false` when the activation is known to open nothing; `true` otherwise, including
 *   when no `feature-info` surface is there to ask.
 */
export function opensOnActivation(layerId: string, properties: Record<string, unknown>): boolean {
    if (_layerConfig(layerId)?.interactiveShape === false) return false;
    const surface = getGeoLeaf()?.FeatureInfo as SurfaceProbe | undefined;
    return surface?.canOpen?.(layerId, properties) !== false;
}

/** Reads a dotted path in an object, the whole path first (a key may carry a dot). */
function _readPath(obj: unknown, path: string): unknown {
    if (!obj || typeof obj !== "object") return undefined;
    if (path in obj) return (obj as Record<string, unknown>)[path];
    let cur: unknown = obj;
    for (const part of path.split(".")) {
        if (!cur || typeof cur !== "object") return undefined;
        cur = (cur as Record<string, unknown>)[part];
    }
    return cur;
}

/**
 * Reads a declared field the way the layer search does: from the entity's root first
 * (`properties.place`), then under its properties (`place`). Profiles write both forms.
 */
function _readField(properties: Record<string, unknown>, path: string): unknown {
    const fromRoot = _readPath({ properties }, path);
    return fromRoot !== undefined && fromRoot !== null ? fromRoot : _readPath(properties, path);
}

/** Non-empty strings of a list, or of a list of `{ field }` objects. */
function _fieldNames(list: unknown): string[] {
    if (!Array.isArray(list)) return [];
    return list
        .map((f) => (typeof f === "string" ? f : (f as { field?: unknown } | null)?.field))
        .filter((f): f is string => typeof f === "string" && f.length > 0);
}

/**
 * The fields that may name a layer's entities, most specific first: the declared title
 * (`attributes.titleField`, then the legacy `capabilities.feature-info.titleField`), the
 * declared search fields, the table's columns — what the integrator already chose to show —,
 * then a generic `name` or `title`.
 */
function _titleCandidates(layerId: string): string[] {
    const cfg = _layerConfig(layerId);
    const out: string[] = [];
    const fromAttributes = cfg?.attributes?.titleField;
    if (typeof fromAttributes === "string" && fromAttributes) out.push(fromAttributes);
    const legacy = cfg?.capabilities?.["feature-info"]?.titleField;
    if (typeof legacy === "string" && legacy) out.push(legacy);
    out.push(..._fieldNames(cfg?.searchable?.fields));
    out.push(..._fieldNames(cfg?.table?.columns));
    out.push("name", "title");
    return out;
}

/**
 * An entity's title: the first candidate field (see `_titleCandidates`) holding a non-empty
 * text or a number; `null` when none does.
 */
export function titleOf(layerId: string, properties: Record<string, unknown>): string | null {
    for (const field of _titleCandidates(layerId)) {
        const value = _readField(properties, field);
        if ((typeof value === "string" && value.trim()) || typeof value === "number") {
            return String(value).trim();
        }
    }
    return null;
}
