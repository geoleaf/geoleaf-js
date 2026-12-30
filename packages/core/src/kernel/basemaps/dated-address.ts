/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Addresses that hold a date — `{time}` in the tiles or the picture of an image layer or a basemap.
 *
 * The timeline plugin moves such an address from date to date. Until it does, or without it, the
 * address names the first declared date: `{time}` sent as it is would only bring errors.
 */
import { dateFromNow } from "../../utils/general/date-from-now.js";
import type { BasemapDefinition } from "./basemaps-types.js";

const _TOKEN = /\{time\}|%7Btime%7D/gi;

/** The first of a `dates` declaration: a list, or a first and a last date at a regular step. */
function _first(dates: unknown): unknown {
    if (Array.isArray(dates)) return dateFromNow(dates[0]);
    if (typeof dates !== "object" || dates === null || !("from" in dates)) return null;
    return dateFromNow(dates.from, "step" in dates ? dates.step : undefined);
}

/**
 * The first date a `time` block declares, as written; one written from now as the date it stands for.
 * `null` when the block lists none, or one that does not read: no service knows what `now` means.
 */
function _firstDate(time: unknown): string | null {
    if (typeof time !== "object" || time === null || !("dates" in time)) return null;
    const first = _first(time.dates);
    if (typeof first === "string" && first.trim().toLowerCase().startsWith("now")) return null;
    return typeof first === "string" || typeof first === "number" ? String(first) : null;
}

/**
 * An address at the first date its `time` block declares.
 *
 * @param url - The address; returned as it is when it holds no `{time}`.
 * @param time - The `time` block of the layer or of the basemap.
 * @returns The address.
 */
export function atFirstDate(url: string, time: unknown): string {
    const date = _firstDate(time);
    return date === null ? url : url.replace(_TOKEN, encodeURIComponent(date));
}

/**
 * A basemap definition whose addresses name the first declared date.
 *
 * @param definition - The definition; returned as it is without a `time` block.
 * @returns The definition to draw.
 */
export function definitionAtFirstDate(definition: BasemapDefinition): BasemapDefinition {
    const { time, url, tiles, wms, imageSource } = definition;
    if (time === undefined) return definition;
    const dated = { ...definition };
    if (url) dated.url = atFirstDate(url, time);
    if (tiles) dated.tiles = tiles.map((tile) => atFirstDate(tile, time));
    if (wms?.url) dated.wms = { ...wms, url: atFirstDate(wms.url, time) };
    if (imageSource?.url) {
        dated.imageSource = { ...imageSource, url: atFirstDate(imageSource.url, time) };
    }
    return dated;
}
