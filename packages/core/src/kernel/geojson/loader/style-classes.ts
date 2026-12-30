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
 * being read — unless asked to, by `GeoLeaf.Layers.restyle` (`layer-restyle.ts`), which resolves
 * the layer's style again from the document kept here AS DECLARED. Not from the drawn one: a
 * resolved `proportional` block carries the computed `maxValue`, which a second resolution would
 * read as a declared maximum, and the scale would stay frozen.
 *
 * Both entry points also resolve the document's `proportional` block (`style-proportional.ts`),
 * whose scale depends on the loaded values for the same reason, and is kept for the same time.
 */

import { getLog } from "../../../utils/general/di-accessors.js";
import { recordResolvedClasses, styleClassesResolver } from "../../shared/style-classes-slot.js";
import { withMissingValuesRule, type StyleDoc } from "../../shared/missing-values.js";
import { GeoJSONShared } from "../shared.js";
import { withStyleProportional } from "./style-proportional.js";
import { errorMessage } from "../../../utils/errors/error-message.js";

/** Per layer, the style document as declared, when it computes something from the data. */
const _declared = new Map<string, StyleDoc>();

/** Keeps the document a layer's style is resolved from — or forgets it, when it computes nothing. */
function _keepDeclared(layerId: string, doc: StyleDoc | null | undefined): void {
    if (doc && (doc.classes !== undefined || doc.proportional !== undefined)) {
        _declared.set(layerId, doc);
    } else {
        _declared.delete(layerId);
    }
}

/**
 * The style document a layer was last styled from, as declared, when it declares `classes` or
 * `proportional` — the one to resolve again on the layer's current features.
 *
 * @param layerId - The layer's id.
 * @returns The declared document, or `null` when the layer's style computes nothing, or when no
 *   style was applied to it through the first load, the style selector or a theme.
 * @example
 * const doc = declaredComputedStyle("departements"); // → { id, classes: { … }, … } | null
 */
export function declaredComputedStyle(layerId: string): StyleDoc | null {
    return _declared.get(layerId) ?? null;
}

/**
 * A copy of a style document whose `classes` block is resolved into `styleRules`, computed on
 * the given features; the document itself when it declares no `classes` — with the « no data »
 * rule of a layer whose joined table is missing (`kernel/shared/missing-values.ts`) —, or when
 * they cannot be resolved (said in the console). Never rejects.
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
    if (!styleDoc || styleDoc.classes === undefined)
        return withMissingValuesRule(layerId, styleDoc);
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
            errorMessage(err)
        );
        return styleDoc;
    }
}

/**
 * Writes the resolved `proportional` block onto the definition's `style`, where the adapter
 * options read it — and takes away one a previous load of the layer left there.
 */
function _writeProportional(def: Record<string, unknown>, drawn: StyleDoc | null): void {
    const { proportional: _previous, ...rest } =
        (def.style as Record<string, unknown> | undefined) ?? {};
    const style = (drawn?.style ?? drawn) as Record<string, unknown> | null;
    const proportional = style?.proportional;
    if (proportional !== undefined) def.style = { ...rest, proportional };
    else if (_previous !== undefined) def.style = rest;
}

/**
 * First load: resolves the preloaded style's classes and proportional symbols, and writes them
 * onto the definition, where the adapter options read them.
 *
 * @param def - The layer's definition; its `styleRules` receive the computed rules, its `style`
 *   the resolved `proportional` block.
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
    _keepDeclared(layerId, styleDoc);
    const classed = await withStyleClasses(layerId, styleDoc, features, def);
    if (classed !== styleDoc && Array.isArray(classed?.styleRules)) {
        def.styleRules = classed.styleRules;
    }
    const drawn = withStyleProportional(layerId, classed, { features, def });
    _writeProportional(def, drawn !== classed ? drawn : null);
    return drawn;
}

/**
 * Style switch (selector, theme): resolves the loaded style's classes and proportional symbols on
 * the features the layer holds now.
 *
 * @param layerId - The layer's id.
 * @param result - What the style loader returned (`{ styleData, metadata }`).
 * @returns A copy whose `styleData` is resolved; the result itself when it declares neither
 *   `classes` nor `proportional`, and when the layer lacks no joined value its rules read.
 * @example
 * const result = await withLoadedResultClasses(layerId, await loadAndValidateStyle(…));
 */
export async function withLoadedResultClasses(layerId: string, result: unknown): Promise<unknown> {
    const doc = (result as { styleData?: StyleDoc | null } | null)?.styleData;
    _keepDeclared(layerId, doc);
    if (!doc) return result;
    const entry = GeoJSONShared.state.layers.get(layerId) as
        { features?: unknown[]; config?: Record<string, unknown> } | undefined;
    const features = entry?.features ?? [];
    const classed = await withStyleClasses(layerId, doc, features, entry?.config ?? {});
    const styleData =
        doc.proportional === undefined
            ? classed
            : withStyleProportional(layerId, classed, { features, def: entry?.config });
    if (styleData === doc) return result;
    return { ...(result as Record<string, unknown>), styleData };
}
