/*!
 * @geoleaf-plugins/studio — the preview layers on the host map, and its view
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A style is previewed by the map that will draw it: a temporary layer, created on the host map
 * from the layer's imported data and restyled by the core's own style path. What is seen is what
 * the map will show, because it is the same engine.
 *
 * Every temporary layer carries a reserved prefix, and the studio only ever touches a layer it
 * created itself: an id the host already uses is refused, never overwritten. All of them are
 * removed when the studio closes or the page goes away — none may outlive the studio.
 *
 * The host map's view is also where a new profile starts: what the author was looking at.
 */

import {
    coveredInsets,
    enlargeSheet,
    getGeoLeaf,
    raiseSheet,
    type GeoLeafHost,
} from "@geoleaf/host-runtime";

/** The prefix of every layer the studio adds to the host map. */
export const PREVIEW_PREFIX = "studio-preview-";

/**
 * The host members this file calls that `GeoLeafHost` leaves to its untyped tail —
 * `Layers.create` and the map adapter's `fitBounds` and `getBounds` — typed here, for this file
 * alone.
 * `GeoJSON.setLayerStyle` and `GeoJSON.removeLayer` come from the host type itself.
 */
interface PreviewHost {
    readonly Core?: {
        getMap?(): {
            fitBounds?(
                bounds: { north: number; south: number; east: number; west: number },
                options?: { padding?: Padding; maxZoom?: number }
            ): void;
            getBounds?(): { north: number; south: number; east: number; west: number };
            getNativeMap?(): NativeBounds | null | undefined;
        } | null;
    };
    readonly Layers?: {
        create?(def: Record<string, unknown>): Promise<unknown>;
        hasLayer?(layerId: string): boolean;
    };
    readonly GeoJSON?: GeoLeafHost["GeoJSON"];
}

/** South-west then north-east corner, each `[lng, lat]`, as MapLibre's `LngLatBounds.toArray`. */
type Corners = [[number, number], [number, number]];

/** The room left on each side of a framed extent, in pixels. */
interface Padding {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
}

/** The engine's map: its element, and its navigation bound — MapLibre's own three calls. */
interface NativeBounds {
    getContainer?(): HTMLElement;
    getMaxBounds?(): { toArray(): Corners } | null;
    setMaxBounds?(bounds: Corners | null): void;
}

/** What showing a preview gave. */
type PreviewOutcome = "shown" | "taken" | "unavailable" | "failed";

/** The temporary layers this page holds: how each is clustered, as JSON, by id. */
const ours = new Map<string, string>();

/** Counts the removals: a layer still being created when its preview goes away is removed too. */
let removals = 0;

/**
 * The host's navigation bound, while a preview has lifted it — `undefined` when none is lifted.
 * The host's own value comes back whole once no preview is shown.
 */
let lifted: Corners | undefined;

/** Whether the sheet of a phone stands at half height for a preview. */
let isMapInSight = false;

/** On a phone, leaves the map in sight while a preview is on it, and no longer. */
function keepMapInSight(): void {
    if (isMapInSight === ours.size > 0) return;
    isMapInSight = ours.size > 0;
    void (isMapInSight ? raiseSheet() : enlargeSheet());
}

/** What covers the map while the studio is shown: the pane that holds it. */
function studioPane(): HTMLElement | null {
    const studio = document.querySelector<HTMLElement>(".gl-studio");
    return studio?.closest<HTMLElement>(".gl-shell__pane") ?? studio;
}

function host(): PreviewHost | undefined {
    return getGeoLeaf() as PreviewHost | undefined;
}

/**
 * The id of the temporary layer that previews a layer.
 *
 * @param layerId - The previewed layer.
 * @returns `studio-preview-<id>`.
 */
function previewLayerId(layerId: string): string {
    return `${PREVIEW_PREFIX}${layerId}`;
}

/**
 * Shows a layer's data on the host map in a style, creating its temporary layer the first time —
 * and again when its clustering changed: a source is clustered, or not, for good.
 *
 * @param layerId - The previewed layer.
 * @param label - The name the layer manager shows for the temporary layer.
 * @param collection - The features, as imported.
 * @param style - The flat style the core's style path takes: paint keys and `styleRules`.
 * @param clustering - The layer's `clustering` block, every key written: one left out would be
 *   read from the host's own profile.
 * @returns `shown`; `taken` when a layer of the host already has the id; `unavailable` when the
 *   host has no way to create or style a layer; `failed` when the core created nothing.
 */
export async function showPreview(
    layerId: string,
    label: string,
    collection: unknown,
    style: Record<string, unknown>,
    clustering: Record<string, unknown> = { enabled: false }
): Promise<PreviewOutcome> {
    const api = host();
    const id = previewLayerId(layerId);
    const setStyle = api?.GeoJSON?.setLayerStyle;
    const create = api?.Layers?.create;
    if (!setStyle || !create || !api?.GeoJSON?.removeLayer) return "unavailable";
    const clusters = JSON.stringify(clustering);
    const held = ours.get(id);
    if (held !== undefined && held !== clusters) {
        api.GeoJSON.removeLayer(id);
        ours.delete(id);
    }
    if (!ours.has(id)) {
        if (api.Layers?.hasLayer?.(id)) return "taken";
        const before = removals;
        const created = await create({ id, label, inlineData: collection, clustering });
        if (!created) return "failed";
        if (removals !== before) {
            api.GeoJSON.removeLayer(id);
            return "failed";
        }
        ours.set(id, clusters);
        keepMapInSight();
    }
    return setStyle(id, style) ? "shown" : "failed";
}

