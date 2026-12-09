/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The style-classes slot — turns a style document's `classes` block (a graduated style) into
 * ordinary style rules, computed on the values the layer loaded.
 *
 * A graduated style cannot be resolved when its document is read: its bounds depend on the data,
 * which may not be there yet. The kernel calls this slot where a style meets its layer's data —
 * the first load, the style selector, the theme applier — and draws the rules it returns.
 *
 * The dependency is inverted, as the layer-data enricher slot inverts it
 * (`layer-data-enricher-slot.ts`): the kernel owns the slot, the `join` capability's installer
 * fills it, and its computation is a lazy chunk. A bundle without that capability leaves it
 * empty: the layer is drawn with the document's default style, and a warning says why.
 *
 * It also keeps the last resolution per layer and `classes` block, for the legend: the legend
 * reads a style DOCUMENT, which carries the block and not the rules computed from it. Keyed by
 * the block itself, not by a style id: the ids a layer's styles go by differ between the load,
 * the selector and the themes, while the block the legend reads is the very one resolved.
 *
 * Lives in `kernel/shared/` because a capability fills it and another (the legend) reads it:
 * R.8 forbids `capabilities/**` a deep import under `kernel/**`, so both pass the mediation
 * barrel; the kernel callers import this file directly.
 */

/** A graduated style, resolved. */
export interface ResolvedStyleClasses {
    /** Ordinary style rules — what `styleRules` would have declared by hand. */
    rules: unknown[];
    /** Legend title naming the method, e.g. « Quantiles, 5 classes ». */
    title: string;
}

/** What the kernel calls to resolve a style document's `classes` block. */
export interface StyleClassesResolver {
    /**
     * Computes the rules of a graduated style on the layer's values. Never rejects: an invalid
     * block is the resolver's to report, and gives `null`.
     *
     * @param layerId - The layer's id.
     * @param classes - The style document's `classes` block, as declared.
     * @param features - The layer's loaded features.
     * @param def - The layer's definition (its `join` block tells what a joined field counts).
     * @returns The rules and the legend title, or `null` when the block is invalid.
     */
    resolve(
        layerId: string,
        classes: unknown,
        features: readonly unknown[],
        def: Record<string, unknown>
    ): Promise<ResolvedStyleClasses | null>;
}

let _resolver: StyleClassesResolver | null = null;
/** Keyed by layer, then by the serialized `classes` block. */
const _resolved = new Map<string, Map<string, ResolvedStyleClasses>>();

/**
 * Fills the slot — the join capability's installer does, when the bundle embarks it.
 *
 * @param resolver - The resolver, or `null` to empty the slot.
 */
export function provideStyleClassesResolver(resolver: StyleClassesResolver | null): void {
    _resolver = resolver;
}

/**
 * The resolver, when a capability filled the slot — else `null`.
 *
 * @returns The resolver, or `null`.
 */
export function styleClassesResolver(): StyleClassesResolver | null {
    return _resolver;
}

function _key(classes: unknown): string {
    return JSON.stringify(classes) ?? "";
}

/**
 * Keeps the last resolution of a graduated style on a layer, for the legend.
 *
 * @param layerId - The layer's id.
 * @param classes - The style document's `classes` block, as resolved.
 * @param resolved - Its rules and title.
 */
export function recordResolvedClasses(
    layerId: string,
    classes: unknown,
    resolved: ResolvedStyleClasses
): void {
    let byStyle = _resolved.get(layerId);
    if (!byStyle) {
        byStyle = new Map();
        _resolved.set(layerId, byStyle);
    }
    byStyle.set(_key(classes), resolved);
}

/**
 * The last resolution of a graduated style on a layer — what the legend draws in place of the
 * `classes` block it reads in the document.
 *
 * @param layerId - The layer's id.
 * @param classes - The `classes` block the legend read in the style document.
 * @returns Its rules and title, or `null` when that block was never resolved on that layer.
 * @example
 * resolvedClasses("unemployment", styleDoc.classes)?.title; // → "Quantiles, 5 classes"
 */
export function resolvedClasses(layerId: string, classes: unknown): ResolvedStyleClasses | null {
    return _resolved.get(layerId)?.get(_key(classes)) ?? null;
}
