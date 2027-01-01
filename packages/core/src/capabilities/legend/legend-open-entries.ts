/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Legend — the entries the user opened or folded, kept across rebuilds.
 *
 * Every rebuild of the legend draws its entries anew, folded by default unless there is only one. Without this
 * record, a rebuild — a layer shown, a style changed, the end of a zoom that redraws the
 * circles of a layer — folded back the entry being read. The renderer writes the state the
 * click left on screen; the legend reads it when it lists its entries.
 */

const _open = new Map<string, boolean>();

/**
 * Records whether the entry of a layer is open, as the click on its header left it.
 *
 * @param layerId - The layer of the entry.
 * @param open - `true` when the entry is now open.
 */
export function rememberLegendEntry(layerId: string, open: boolean): void {
    _open.set(layerId, open);
}

/**
 * Whether the entry of a layer is to be drawn open.
 *
 * @param layerId - The layer of the entry.
 * @param isAlone - No other entry is listed: left untouched, it is open — a folded list of one
 *   name says nothing of the colours on the map.
 * @returns What the last click on its header left, else `isAlone`.
 */
export function isLegendEntryOpen(layerId: string, isAlone: boolean): boolean {
    return _open.get(layerId) ?? isAlone;
}

/** Forgets every entry: the legend is torn down. */
export function forgetOpenLegendEntries(): void {
    _open.clear();
}
