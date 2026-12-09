/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The kernel's calls to the style-classes slot (`kernel/shared/style-classes-slot.ts`).
 *
 * A style document may declare a `classes` block — a graduated style whose bounds depend on the
 * loaded values. Wherever a style meets its layer's data, the kernel hands the document here and
 * draws what comes back: a copy whose `styleRules` are the computed rules. Three places do: the
 * first load of a layer, the style selector and the theme applier. Kept out of `single-layer.ts`,
 * which is past the file-size ceiling.
 *
 * The bounds are computed when the style is applied, on the values then loaded. An OGC refresh or
 * an offline re-read redraws the data under the same rules: classes do not move while the map is
 * being read.
 */

import { getLog } from "../../../utils/general/di-accessors.js";
import { recordResolvedClasses, styleClassesResolver } from "../../shared/style-classes-slot.js";
import { GeoJSONShared } from "../shared.js";

type StyleDoc = Record<string, unknown>;

/**
 * A copy of a style document whose `classes` block is resolved into `styleRules`, computed on
 * the given features; the document itself when it declares no `classes`, or when they cannot be
 * resolved (said in the console). Never rejects.
 *
 * @param layerId - The layer's id.
 * @param styleDoc - The style document, as read.
 * @param features - The layer's loaded features.
 * @param def - The layer's definition.
 * @returns The document to draw.
 */
async function withStyleClasses(
    layerId: string,
    styleDoc: StyleDoc | null,
    features: readonly unknown[],
    def: Record<string, unknown>
): Promise<StyleDoc | null> {
    if (!styleDoc || styleDoc.classes === undefined) return styleDoc;
    const resolver = styleClassesResolver();
    if (!resolver) {
        getLog().warn(
            `[GeoLeaf.GeoJSON] Layer "${layerId}" uses a graduated style, but this bundle embarks ` +
                "no join capability: the layer is drawn with the style's default."
        );
        return styleDoc;
    }
    try {
        const resolved = await resolver.resolve(layerId, styleDoc.classes, features, def);
        if (!resolved) return styleDoc;
        recordResolvedClasses(layerId, styleDoc.classes, resolved);
        return { ...styleDoc, styleRules: resolved.rules };
    } catch (err) {
        getLog().warn(
            `[GeoLeaf.GeoJSON] Graduated style of layer "${layerId}" failed:`,
            (err as Error).message
        );
        return styleDoc;
    }
}

/**
 * First load: resolves the preloaded style's classes and writes the rules onto the definition,
 * where the adapter options read them.
 *
 * @param def - The layer's definition; its `styleRules` receive the computed rules.
 * @param styleDoc - The preloaded style document, or `null`.
 * @param features - The layer's prepared — and joined — features.
 * @param layerId - The layer's id.
 * @returns The document to draw from here on.
 * @example
 * const style = await applyLoadedStyleClasses(def, preloaded, features, layerId);
 */
export async function applyLoadedStyleClasses(
    def: Record<string, unknown>,
    styleDoc: StyleDoc | null,
    features: readonly unknown[],
    layerId: string
): Promise<StyleDoc | null> {
    const drawn = await withStyleClasses(layerId, styleDoc, features, def);
    if (drawn !== styleDoc && Array.isArray(drawn?.styleRules)) def.styleRules = drawn.styleRules;
    return drawn;
}

/**
 * Style switch (selector, theme): resolves the loaded style's classes on the features the layer
 * holds now.
 *
 * @param layerId - The layer's id.
 * @param result - What the style loader returned (`{ styleData, metadata }`).
 * @returns A copy whose `styleData` is resolved; the result itself when it declares no `classes`.
 * @example
 * const result = await withLoadedResultClasses(layerId, await loadAndValidateStyle(…));
 */
export async function withLoadedResultClasses(layerId: string, result: unknown): Promise<unknown> {
    const doc = (result as { styleData?: StyleDoc | null } | null)?.styleData;
    if (!doc || doc.classes === undefined) return result;
    const entry = GeoJSONShared.state.layers.get(layerId) as
        { features?: unknown[]; config?: Record<string, unknown> } | undefined;
    const styleData = await withStyleClasses(
        layerId,
        doc,
        entry?.features ?? [],
        entry?.config ?? {}
    );
    return { ...(result as Record<string, unknown>), styleData };
}
