/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Legend — the entries the user opened, kept across rebuilds.
 *
 * Every rebuild of the legend draws its entries anew, folded by default. Without this
 * record, a rebuild — a layer shown, a style changed, the end of a zoom that redraws the
 * circles of a layer — folded back the entry being read. The renderer writes the state the
 * click left on screen; the legend reads it when it lists its entries.
 */

const _open = new Set<string>();

/**
 * Records whether the entry of a layer is open, as the click on its header left it.
 *
 * @param layerId - The layer of the entry.
 * @param open - `true` when the entry is now open.
 */
export function rememberLegendEntry(layerId: string, open: boolean): void {
    if (open) _open.add(layerId);
    else _open.delete(layerId);
}

/**
 * Whether the entry of a layer was left open.
 *
 * @param layerId - The layer of the entry.
 * @returns `true` when the user opened it and has not folded it since.
 */
export function isLegendEntryOpen(layerId: string): boolean {
    return _open.has(layerId);
}

/** Forgets every entry: the legend is torn down. */
export function forgetOpenLegendEntries(): void {
    _open.clear();
}
