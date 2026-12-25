/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * What a capability draws over a layer, said to the legend.
 *
 * A layer's legend is read from its style. A capability that draws on top of it — the markers at
 * the ends of a route — is told by no style, and its symbols stayed unexplained. It says them
 * here, by layer; the legend shows them after the layer's own entries. Neither side knows the
 * other: a build without a legend stores a few objects nobody reads.
 */

/** A symbol drawn over a layer. */
export interface LayerDecoration {
    label: string;
    /** The symbol, in the shape the legend draws. */
    symbol: Record<string, unknown>;
}

const _decorations = new Map<string, readonly LayerDecoration[]>();
let _follow: ((layerId: string) => void) | null = null;

/**
 * Says what is drawn over a layer, in place of what was said before.
 *
 * @param layerId - The layer.
 * @param decorations - Its symbols; an empty list when nothing is drawn any more.
 */
export function setLayerDecorations(
    layerId: string,
    decorations: readonly LayerDecoration[]
): void {
    const before = _decorations.get(layerId) ?? [];
    if (JSON.stringify(before) === JSON.stringify(decorations)) return;
    if (decorations.length > 0) _decorations.set(layerId, decorations);
    else _decorations.delete(layerId);
    _follow?.(layerId);
}

/** What is drawn over a layer; empty when nothing is. */
export function layerDecorations(layerId: string): readonly LayerDecoration[] {
    return _decorations.get(layerId) ?? [];
}

/**
 * Follows the changes, for the one reader there is.
 *
 * @param follow - Called with the layer whose decorations changed; `null` stops.
 */
export function followLayerDecorations(follow: ((layerId: string) => void) | null): void {
    _follow = follow;
}