/**
 * Whether a layer's preview is on the map: closing the studio removes it without a word.
 *
 * @param layerId - The previewed layer.
 * @returns `true` while its temporary layer stands.
 */
export function previewShown(layerId: string): boolean {
    return ours.has(previewLayerId(layerId));
}

/**
 * Removes a layer's preview, when it is shown.
 *
 * @param layerId - The previewed layer.
 */
export function hidePreview(layerId: string): void {
    const id = previewLayerId(layerId);
    removals++;
    if (!ours.delete(id)) return;
    host()?.GeoJSON?.removeLayer?.(id);
    keepMapInSight();
    if (ours.size === 0) restoreBounds();
}

/** The room kept between the framed data and the edge of what is visible. */
const MARGIN = 40;

/**
 * The padding that keeps an extent out from under the studio. Its pane covers a side of the map, or, on
 * a phone, its bottom: the larger strip it leaves free is where the data goes. Above the pane, the
 * address field takes its share of that strip.
 */
function clearOfPane(map: HTMLElement | undefined): Padding {
    const even = { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN };
    const area = map?.getBoundingClientRect();
    const cover = studioPane()?.getBoundingClientRect();
    if (!area || !cover || cover.width === 0) return even;
    const beside = area.right - Math.max(cover.right, area.left);
    const above = Math.min(cover.top, area.bottom) - area.top;
    // The margin gives way on a strip too thin for it: an extent framed in less than nothing is
    // not framed at all.
    if (beside * area.height >= above * area.width) {
        const margin = Math.min(MARGIN, Math.max(beside, 0) / 4);
        return { ...even, right: margin, left: area.width - beside + margin };
    }
    const top = map ? coveredInsets(map).top : 0;
    const margin = Math.min(MARGIN, Math.max(above - top, 0) / 4);
    return { ...even, top: top + margin, bottom: area.height - above + margin };
}

/**
 * Frames an extent on the part of the host map the studio leaves in sight — the previewed data may
 * lie outside the current view, and outside the extent the host lets the map move in. That bound is then lifted while a preview is
 * shown, and given back when none is.
 *
 * @param bbox - `[west, south, east, north]`, as the inspector measured it.
 * @returns `true` when the host's navigation bound was lifted to show the data.
 */
export function framePreview(bbox: readonly [number, number, number, number]): boolean {
    const [west, south, east, north] = bbox;
    const map = host()?.Core?.getMap?.();
    const native = map?.getNativeMap?.();
    const raised = liftBounds(native, bbox);
    const padding = clearOfPane(native?.getContainer?.());
    map?.fitBounds?.({ north, south, east, west }, { padding, maxZoom: 16 });
    return raised;
}

/** Lifts the navigation bound when the extent leaves it; `true` when it did. */
function liftBounds(
    native: NativeBounds | null | undefined,
    [west, south, east, north]: readonly [number, number, number, number]
): boolean {
    if (lifted !== undefined || !native?.setMaxBounds) return false;
    let bound: Corners | undefined;
    try {
        bound = native.getMaxBounds?.()?.toArray();
    } catch {
        return false;
    }
    if (!bound) return false;
    const [[w, s], [e, n]] = bound;
    if (west >= w && south >= s && east <= e && north <= n) return false;
    lifted = bound;
    native.setMaxBounds(null);
    return true;
}

/** Gives the host its navigation bound back, when a preview lifted it. */
function restoreBounds(): void {
    const bound = lifted;
    lifted = undefined;
    if (!bound) return;
    try {
        host()?.Core?.getMap?.()?.getNativeMap?.()?.setMaxBounds?.(bound);
    } catch {
        // The map is gone with the page: there is nothing left to bound.
    }
}

/** Five decimals: about a metre, plenty for where a map starts. */
const round = (v: number): number => Math.round(v * 1e5) / 1e5;

/**
 * The extent the host map shows, as `profile.json` writes it.
 *
 * @returns `{ bounds: [[south, west], [north, east]] }`, or `null` when the host has no map or
 *   its view is not a finite extent.
 */
export function hostViewExtent(): { bounds: number[][] } | null {
    let view: { north: number; south: number; east: number; west: number } | undefined;
    try {
        view = host()?.Core?.getMap?.()?.getBounds?.();
    } catch {
        return null;
    }
    if (!view) return null;
    const { north, south, east, west } = view;
    if (![north, south, east, west].every(Number.isFinite) || south >= north) return null;
    return {
        bounds: [
            [round(south), round(west)],
            [round(north), round(east)],
        ],
    };
}

/**
 * Removes every temporary layer the studio added — on closing, and when the page goes away.
 */
export function clearPreviews(): void {
    const remove = host()?.GeoJSON?.removeLayer;
    removals++;
    for (const id of ours.keys()) remove?.(id);
    ours.clear();
    keepMapInSight();
    restoreBounds();
}
