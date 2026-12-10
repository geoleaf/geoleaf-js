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

import { getGeoLeaf, type GeoLeafHost } from "@geoleaf/host-runtime";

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
                options?: { padding?: { x: number; y: number }; maxZoom?: number }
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

/** The navigation bound of the engine's map — MapLibre's own two calls. */
interface NativeBounds {
    getMaxBounds?(): { toArray(): Corners } | null;
    setMaxBounds?(bounds: Corners | null): void;
}

/** What showing a preview gave. */
type PreviewOutcome = "shown" | "taken" | "unavailable" | "failed";

/** The temporary layers this page holds, by id. */
const ours = new Set<string>();

/**
 * The host's navigation bound, while a preview has lifted it — `undefined` when none is lifted.
 * The host's own value comes back whole once no preview is shown.
 */
let lifted: Corners | undefined;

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
 * Shows a layer's data on the host map in a style, creating its temporary layer the first time.
 *
 * @param layerId - The previewed layer.
 * @param label - The name the layer manager shows for the temporary layer.
 * @param collection - The features, as imported.
 * @param style - The flat style the core's style path takes: paint keys and `styleRules`.
 * @returns `shown`; `taken` when a layer of the host already has the id; `unavailable` when the
 *   host has no way to create or style a layer; `failed` when the core created nothing.
 */
export async function showPreview(
    layerId: string,
    label: string,
    collection: unknown,
    style: Record<string, unknown>
): Promise<PreviewOutcome> {
    const api = host();
    const id = previewLayerId(layerId);
    const setStyle = api?.GeoJSON?.setLayerStyle;
    const create = api?.Layers?.create;
    if (!setStyle || !create || !api?.GeoJSON?.removeLayer) return "unavailable";
    if (!ours.has(id)) {
        if (api.Layers?.hasLayer?.(id)) return "taken";
        const created = await create({ id, label, inlineData: collection });
        if (!created) return "failed";
        ours.add(id);
    }
    return setStyle(id, style) ? "shown" : "failed";
}

/**
 * Restyles a layer's preview, when it is shown.
 *
 * @param layerId - The previewed layer.
 * @param style - The flat style.
 * @returns `true` when a preview was restyled.
 */
export function restylePreview(layerId: string, style: Record<string, unknown>): boolean {
    const id = previewLayerId(layerId);
    if (!ours.has(id)) return false;
    return host()?.GeoJSON?.setLayerStyle?.(id, style) === true;
}

/**
 * Removes a layer's preview, when it is shown.
 *
 * @param layerId - The previewed layer.
 */
export function hidePreview(layerId: string): void {
    const id = previewLayerId(layerId);
    if (!ours.delete(id)) return;
    host()?.GeoJSON?.removeLayer?.(id);
    if (ours.size === 0) restoreBounds();
}

/**
 * Frames an extent on the host map — the previewed data may lie outside the current view, and
 * outside the extent the host lets the map move in. That bound is then lifted while a preview is
 * shown, and given back when none is.
 *
 * @param bbox - `[west, south, east, north]`, as the inspector measured it.
 * @returns `true` when the host's navigation bound was lifted to show the data.
 */
export function framePreview(bbox: readonly [number, number, number, number]): boolean {
    const [west, south, east, north] = bbox;
    const map = host()?.Core?.getMap?.();
    const raised = liftBounds(map?.getNativeMap?.(), bbox);
    map?.fitBounds?.({ north, south, east, west }, { padding: { x: 40, y: 40 }, maxZoom: 16 });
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
    for (const id of ours) remove?.(id);
    ours.clear();
    restoreBounds();
}
