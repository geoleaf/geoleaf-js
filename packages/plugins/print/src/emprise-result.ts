/*!
 * @geoleaf-plugins/print — Emprise result
 *
 * Turns an extent into what the preview modal needs: the box, its centre, the orientation of
 * the page and the scale the print is locked to. One computation for the two ways an extent is
 * chosen — the rectangle dragged over the map, and the extent chosen from the keyboard through
 * the map-access capability (the current view, or two designated corners).
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { getGeoLeaf } from "@geoleaf/host-runtime";
import type { EmpriseBbox, PageOrientation } from "./types.js";

/**
 * The area the user selected for printing, and the scale it implies.
 *
 * Returned once the selection is confirmed; a cancelled selection yields nothing rather than
 * an empty result, so the caller need not distinguish "cancelled" from "degenerate".
 */
export interface EmpriseResult {
    bbox: EmpriseBbox;
    scaleDenominator: number;
    orientation: PageOrientation;
    center: { lng: number; lat: number };
}

/**
 * An extent by its four edges, in decimal degrees — the shape the map-access capability hands
 * back. Declared here rather than imported: this file's types ship, and the runtime they would
 * name is a private workspace.
 */
interface ExtentEdges {
    readonly north: number;
    readonly south: number;
    readonly east: number;
    readonly west: number;
}

/** The part of the native map this module reads: its projection, and its scale through the core. */
interface ProjectingMap {
    project(lngLat: [number, number]): { x: number; y: number };
    unproject(point: [number, number]): { lng: number; lat: number };
    /** The map's box on screen; without it, the extent is not clipped to the screen. */
    getContainer?(): { clientWidth: number; clientHeight: number };
}

/**
 * Builds the result for a box whose on-screen size is known.
 *
 * @param map - The native map, whose current scale the print is locked to.
 * @param bbox - The extent, in degrees.
 * @param widthPx - Its width on screen, which decides the orientation of the page.
 * @param heightPx - Its height on screen.
 * @param center - The point the screen shows at the middle of the box. Without it, the middle of
 *   the degrees — right on a flat map only: on a pitched one the box reaches toward the horizon,
 *   and the middle of its degrees lies far beyond what the user framed.
 * @returns The result the preview modal opens on.
 */
export function buildEmpriseResult(
    map: unknown,
    bbox: EmpriseBbox,
    widthPx: number,
    heightPx: number,
    center: { lng: number; lat: number } = {
        lng: (bbox.minLng + bbox.maxLng) / 2,
        lat: (bbox.minLat + bbox.maxLat) / 2,
    }
): EmpriseResult {
    const orientation: PageOrientation = widthPx >= heightPx ? "landscape" : "portrait";
    const scaleUtils = (
        getGeoLeaf()?.Utils as
            { ScaleUtils?: { calculateMapScale?(map: unknown): number } } | undefined
    )?.ScaleUtils;
    const scaleDenominator: number = scaleUtils?.calculateMapScale?.(map) ?? 0;
    return { bbox, scaleDenominator, orientation, center };
}

/**
 * Builds the result for an extent given by its four edges — what the map-access capability
 * hands back. The four corners are projected, and the box they make on screen is clipped to the
 * map's own box: its size gives the orientation, its middle — unprojected — the centre.
 *
 * Neither is the middle of the edges' degrees. On a pitched map, the current view's bounds reach
 * the horizon and take each edge from the farthest corner, so the box overflows the screen
 * (measured: a south-east corner at x = 3407 on a 1440-pixel screen); the middle of its degrees
 * lay far north of what the user framed, the middle of its projected corners out at sea.
 *
 * @param map - The native map.
 * @param bounds - The extent, as the capability returns it.
 * @returns The result the preview modal opens on.
 */
export function empriseFromBounds(map: ProjectingMap, bounds: ExtentEdges): EmpriseResult {
    const pts = [
        map.project([bounds.west, bounds.north]),
        map.project([bounds.east, bounds.north]),
        map.project([bounds.west, bounds.south]),
        map.project([bounds.east, bounds.south]),
    ];
    const box = map.getContainer?.();
    const clip = (v: number, max: number | undefined): number =>
        max === undefined ? v : Math.min(Math.max(v, 0), max);
    const xs = pts.map((p) => clip(p.x, box?.clientWidth));
    const ys = pts.map((p) => clip(p.y, box?.clientHeight));
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
    const mid = map.unproject([(left + right) / 2, (top + bottom) / 2]);
    return buildEmpriseResult(
        map,
        {
            minLng: Math.min(bounds.west, bounds.east),
            maxLng: Math.max(bounds.west, bounds.east),
            minLat: Math.min(bounds.south, bounds.north),
            maxLat: Math.max(bounds.south, bounds.north),
        },
        right - left,
        bottom - top,
        { lng: mid.lng, lat: mid.lat }
    );
}
