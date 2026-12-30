/*!
 * @geoleaf-plugins/timeline — What the core lends
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The slice of the core this plugin reads and drives, in one place: the layers and their entries, the
 * map adapter, the basemaps. Every access tolerates a core that lacks it.
 */

import { getGeoLeaf, getNativeMap, isUnknownRecord } from "@geoleaf/host-runtime";
import type { EngineMap } from "./engine.js";

/** The owner this plugin signs its filters and its muted layers with. */
export const OWNER = "time";

/** A feature as the core holds it. */
export type HeldFeature = GeoJSON.Feature;

/** What the core knows of a layer on the map. */
interface LayerEntry {
    readonly features?: readonly HeldFeature[];
    readonly label?: string;
    readonly isVectorTile?: boolean;
    readonly isRaster?: boolean;
    /** The address of an image layer as declared, `{time}` still in it. */
    readonly rasterTemplate?: readonly string[];
}

interface Adapter {
    getLayerRegistry?(): { getSubLayerIds(id: string): string[] } | null | undefined;
    setLayerFilter?(id: string, filter: unknown, owner?: string): void;
    setLayerMuted?(id: string, isMuted: boolean, owner: string): void;
}

interface LayersFacade {
    isEnabled?(id: string): boolean;
}

interface Store {
    getLayerById?(id: string): LayerEntry | null;
    updateLayerData?(id: string, data: { type: string; features: HeldFeature[] }): void;
}

interface Legend {
    setLayerMuted?(id: string, isMuted: boolean): void;
}

interface BasemapsFacade {
    getActiveKey?(): string | null;
    setBaseLayer?(key: string): void;
    resolveSource?(key: string): Promise<Record<string, unknown> | null>;
}

interface DateReader {
    dateFromNow(value: unknown, step?: unknown): unknown;
}

/** Whether the core on the page knows the dates written from now. */
const readsDates = (utils: object | undefined): utils is DateReader =>
    utils !== undefined && "dateFromNow" in utils && typeof utils.dateFromNow === "function";

const store = (): Store | undefined => getGeoLeaf()?.GeoJSON as Store | undefined;
const layers = (): LayersFacade | undefined => getGeoLeaf()?.Layers as LayersFacade | undefined;
const adapter = (): Adapter | undefined => getGeoLeaf()?.Core?.getMap?.() as Adapter | undefined;

/**
 * A date written from now, read by the core: the first date of an address is the core's to write, and
 * both must read it alike.
 *
 * @param value - The date as a profile writes it.
 * @param step - The regular step it belongs to.
 * @returns The date it stands for; the value as it is when it is not written from now.
 */
export function fromNow(value: unknown, step?: unknown): unknown {
    const utils = getGeoLeaf()?.Utils;
    return readsDates(utils) ? utils.dateFromNow(value, step) : value;
}

/** The basemaps, or an empty façade. */
export function basemaps(): BasemapsFacade {
    return (getGeoLeaf()?.Baselayers as BasemapsFacade | undefined) ?? {};
}

/** The engine's map, or `null` before it is there. */
export function engineMap(): EngineMap | null {
    return getNativeMap<EngineMap>();
}

/** The active profile, or `null`. */
export function activeProfile(): Readonly<Record<string, unknown>> | null {
    const config = getGeoLeaf()?.Config as
        { getActiveProfile?(): Record<string, unknown> | null } | undefined;
    return config?.getActiveProfile?.() ?? null;
}

/** Whether a layer or a basemap of the active profile carries a `time` block, right or wrong. */
export function hasDatedLayer(): boolean {
    const profile = activeProfile();
    const layers: unknown = profile?.["layers"];
    const basemaps = profile?.["basemaps"];
    return [
        ...(Array.isArray(layers) ? (layers as unknown[]) : []),
        ...(isUnknownRecord(basemaps) ? Object.values(basemaps) : []),
    ].some((entry) => isUnknownRecord(entry) && isUnknownRecord(entry["time"]));
}

/** What the core holds of a layer; `null` until the map has it. */
export function layerEntry(id: string): LayerEntry | null {
    return store()?.getLayerById?.(id) ?? null;
}

/** The name a reader knows a layer or a basemap by; its id without one. */
export function nameOf(id: string): string {
    const all = activeProfile()?.["basemaps"];
    const basemap = isUnknownRecord(all) ? all[id] : undefined;
    const label = layerEntry(id)?.label ?? (isUnknownRecord(basemap) ? basemap["label"] : null);
    return typeof label === "string" && label !== "" ? label : id;
}

/** Whether a layer is switched on, by the user or by a theme. */
export function isLayerOn(id: string): boolean {
    return layerEntry(id) !== null && layers()?.isEnabled?.(id) !== false;
}

/** The engine layers that draw a layer, those the map holds now, lowest first. */
export function subLayers(id: string): string[] {
    const map = engineMap();
    const ids = adapter()?.getLayerRegistry?.()?.getSubLayerIds(id) ?? [];
    return map ? ids.filter((sub) => map.getLayer(sub) !== undefined) : [];
}

/** Sets this plugin's filter on a layer, beside the user's. */
export function filterLayer(id: string, filter: unknown): void {
    adapter()?.setLayerFilter?.(id, filter, OWNER);
}

/** Keeps a layer off the map, whatever the user or a theme switches on; its tiles do not load. */
export function muteLayer(id: string, isMuted: boolean): void {
    adapter()?.setLayerMuted?.(id, isMuted, OWNER);
}

/** Keeps a layer's block out of the legend: out of its period, there is nothing to explain. */
export function muteLegend(id: string, isMuted: boolean): void {
    (getGeoLeaf()?.Legend as Legend | undefined)?.setLayerMuted?.(id, isMuted);
}

/**
 * Replaces a layer's features, for the map and for all that reads them. Not `Layers.setData`: that
 * one joins the layer's table again, at every date, to features that already hold its values.
 */
export function writeFeatures(id: string, features: HeldFeature[]): void {
    store()?.updateLayerData?.(id, { type: "FeatureCollection", features });
}
