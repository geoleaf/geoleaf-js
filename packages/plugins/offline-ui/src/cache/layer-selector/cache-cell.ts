/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Storage - Layer Selector / cache status cell
 *
 * PLUGINS S7 — the ✓/✗ glyph, its colour and its tooltip were built in THREE
 * places (layer row, basemap row, and the post-download refresh), each with its
 * own inline `style.color` / `style.fontSize`. One builder keeps them from
 * drifting, and moves the colours to the theme.
 *
 * ⚠️ Lives in its own module on purpose: its two consumers, `row-rendering.ts`
 * and `selection-cache.ts`, both mount methods on `LS` via `Object.assign` at
 * load time, and one importing the other would make that side effect depend on
 * import order — which an integration suite deliberately asserts on.
 */

import { tLabel as t } from "@geoleaf/host-runtime";
import type { LayerCacheState } from "./layer-selector-types.js";

/** Whether the resource is cached, known-missing, or has no cache config at all. */
type CacheCellState = "cached" | "missing" | "none";

/** Class list per state — LITERAL strings, never assembled (purgecss reads sources). */
const CELL_CLASS: Record<CacheCellState, string> = {
    cached: "gl-cache-layers__status gl-cache-layers__status--cached",
    missing: "gl-cache-layers__status gl-cache-layers__status--missing",
    none: "gl-cache-layers__status gl-cache-layers__status--none",
};

const CELL_GLYPH: Record<CacheCellState, string> = {
    cached: "\u2713",
    missing: "\u2717",
    none: "-",
};

/**
 * Appends the status glyph to a cache cell, its meaning in words, and its tooltip.
 *
 * 🛑 The glyph alone said nothing to a screen reader but « check mark » or « ballot x », and a
 * ✗ has several meanings — not cached, no cache config, failed: the tooltip that told them apart
 * is not read on a cell. The same words are now in the cell, visually hidden; the glyph is
 * hidden from assistive technology.
 */
export function renderCacheCell(cell: HTMLElement, state: CacheCellState, title: string): void {
    const span = document.createElement("span");
    span.className = CELL_CLASS[state];
    span.textContent = CELL_GLYPH[state];
    span.setAttribute("aria-hidden", "true");
    const words = document.createElement("span");
    words.className = "gl-cache-sr-only";
    words.textContent = title;
    cell.append(span, words);
    cell.title = title;
}

/** The glyph and the label of each state a layer's cache cell shows. */
const LAYER_CELL: Record<LayerCacheState, { state: CacheCellState; label: string }> = {
    cached: { state: "cached", label: "storage.layers.cached" },
    missing: { state: "missing", label: "storage.layers.notCached" },
    unavailable: { state: "none", label: "storage.layers.notAvailableOffline" },
    online: { state: "none", label: "storage.layers.onlineOnly" },
};

/**
 * Fills the cache cell of a LAYER row — one table for the row as first drawn and as redrawn
 * after a download, so the two cannot name a state differently.
 *
 * @param cell - The cell, empty.
 * @param state - What the selector judged of the layer.
 */
export function renderLayerCacheCell(cell: HTMLElement, state: LayerCacheState): void {
    const { state: glyph, label } = LAYER_CELL[state];
    renderCacheCell(cell, glyph, t(label));
}
