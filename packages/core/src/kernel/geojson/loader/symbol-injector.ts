/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf GeoJSON Loader — Symbol ID of point layers
 *
 * Resolves a MapLibre symbol image ID for each Point/MultiPoint feature from the
 * taxonomy capability (`GeoLeaf.Taxonomy.resolvePoiIcon`, via the layer's
 * `modules.taxonomy` binding), so `showIconsOnMap` layers render the configured
 * SVG icons. Pure module: the resolver is passed in — no service-locator
 * coupling — so it is unit-testable in isolation.
 */

import type { TaxonomySymbolResolver } from "./loader-types.js";

/** A feature, reduced to what naming its icon takes. */
type IconFeature = {
    geometry?: { type?: string } | null;
    properties?: Record<string, unknown> | null;
};

/**
 * A copy of a collection where each Point/MultiPoint whose layer is bound to a taxonomy that
 * resolves an icon for it carries that icon's id, as `symbolId` — for the engine alone: the
 * collection given, and its features, are left as they are.
 *
 * Only the features that get an icon are copied, and not deeply: their geometry is shared. The
 * collection itself comes back when no resolver is supplied (the Lite bundle, where the taxonomy
 * capability is tree-shaken out), no `layerId` is given, or it holds no `features`.
 *
 * @param data - The collection.
 * @param layerId - The layer it is written to.
 * @param taxonomyResolve - The taxonomy's icon resolver.
 * @returns The collection to give to the engine.
 */
export function withSymbolIds<T>(
    data: T,
    layerId?: string,
    taxonomyResolve?: TaxonomySymbolResolver
): T {
    const features = (data as { features?: unknown } | null | undefined)?.features;
    if (!Array.isArray(features) || !taxonomyResolve || !layerId) return data;
    const named = (features as IconFeature[]).map((feature) => {
        const geomType = feature?.geometry?.type;
        if (geomType !== "Point" && geomType !== "MultiPoint") return feature;
        const resolved = taxonomyResolve({ layerId, properties: feature.properties ?? null });
        if (!resolved?.useIcon || !resolved.symbolId) return feature;
        return { ...feature, properties: { ...feature.properties, symbolId: resolved.symbolId } };
    });
    return { ...data, features: named };
}
