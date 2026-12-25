/*!
 * @geoleaf/profile-kit — the view a profile's map starts on, against its data
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A new profile starts where the host map was looking when it was created, so data imported
 * afterwards may lie entirely off screen when the profile boots. This module tells whether the
 * starting extent shows any of the data, and writes an extent that does.
 *
 * Only the `map.bounds` form is judged: a `center` with a `zoom` covers an extent that depends on
 * the screen, and no guess is made about it.
 */

import type { DataAsset } from "./assets.js";
import { type Command, withFiles } from "./commands/command.js";
import { fileWithout, fileWithValue } from "./commands/override.js";
import { isOffGlobe, readPlace } from "./inspect.js";
import { type JsonObject, isJsonObject } from "./json.js";
import { PROFILE_FILE } from "./paths.js";

/** An extent, `[west, south, east, north]`, as the inspector measures it. */
export type Extent = readonly [number, number, number, number];

/**
 * The extent the map starts on, when `profile.json` gives it as `map.bounds`.
 *
 * @param profile - `profile.json` as it will be written.
 * @returns `[west, south, east, north]`, or `null` for another form or a malformed value.
 */
function startExtent(profile: JsonObject): Extent | null {
    const map = profile["map"];
    if (!isJsonObject(map)) return null;
    const bounds = map["bounds"];
    if (!Array.isArray(bounds) || bounds.length !== 2) return null;
    const [sw, ne] = bounds;
    if (!Array.isArray(sw) || !Array.isArray(ne)) return null;
    const [south, west] = sw;
    const [north, east] = ne;
    const values = [west, south, east, north];
    if (!values.every((v): v is number => typeof v === "number" && Number.isFinite(v))) return null;
    return [west as number, south as number, east as number, north as number];
}

/**
 * Whether two extents share any point.
 *
 * @param a - An extent.
 * @param b - Another.
 * @returns `true` when they overlap or touch.
 */
function overlaps(a: Extent, b: Extent): boolean {
    return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
}

/**
 * The extents of the data files that carry at least one feature, those in longitudes and
 * latitudes: no view can be made of any other (`checkExtents` refuses it).
 *
 * @param assets - Data files, with their summaries.
 * @returns One extent per file whose summary gives one.
 */
export function dataExtents(assets: Iterable<DataAsset>): Extent[] {
    const out: Extent[] = [];
    for (const asset of assets) {
        // A collection emptied of its features keeps no place to look at.
        if (asset.summary?.count === 0) continue;
        const { bbox } = readPlace(asset.summary);
        if (bbox && !isOffGlobe(bbox)) out.push(bbox);
    }
    return out;
}

/**
 * Whether the data lies wholly outside the view the map starts on.
 *
 * @param profile - `profile.json` as it will be written.
 * @param extents - The extents of the data.
 * @returns `true` when the start is a `map.bounds` extent and no data extent meets it.
 */
export function startMissesData(profile: JsonObject, extents: readonly Extent[]): boolean {
    const start = startExtent(profile);
    return start !== null && extents.length > 0 && !extents.some((e) => overlaps(start, e));
}

/** The least margin around the data, in degrees: a single point still gets an area. */
const MIN_MARGIN = 0.05;

/** Five decimals: about a metre, plenty for where a map starts. */
const round = (v: number): number => Math.round(v * 1e5) / 1e5;

/** A value kept between two others. */
const clamp = (v: number, min: number, max: number): number => Math.min(Math.max(v, min), max);

/**
 * Makes the map start on an extent: `map.bounds` written, a `center` and `zoom` switched off,
 * in one step of the history. The extent is widened by a tenth on each side, and by at least
 * {@link MIN_MARGIN}: the core also bounds the navigation by `map.bounds`, and the data of a
 * single point would leave the map no room to move. It is kept within ±180 and ±85 degrees.
 *
 * @param extent - `[west, south, east, north]`, as the inspector measured the data.
 * @returns The command; it changes nothing without a `profile.json`.
 */
export function startOn(extent: Extent): Command {
    const dx = Math.max((extent[2] - extent[0]) / 10, MIN_MARGIN);
    const dy = Math.max((extent[3] - extent[1]) / 10, MIN_MARGIN);
    const west = round(clamp(extent[0] - dx, -180, 180));
    const south = round(clamp(extent[1] - dy, -85, 85));
    const east = round(clamp(extent[2] + dx, -180, 180));
    const north = round(clamp(extent[3] + dy, -85, 85));
    const bounds = [
        [south, west],
        [north, east],
    ];
    return {
        labelKey: "studio.cmd.startOn",
        labelParams: {},
        apply: (draft) => {
            const file = draft.files.get(PROFILE_FILE);
            if (!file) return draft;
            const next = fileWithout(
                fileWithout(fileWithValue(file, "/map/bounds", bounds), "/map/center"),
                "/map/zoom"
            );
            return next === file ? draft : withFiles(draft, [next]);
        },
    };
}
