/*!
 * @geoleaf-plugins/print — Printed legend: what it says
 *
 * Reads the legend the screen shows — its layers, in its order, under their names — through
 * `GeoLeaf.Legend.getAllLayers()`, and keeps the layers that are drawn.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { getGeoLeaf, type GeoLeafHost } from "@geoleaf/host-runtime";

/**
 * A symbol as the legend describes it: `type` says which of the other members count. All are
 * `unknown`, since a style file wrote them; whoever draws one checks it first.
 */
export interface SymbolConfig {
    type?: unknown;
    color?: unknown;
    opacity?: unknown;
    fillColor?: unknown;
    fillOpacity?: unknown;
    /** Width of the stroke of a circle or an area. */
    weight?: unknown;
    /** Width of a line. */
    width?: unknown;
    outlineColor?: unknown;
    outlineWidth?: unknown;
    outlineOpacity?: unknown;
    dashArray?: unknown;
    /** `"dashed"` or `"dotted"`, for a line without a `dashArray`. */
    style?: unknown;
    borderColor?: unknown;
    rounded?: unknown;
    hatch?: unknown;
    radius?: unknown;
    /** Circles of a proportional symbol. */
    circles?: unknown;
    /** Name of an icon of the profile's sprite. */
    icon?: unknown;
    iconColor?: unknown;
    iconUrl?: unknown;
    size?: unknown;
    /** Number of stars. */
    count?: unknown;
    /** Address of a raster layer's legend image. */
    url?: unknown;
}

/** One entry of the printed legend. */
interface LegendEntry {
    symbol: SymbolConfig;
    label: string;
    description: string;
}

/** Entries under a common title — `""` when the style gives none. */
interface LegendGroup {
    title: string;
    entries: LegendEntry[];
}

/** One layer of the printed legend. */
interface LegendLayer {
    /** The layer's name; `""` when its only entry already says it. */
    label: string;
    groups: LegendGroup[];
}

/**
 * ⚠️ These shapes describe what a style file WROTE: the legend is built from the profile's
 * styles, and nothing between the file and this canvas checks them. Hence the `unknown`s and the
 * `null`s — a hole in a list, a `symbol: null` — and the readers below.
 */
interface LegendItem {
    /** Drawn over the layer, not by its style: the markers at the ends of a route. */
    isDecoration?: unknown;
    symbol?: SymbolConfig | null;
    label?: unknown;
    description?: unknown;
}

interface LegendSection {
    title?: unknown;
    items?: (LegendItem | null)[] | null;
}

/** Per-layer legend info returned by `GeoLeaf.Legend.getAllLayers()`. */
interface LegendLayerInfo {
    label?: unknown;
    order?: unknown;
    visible?: boolean;
    legendData?: { sections?: (LegendSection | null)[] | null } | null;
}

/** What the store says of a loaded layer, reduced to the members read here. */
interface StoredLayer {
    geometryType?: unknown;
    isVectorTile?: boolean;
    isRaster?: boolean;
}

/** The object entries of a list of the legend, without its holes — none when it is no list. */
function _entries<T extends object>(
    list: readonly (T | null | undefined)[] | null | undefined
): T[] {
    if (!Array.isArray(list)) return [];
    const kept: T[] = [];
    for (const entry of list as readonly (T | null | undefined)[]) {
        if (typeof entry === "object" && entry !== null) kept.push(entry);
    }
    return kept;
}

