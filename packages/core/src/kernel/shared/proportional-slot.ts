/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The last resolution of a style's `proportional` block on each layer, for the legend.
 *
 * Proportional symbols cannot be drawn from their document alone: unless the block declares a
 * `maxValue`, the value drawn at the largest radius is the largest one the layer loaded. The
 * kernel resolves the block where a style meets its layer's data and records the result here;
 * the legend, which reads the style DOCUMENT, reads back the scale its circles must follow.
 *
 * Keyed by the block itself, not by a style id, for the reason `style-classes-slot.ts` gives:
 * the ids a layer's styles go by differ between the load, the selector and the themes, while
 * the block the legend reads is the very one resolved.
 *
 * Lives in `kernel/shared/` because the legend capability reads it, and R.8 forbids it a deep
 * import under `kernel/**`; the kernel caller imports this file directly.
 */

import type { ResolvedProportional } from "../../contracts/map-adapter.types.js";

/** Keyed by layer, then by the serialized `proportional` block. */
const _resolved = new Map<string, Map<string, ResolvedProportional>>();

function _key(block: unknown): string {
    return JSON.stringify(block) ?? "";
}

/**
 * Keeps the last resolution of a `proportional` block on a layer.
 *
 * @param layerId - The layer's id.
 * @param block - The style document's `proportional` block, as declared.
 * @param resolved - The block with its `maxValue` known.
 */
export function recordResolvedProportional(
    layerId: string,
    block: unknown,
    resolved: ResolvedProportional
): void {
    let byStyle = _resolved.get(layerId);
    if (!byStyle) {
        byStyle = new Map();
        _resolved.set(layerId, byStyle);
    }
    byStyle.set(_key(block), resolved);
}

/**
 * The last resolution of a `proportional` block on a layer — the scale the legend's circles
 * follow.
 *
 * @param layerId - The layer's id.
 * @param block - The `proportional` block the legend read in the style document.
 * @returns The resolved block, or `null` when that block was never resolved on that layer.
 * @example
 * resolvedProportional("population", styleDoc.proportional)?.maxValue; // → 2_611_000
 */
export function resolvedProportional(layerId: string, block: unknown): ResolvedProportional | null {
    return _resolved.get(layerId)?.get(_key(block)) ?? null;
}
