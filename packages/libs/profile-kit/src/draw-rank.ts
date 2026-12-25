/*!
 * @geoleaf/profile-kit — the rank a new layer is drawn at
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Two layers without a rank are drawn in the order their data arrives: surfaces, heavier, arrive
 * last and cover the points added after them. A layer therefore gets a rank with its source —
 * images at the bottom, then surfaces, lines and points — above the layers of its own kind, so
 * that the last added is on top. A rank the profile already gives is never replaced.
 */

import type { DataAsset } from "./assets.js";
import { type ProfileDraft, layerIds } from "./draft.js";
import { readPlace } from "./inspect.js";
import { drawOrder } from "./layer-files.js";
import type { SourceDecl } from "./source.js";

/** What a layer draws, from the bottom of the map to its top. */
const KINDS = ["image", "surface", "line", "point"] as const;

/** What a layer draws. */
export type DrawnKind = (typeof KINDS)[number];

/** Ranks each kind has for itself: images 1 to 19, surfaces from 20, lines from 40, points from 60. */
const BAND = 20;

/**
 * What features of these geometry types draw. Mixed types count as the kind that covers the
 * others most: a layer of surfaces and points hides what is under it as surfaces do.
 *
 * @param types - GeoJSON geometry types; a type of no shape (`GeometryCollection`, `null`) is
 *   passed over.
 * @returns The kind, or `null` when no type says it.
 * @example
 * drawnKind(["Point", "MultiPolygon"]); // "surface"
 */
export function drawnKind(types: Iterable<string>): DrawnKind | null {
    const found = new Set<DrawnKind>();
    for (const type of types) {
        if (type.endsWith("Polygon")) found.add("surface");
        else if (type.endsWith("LineString")) found.add("line");
        else if (type.endsWith("Point")) found.add("point");
    }
    return KINDS.find((kind) => found.has(kind)) ?? null;
}

/** The source of a layer, and what is known of its data. */
interface RankedSource {
    readonly decl: SourceDecl;
    /** Its data file, whose summary tells the geometry. */
    readonly asset: DataAsset | undefined;
    /** What it draws, when the caller read it elsewhere. */
    readonly drawn: DrawnKind | undefined;
}

/** What a source draws: as told, or as far as its data, or its form, tells. */
function kindOf({ decl, asset, drawn }: RankedSource): DrawnKind {
    if (drawn) return drawn;
    if (decl.kind === "raster") return "image";
    const known = drawnKind(Object.keys(readPlace(asset?.summary).geometryTypes));
    if (known) return known;
    // A mapped JSON gives points. Unknown features rank with the surfaces: they may be some, and
    // must not cover what is known to be thinner.
    return "mapping" in decl && decl.mapping ? "point" : "surface";
}

/**
 * The rank to draw a layer at when its configuration gives none.
 *
 * @param draft - The draft.
 * @param layerId - The layer, left out of the ranks compared.
 * @param source - Its source, with its data file and what it draws when they are known.
 * @returns One above the highest layer of its kind's band, the band's last rank at most.
 */
export function defaultRank(draft: ProfileDraft, layerId: string, source: RankedSource): number {
    const floor = KINDS.indexOf(kindOf(source)) * BAND;
    const top = floor + BAND - 1;
    const others = layerIds(draft).filter((id) => id !== layerId);
    const held = drawOrder(draft, others)
        .map((layer) => layer.zIndex)
        .filter((rank) => rank >= floor && rank <= top);
    // Rank 0 is where a layer without a rank stands: an image starts above it.
    return Math.min(top, held.length ? Math.floor(Math.max(...held)) + 1 : Math.max(floor, 1));
}