/** A text of the legend, trimmed; `""` for anything that is no text. */
function _text(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

/**
 * How the plate decides a layer is showing.
 *
 * 🛑 AT ITS SOURCE, the layer store — what is painted. `Legend` starts every layer at
 * `visible: false` and only learns otherwise from its own toggles: the plate's legend came out
 * EMPTY on a map whose layers were all showing. `Legend`'s flag stays the fallback for a host
 * without `Layers.isVisible`.
 */
function _visibilityReader(gl: GeoLeafHost): (id: string, info: LegendLayerInfo) => boolean {
    const layers = gl.Layers as { isVisible?(id: string): boolean } | undefined;
    return typeof layers?.isVisible === "function"
        ? (id) => layers.isVisible?.(id) === true
        : (_id, info) => info.visible === true;
}

/** The store's entry of a loaded layer, or `null`. */
function _storedLayer(gl: GeoLeafHost, id: string): StoredLayer | null {
    const stored = gl.GeoJSON?.getLayerById?.(id);
    return typeof stored === "object" && stored !== null ? stored : null;
}

/**
 * Whether a layer is loaded and holds nothing — a route layer before any route is asked for.
 * Tiles and images hold no features either, and are drawn: they are never called empty.
 */
function _isEmpty(gl: GeoLeafHost, id: string, stored: StoredLayer | null): boolean {
    if (!stored || stored.isVectorTile || stored.isRaster) return false;
    return gl.Layers?.getFeatureCount?.(id) === 0;
}

/**
 * The symbol the layer's geometry calls for. A legend built before the layer's geometry was known
 * describes its lines and its areas as circles: their colours are right, their shape is not.
 */
function _fitted(symbol: SymbolConfig, stored: StoredLayer | null): SymbolConfig {
    if (symbol.type !== "circle" || symbol.icon) return symbol;
    const geometry = _text(stored?.geometryType).toLowerCase();
    if (geometry.includes("line")) {
        const { color, fillColor, weight, opacity } = symbol;
        const isPlain = color === undefined || color === "#ffffff";
        return { type: "line", color: isPlain ? fillColor : color, width: weight, opacity };
    }
    return geometry.includes("polygon") ? { ...symbol, type: "polygon" } : symbol;
}

/** One entry, its label left out where the page already says it. */
function _entry(item: LegendItem, stored: StoredLayer | null, layerLabel: string): LegendEntry {
    const raw = typeof item.symbol === "object" && item.symbol !== null ? item.symbol : {};
    // A marker keeps its own shape, whatever the geometry of the layer under it.
    const symbol = item.isDecoration === true ? raw : _fitted(raw, stored);
    const label = _text(item.label);
    // The values are written beside the circles: the label only lists them again. A picture is
    // set under the layer's name.
    const isSaid =
        symbol.type === "proportional" || (symbol.type === "image" && label === layerLabel);
    return { symbol, label: isSaid ? "" : label, description: _text(item.description) };
}

/** The groups of a layer that carry at least one entry. */
function _groups(info: LegendLayerInfo, stored: StoredLayer | null, label: string): LegendGroup[] {
    const groups: LegendGroup[] = [];
    for (const section of _entries(info.legendData?.sections)) {
        const entries = _entries(section.items).map((item) => _entry(item, stored, label));
        const title = _text(section.title);
        if (entries.length > 0) groups.push({ title: title === label ? "" : title, entries });
    }
    return groups;
}

/** Whether the layer's only entry already carries its name. */
function _saysItself(label: string, groups: readonly LegendGroup[]): boolean {
    const only = groups.length === 1 ? groups[0] : undefined;
    return only?.title === "" && only.entries.length === 1 && only.entries[0]?.label === label;
}

/** What the page says of a drawn layer, or `null` when it has nothing to say. */
function _printedLayer(gl: GeoLeafHost, id: string, info: LegendLayerInfo): LegendLayer | null {
    const stored = _storedLayer(gl, id);
    if (_isEmpty(gl, id, stored)) return null;
    const label = _text(info.label);
    const groups = _groups(info, stored, label);
    if (groups.length === 0) return null;
    return { label: _saysItself(label, groups) ? "" : label, groups };
}

/**
 * The legend of the layers now drawn, as the screen orders and names them.
 *
 * @returns One entry per layer that has something to say; none without `GeoLeaf.Legend`.
 */
export function readLegend(): LegendLayer[] {
    const gl = getGeoLeaf();
    const legend = gl?.Legend as { getAllLayers?(): Map<string, LegendLayerInfo> } | undefined;
    const layers = legend?.getAllLayers?.();
    if (!gl || !layers) return [];

    const isShown = _visibilityReader(gl);
    const order = (info: LegendLayerInfo): number =>
        typeof info.order === "number" ? info.order : 0;
    const kept: LegendLayer[] = [];
    for (const [id, info] of [...layers].sort((a, b) => order(a[1]) - order(b[1]))) {
        const layer = isShown(id, info) ? _printedLayer(gl, id, info) : null;
        if (layer) kept.push(layer);
    }
    return kept;
}
