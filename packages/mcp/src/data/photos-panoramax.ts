/*!
 * @geoleaf/mcp — the photos Panoramax holds near a place
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Panoramax gathers street-level photos from several instances, each under its own licence. Most
 * are frames of a drive, one every few metres: the answer lists the nearest first, which are often
 * the same view twenty times, hence the spread over the drives.
 *
 * One request per place, by position: the service forbids sweeping a territory. Its search by
 * geometry is never used — it answered photos of the whole world, without an error.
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

const API = "https://api.panoramax.xyz/api/search";

/** The page of a photo, by its identifier. */
const VIEWER = "https://api.panoramax.xyz/#focus=pic&pic=";

/** The photos asked around one place. */
const ASKED = 60;

/** The field of view from which a photo is a 360° one, in degrees. */
const FULL_VIEW = 300;

/** The licences by the names a reader knows; another is shown as the service writes it. */
const LICENCES: ReadonlyMap<string, string> = new Map([
    ["etalab-2.0", "Licence Ouverte 2.0"],
    ["CC-BY-SA-4.0", "CC BY-SA 4.0"],
    ["CC-BY-4.0", "CC BY 4.0"],
]);

function positionOf(feature: JsonObject): [lon: number, lat: number] | null {
    const geometry = isJsonObject(feature["geometry"]) ? feature["geometry"] : {};
    const coordinates = geometry["coordinates"];
    if (!Array.isArray(coordinates)) return null;
    const [lon, lat] = coordinates;
    return typeof lon === "number" && typeof lat === "number" ? [lon, lat] : null;
}

/** Whether a photo's optics say it sees all around. */
function sees360(optics: JsonValue | undefined): boolean {
    const view = isJsonObject(optics) ? optics["field_of_view"] : undefined;
    return typeof view === "number" && view >= FULL_VIEW;
}

/** One feature of the answer as a photo, or `null` when it lacks what a credit or a map needs. */
function photoOf(feature: JsonObject, place: Place): Photo | null {
    const props = isJsonObject(feature["properties"]) ? feature["properties"] : {};
    const at = positionOf(feature);
    const id = plainText(feature["id"]);
    const address = photoAddress(props["geovisio:thumbnail"]);
    const author = plainText(props["geovisio:producer"]);
    const licence = plainText(props["license"]);
    if (at === null || address === null || !/^[\da-f-]{36}$/.test(id)) return null;
    if (author === "" || licence === "") return null;
    return {
        source: "Panoramax",
        address,
        thumbnail: address,
        page: `${VIEWER}${id}`,
        title: null,
        author,
        date: dayOf(props["datetime"]),
        licence: LICENCES.get(licence) ?? licence,
        distance: metresFrom(place, at[1], at[0]),
        is360: sees360(props["pers:interior_orientation"]),
        series:
            plainText(feature["collection"]) ||
            `${author} ${plainText(props["datetime"]).slice(0, 10)}`,
    };
}

/**
 * The photos Panoramax holds around a place, one of each drive first.
 *
 * @param place - The place.
 * @param radius - How far, in metres.
 * @param fetch - The guarded fetcher.
 * @returns The photos; none when Panoramax has none. Rejects as `readAnswer` does.
 */
export const panoramaxPhotos: PhotoService = async (place, radius, fetch) => {
    const params = new URLSearchParams({
        place_position: `${place.lon},${place.lat}`,
        place_distance: `0-${radius}`,
        limit: String(ASKED),
    });
    const doc = await readAnswer(`${API}?${params.toString()}`, fetch);
    const features = Array.isArray(doc["features"]) ? doc["features"] : [];
    return spread(
        features
            .map((feature) => (isJsonObject(feature) ? photoOf(feature, place) : null))
            .filter((photo) => photo !== null)
            .sort((a, b) => a.distance - b.distance)
    );
};
