/*!
 * @geoleaf/mcp — a photo of a place, whatever service it comes from
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the photo services have in common: a place asked, a photo found, and the order the photos
 * are looked at in. The nearest photo is often not one of the place — a car park, a hedge, the
 * twelfth frame of one drive — so the order spreads them over the series they belong to, and a
 * 360° view, whose flattened thumbnail misleads, comes after the others.
 *
 * Only the fields named here leave a service's answer: neither the camera's serial number nor the
 * rest of what a photo file holds is ever read into them.
 */

import { type JsonObject, isJsonObject, sanitizeJson } from "@geoleaf/profile-kit";

import type { Fetcher } from "../net/guarded-fetch.js";
import { boundedText } from "../net/sniff.js";
import { publishable } from "../net/ip-ranges.js";
import { parsedJson, PrepareError } from "./data-table.js";

/** A place to find photos of. */
export interface Place {
    readonly name: string;
    readonly lat: number;
    readonly lon: number;
}

/** A photo a service holds near a place. */
export interface Photo {
    readonly source: string;
    /** The address the map shows. */
    readonly address: string;
    /** The address of the small picture looked at to choose. */
    readonly thumbnail: string;
    /** The page of the photo on its service, where its licence is stated. */
    readonly page: string;
    readonly title: string | null;
    readonly author: string;
    /** `YYYY-MM-DD`, or what is known of it; `null` when the service holds none that is possible. */
    readonly date: string | null;
    readonly licence: string;
    /** Metres from the place asked. */
    readonly distance: number;
    readonly is360: boolean;
    /** The series the photo belongs to: one drive, one author. */
    readonly series: string;
}

/** A service of photos: what it holds near a place, the best first. */
export type PhotoService = (place: Place, radius: number, fetch: Fetcher) => Promise<Photo[]>;

/** The most bytes of a service's answer read. */
const MAX_ANSWER_BYTES = 4 * 1024 * 1024;

/**
 * The longest photo address kept. Commons writes the file's name twice in a thumbnail's, and a
 * name of 240 bytes outside ASCII takes 720 characters once percent-encoded.
 */
const MAX_PHOTO_URL = 2048;

/** The longest name, title or licence kept. */
const MAX_NAME = 80;

const EARTH_RADIUS = 6_371_000;

/**
 * The metres between a place and a position.
 *
 * @param place - The place.
 * @param lat - The latitude of the position.
 * @param lon - Its longitude.
 * @returns Whole metres, on a sphere.
 */
export function metresFrom(place: Place, lat: number, lon: number): number {
    const rad = Math.PI / 180;
    const [dLat, dLon] = [(lat - place.lat) * rad, (lon - place.lon) * rad];
    const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(place.lat * rad) * Math.cos(lat * rad) * Math.sin(dLon / 2) ** 2;
    return Math.round(2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h))));
}

/**
 * The text of a field, its HTML taken off: an author often comes as a link.
 *
 * @param value - The field, as the service wrote it.
 * @returns One bounded line without angle bracket, or `""`.
 */
export function plainText(value: unknown): string {
    if (typeof value !== "string") return "";
    const text = value
        .slice(0, 4096)
        .replace(/<[^<>]*>/g, " ")
        .replace(/&(?:nbsp|#160);/g, " ")
        .replace(/&(?:quot|#34);/g, '"')
        .replace(/&(?:apos|#0?39);/g, "'")
        .replace(/&amp;/g, "&")
        .replace(/[<>]/g, " ");
    return boundedText(text.replace(/\s+/g, " "), MAX_NAME);
}

/**
 * The day a photo was taken, as far as its field says it. A camera whose clock is wrong dates its
 * photos of 2074: such a date is worth none.
 *
 * @param value - The field, a date or a sentence holding one.
 * @param now - The current time, in milliseconds.
 * @returns `YYYY-MM-DD`, `YYYY` when the field gives no more, or `null`.
 */
export function dayOf(value: unknown, now: number = Date.now()): string | null {
    const text = plainText(value);
    const day = /\b(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?!\d)/.exec(text)?.[0];
    const found = day ?? /\b(?:1[89]|20)\d{2}\b/.exec(text)?.[0];
    if (found === undefined || found < "1826") return null;
    return found.slice(0, 10) > new Date(now).toISOString().slice(0, found.length) ? null : found;
}

/**
 * An address a published map may show an image from, or `null`.
 *
 * @param value - The field, as the service wrote it.
 * @returns The address without its query nor its fragment, which only trace who asks, its square
 *   brackets percent-encoded — the same address, which no longer closes a Markdown link. `null`
 *   past {@link MAX_PHOTO_URL} characters: cut, an address names something else.
 */
export function photoAddress(value: unknown): string | null {
    if (typeof value !== "string" || !URL.canParse(value)) return null;
    const url = new URL(value);
    url.search = "";
    url.hash = "";
    if (url.protocol !== "https:" || !publishable(url.href)) return null;
    url.pathname = url.pathname.replace(/\[/g, "%5B").replace(/\]/g, "%5D");
    return url.href.length <= MAX_PHOTO_URL ? url.href : null;
}

/**
 * Reads the JSON a service answers.
 *
 * @param url - The request.
 * @param fetch - The guarded fetcher.
 * @returns The document. Rejects with a `FetchRefused`, or a {@link PrepareError}: `http-status`
 *   (`rate` for a 429) or `bad-answer`.
 */
export async function readAnswer(url: string, fetch: Fetcher): Promise<JsonObject> {
    const reply = await fetch({ url, maxBytes: MAX_ANSWER_BYTES });
    if (reply.status === 429) {
        throw new PrepareError("rate", "the photo service asks to slow down: wait a minute");
    }
    if (reply.status !== 200) {
        throw new PrepareError("http-status", `the photo service answered ${reply.status}`);
    }
    try {
        // Measured before it is parsed: a third party's answer, like a downloaded file.
        const text = reply.truncated ? "" : new TextDecoder().decode(reply.body);
        const doc = sanitizeJson(parsedJson(text));
        if (isJsonObject(doc)) return doc;
    } catch (err) {
        if (!(err instanceof PrepareError)) throw err;
    }
    throw new PrepareError("bad-answer", "the photo service answered something else than photos");
}

/**
 * The photos in the order they are worth a look: one of each series first, then the second of
 * each; every plain photo before every 360° view.
 *
 * @param photos - The photos, the best first.
 * @returns The same photos.
 */
export function spread(photos: readonly Photo[]): Photo[] {
    const rankIn = new Map<string, number>();
    return photos
        .map((photo) => {
            const rank = rankIn.get(photo.series) ?? 0;
            rankIn.set(photo.series, rank + 1);
            return { photo, rank };
        })
        .sort((a, b) => Number(a.photo.is360) - Number(b.photo.is360) || a.rank - b.rank)
        .map(({ photo }) => photo);
}
