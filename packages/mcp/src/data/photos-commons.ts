/*!
 * @geoleaf/mcp — the photos Wikimedia Commons holds near a place
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Commons holds photos people took of places, under free licences only, many with a position. One
 * request gives those around a place with their author and licence. The photos whose title says a
 * word of the place's name come first: near a lighthouse, « Phare du cap Fréhel » is worth more
 * than a nearer gull.
 */

import { type JsonObject, type JsonValue, isJsonObject } from "@geoleaf/profile-kit";

import {
    dayOf,
    metresFrom,
    photoAddress,
    plainText,
    readAnswer,
    spread,
    type Photo,
    type Place,
    type PhotoService,
} from "./photo.js";

const API = "https://commons.wikimedia.org/w/api.php";

/** The width the map shows, and the one looked at: two of the widths Commons keeps ready. */
const SHOWN_WIDTH = 500;
const THUMBNAIL_WIDTH = 330;

/** The photos asked around one place. */
const ASKED = 50;

const PHOTO_TYPES: ReadonlySet<unknown> = new Set(["image/jpeg", "image/png"]);

function requestFor(place: Place, radius: number): string {
    const params = new URLSearchParams({
        action: "query",
        format: "json",
        formatversion: "2",
        generator: "geosearch",
        ggsnamespace: "6",
        ggscoord: `${place.lat}|${place.lon}`,
        ggsradius: String(radius),
        ggslimit: String(ASKED),
        prop: "imageinfo|coordinates",
        colimit: String(ASKED),
        iiprop: "url|mime|extmetadata",
        iiurlwidth: String(SHOWN_WIDTH),
        iiextmetadatafilter: "LicenseShortName|Artist|Attribution|DateTimeOriginal",
    });
    return `${API}?${params.toString()}`;
}

/** The words of a text worth comparing, without case nor accents. */
function wordsOf(text: string): string[] {
    const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    return plain.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3);
}

const objectsIn = (value: JsonValue | undefined): JsonObject[] =>
    Array.isArray(value) ? value.filter((v) => isJsonObject(v)) : [];

/** A field of a photo's file page, as plain text. */
function fieldOf(meta: JsonValue | undefined, key: string): string {
    const field = isJsonObject(meta) ? meta[key] : undefined;
    return isJsonObject(field) ? plainText(field["value"]) : "";
}

/** The metres to a photo; 0 when the answer gives it no position, though it was found by it. */
function distanceOf(page: JsonObject, place: Place): number {
    const at = objectsIn(page["coordinates"])[0];
    const [lat, lon] = [at?.["lat"], at?.["lon"]];
    return typeof lat === "number" && typeof lon === "number" ? metresFrom(place, lat, lon) : 0;
}

/** One page of the answer as a photo, or `null` when it lacks what a credit or a map needs. */
function photoOf(page: JsonObject, place: Place): Photo | null {
    const info = objectsIn(page["imageinfo"])[0];
    if (info === undefined || !PHOTO_TYPES.has(info["mime"])) return null;
    const meta = info["extmetadata"];
    const address = photoAddress(info["thumburl"]);
    const filePage = photoAddress(info["descriptionurl"]);
    const author = fieldOf(meta, "Attribution") || fieldOf(meta, "Artist");
    const licence = fieldOf(meta, "LicenseShortName");
    if (address === null || filePage === null || author === "" || licence === "") return null;
    const title = plainText(page["title"])
        .replace(/^File:/, "")
        .replace(/\.\w{3,4}$/, "");
    return {
        source: "Wikimedia Commons",
        address,
        thumbnail: address.replace(`/${SHOWN_WIDTH}px-`, `/${THUMBNAIL_WIDTH}px-`),
        page: filePage,
        title,
        author,
        date: dayOf(fieldOf(meta, "DateTimeOriginal")),
        licence,
        distance: distanceOf(page, place),
        is360: /\b360\b|panosphere|photosphere|equirectangular/i.test(title),
        series: author,
    };
}

/**
 * The photos Commons holds around a place, those that name it first.
 *
 * @param place - The place.
 * @param radius - How far, in metres.
 * @param fetch - The guarded fetcher.
 * @returns The photos; none when Commons has none. Rejects as `readAnswer` does.
 */
export const commonsPhotos: PhotoService = async (place, radius, fetch) => {
    const doc = await readAnswer(requestFor(place, radius), fetch);
    const query = isJsonObject(doc["query"]) ? doc["query"] : {};
    const wanted = new Set(wordsOf(place.name));
    const named = (photo: Photo): number =>
        new Set(wordsOf(photo.title ?? "").filter((word) => wanted.has(word))).size;
    const photos = objectsIn(query["pages"])
        .map((page) => photoOf(page, place))
        .filter((photo) => photo !== null)
        .map((photo) => ({ photo, words: named(photo) }))
        .sort((a, b) => b.words - a.words || a.photo.distance - b.photo.distance)
        .map(({ photo }) => photo);
    return spread(photos);
};
