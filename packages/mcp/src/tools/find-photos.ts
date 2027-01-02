/*!
 * @geoleaf/mcp — find_photos: photos of places, to look at before choosing
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Finds free photos near places and hands them back as images: the model looks, keeps the one that
 * shows the place, or none. No rule here can tell a lighthouse from its car park.
 *
 * Wikimedia Commons is asked first, since its photos are of places; Panoramax completes it where
 * Commons lacks some — a street, a hamlet. Nothing is written: the photo kept becomes three columns
 * of the data, its address, its credit and its page, through `prepare_data` or `add_join`.
 *
 * « No photo here » and « the service did not answer » are two answers: the first ends the search,
 * the second does not.
 */

import { z } from "zod";

import { layerAssets, layerIds } from "@geoleaf/profile-kit";

import { PrepareError, readGeoJson, type Row } from "../data/data-table.js";
import type { Photo, PhotoService, Place } from "../data/photo.js";
import { photoAddress } from "../data/photo.js";
import { commonsPhotos } from "../data/photos-commons.js";
import { panoramaxPhotos } from "../data/photos-panoramax.js";
import { readSourceText } from "../data/source-text.js";
import { FetchRefused } from "../net/guarded-fetch.js";
import { boundedText, safeText } from "../net/sniff.js";
import { RootError, rootRefusal } from "../profile-root.js";
import { fieldNameSchema, shownTextSchema } from "../profile/attribute-fields.js";
import { layerNames } from "../profile/layer-inventory.js";
import { openProfile } from "../profile/open-profile.js";
import {
    defineTool,
    ok,
    refuse,
    type Fetcher,
    type Outcome,
    type ToolContext,
    type ToolImage,
    type ToolJson,
} from "../tool.js";
import { identifierSchema, profileIdSchema } from "./validate-profile.js";

/** The places of one call: with {@link PER_PLACE} photos each, the answer stays under a megabyte. */
const MAX_PLACES = 5;

/** The photos shown for one place. */
const PER_PLACE = 3;

/** The most photos a call may pass over, for a place looked at before. */
const MAX_SKIP = 30;

/** The largest thumbnail handed back, in bytes: theirs weigh 20 to 60 KB. */
const MAX_THUMBNAIL_BYTES = 110_000;

/** The longest credit. */
const MAX_CREDIT = 200;

const SERVICES: Readonly<Record<"commons" | "panoramax", PhotoService>> = {
    commons: commonsPhotos,
    panoramax: panoramaxPhotos,
};

const inputSchema = z.object({
    places: z
        .array(
            z.object({
                name: shownTextSchema(120).describe(
                    "What the photo must show, as its photographer would name it: « Phare du cap Fréhel », not « Day 1 »."
                ),
                lat: z.number().min(-90).max(90),
                lon: z.number().min(-180).max(180),
            })
        )
        .min(1)
        .max(MAX_PLACES)
        .optional()
        .describe(
            `The places, at most ${MAX_PLACES} per call. Aim at the sight itself, not at the end of the stage. Required unless layer is given.`
        ),
    layer: z
        .object({
            profile: profileIdSchema,
            layer: identifierSchema.describe("A layer of points whose data is in the profile."),
            name: fieldNameSchema.describe("The property that names its features."),
            from: z
                .number()
                .int()
                .min(0)
                .default(0)
                .describe("The rank of the first feature read: the answer gives the next one."),
        })
        .optional()
        .describe("Instead of places: the features of a layer already on the map."),
    radius: z
        .number()
        .int()
        .min(50)
        .max(2000)
        .default(500)
        .describe("How far from the place, in metres."),
    skip: z
        .number()
        .int()
        .min(0)
        .max(MAX_SKIP)
        .default(0)
        .describe("Photos already seen for these places and refused: shows the next ones."),
    sources: z
        .array(z.enum(["commons", "panoramax"]))
        .min(1)
        .max(2)
        .default(["commons", "panoramax"])
        .describe(
            "commons: Wikimedia Commons, photos of sights. panoramax: street-level views, for a street or a place few people photograph. By default the second completes the first."
        ),
});

type PhotoArgs = z.infer<typeof inputSchema>;

/** Why a service gave nothing. */
interface Failure {
    readonly source: string;
    readonly code: string;
    readonly reason: string;
}

/** A photo and the bytes of its thumbnail. */
interface SeenPhoto {
    readonly photo: Photo;
    readonly image: ToolImage;
}

/** What was found for one place. */
interface Found {
    readonly place: Place;
    readonly seen: readonly SeenPhoto[];
    readonly failures: readonly Failure[];
    /** Photos listed whose thumbnail could not be read. */
    readonly unread: number;
    readonly hasMore: boolean;
}

function failureOf(source: string, err: unknown): Failure {
    if (err instanceof FetchRefused || err instanceof PrepareError)
        return { source, code: err.code, reason: err.message };
    throw err;
}

/** The type of an image by its first bytes; `null` for anything but a JPEG or a PNG. */
function imageType(bytes: Uint8Array): ToolImage["mimeType"] | null {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
    const isPng = [0x89, 0x50, 0x4e, 0x47].every((byte, i) => bytes[i] === byte);
    return isPng ? "image/png" : null;
}

/**
 * The thumbnail of a photo, why it was refused, or `null` when it does not read. An instance that answers by a
 * redirection keeps the picture on another host: the map is given that address, since the page
 * is allowed the hosts it is given and no other.
 */
async function look(photo: Photo, fetch: Fetcher): Promise<SeenPhoto | Failure | null> {
    try {
        const reply = await fetch({ url: photo.thumbnail, maxBytes: MAX_THUMBNAIL_BYTES });
        const mimeType = imageType(reply.body);
        if (reply.status !== 200 || reply.truncated || mimeType === null) return null;
        const isMoved = new URL(reply.finalUrl).host !== new URL(photo.thumbnail).host;
        const address = isMoved ? photoAddress(reply.finalUrl) : photo.address;
        if (address === null) return null;
        const data = Buffer.from(reply.body).toString("base64");
        return { photo: { ...photo, address }, image: { data, mimeType } };
    } catch (err) {
        return failureOf(photo.source, err);
    }
}

/** The photos of one place: each service is asked only when the ones before lack some. */
async function photosAt(place: Place, args: PhotoArgs, fetch: Fetcher): Promise<Found> {
    const listed: Photo[] = [];
    const failures: Failure[] = [];
    const wanted = args.skip + PER_PLACE;
    for (const source of new Set(args.sources)) {
        if (listed.length >= wanted) break;
        try {
            listed.push(...(await SERVICES[source](place, args.radius, fetch)));
        } catch (err) {
            failures.push(failureOf(source, err));
        }
    }
    const chosen = listed.slice(args.skip, wanted);
    const looked = await Promise.all(chosen.map((photo) => look(photo, fetch)));
    const seen = looked.flatMap((one) => (one !== null && "photo" in one ? [one] : []));
    // One line per cause: three thumbnails refused by the same limit are one thing to know.
    const refused = looked.flatMap((one) => (one !== null && "code" in one ? [one] : []));
    failures.push(...new Map(refused.map((f) => [`${f.source} ${f.code}`, f])).values());
    return {
        place,
        seen,
        failures,
        unread: chosen.length - seen.length,
        hasMore: listed.length > wanted && wanted <= MAX_SKIP,
    };
}

/** The credit to show with a photo: its author, its date, its licence and where it comes from. */
function creditOf({ author, date, licence, source }: Photo): string {
    // Some authors write their whole credit where their name goes, licence and service included.
    const rest = [date, licence, source].filter((part) => part !== null && !author.includes(part));
    return boundedText([author, ...rest].join(", "), MAX_CREDIT);
}

/** What the answer says of a place; `rank` numbers its images among all those handed back. */
function placeJson(found: Found, rank: number): ToolJson {
    const { place, seen, failures, unread } = found;
    return {
        name: safeText(place.name),
        photos: seen.map(({ photo }, i) => ({
            image: rank + i + 1,
            photo: photo.address,
            photo_credit: creditOf(photo),
            photo_page: photo.page,
            ...(photo.title !== null ? { title: photo.title } : {}),
            distance: photo.distance,
            ...(photo.date === null ? { date: "unknown" } : {}),
            ...(photo.is360 ? { is360: true } : {}),
        })),
        ...(seen.length === 0 && failures.length === 0 && unread === 0
            ? { note: "no photo there: widen radius, or leave the place without one" }
            : {}),
        ...(failures.length > 0 ? { failed: failures.map((f) => ({ ...f })) } : {}),
        ...(unread > 0 ? { unread } : {}),
        ...(found.hasMore ? { more: true } : {}),
    };
}

/** One coordinate; `NaN` for what is neither a number nor its text, which `Number()` may refuse. */
function coordinateOf(value: unknown): number {
    return typeof value === "number" || typeof value === "string" ? Number(value) : Number.NaN;
}

/** The position of a point as two numbers; none for any other geometry. */
function pointOf(geometry: unknown): number[] {
    if (geometry === null || typeof geometry !== "object") return [];
    if (!("type" in geometry) || geometry.type !== "Point") return [];
    const at: unknown = "coordinates" in geometry ? geometry.coordinates : null;
    const position = Array.isArray(at) ? at.slice(0, 2).map(coordinateOf) : [];
    return position.every(Number.isFinite) ? position : [];
}

/** The place a feature marks, or `null` when it is no point. */
function placeOf(row: Row, name: string, rank: number): Place | null {
    const [lon, lat] = pointOf(row.geometry);
    if (lon === undefined || lat === undefined) return null;
    return { name: String(row.cells.get(name) ?? rank), lat, lon };
}

/** The places of a layer, from the rank asked, and the rank to go on from. */
async function placesOfLayer(
    root: string,
    asked: NonNullable<PhotoArgs["layer"]>
): Promise<{ places: Place[]; next: number | null } | Outcome> {
    const opened = await openProfile(root, asked.profile);
    if (!layerIds(opened.draft).includes(asked.layer)) {
        return refuse("no-layer", "the profile has no layer of that name", {
            layers: layerNames(opened.draft),
        });
    }
    const asset = layerAssets(opened.draft, asked.layer).find((a) => /\.(geo)?json$/.test(a.path));
    const bytes = asset === undefined ? undefined : opened.bytes.get(asset.path);
    if (bytes === undefined) {
        return refuse(
            "no-features",
            "this layer has no GeoJSON in the profile to read places from: give places instead"
        );
    }
    const table = readGeoJson(readSourceText(bytes).text);
    if (!table.columns.includes(asked.name)) {
        return refuse("unknown-field", "the features have no property of that name", {
            fields: table.columns.slice(0, 20).map(safeText),
        });
    }
    const end = asked.from + MAX_PLACES;
    const places = table.rows
        .slice(asked.from, end)
        .map((row, i) => placeOf(row, asked.name, asked.from + i + 1));
    if (places.length === 0 || places.includes(null)) {
        return refuse(
            "not-points",
            places.length === 0
                ? "the layer has no feature from that rank on"
                : "a feature of this layer is no point: give the places its photos should show"
        );
    }
    return {
        places: places.filter((place) => place !== null),
        next: end < table.rows.length ? end : null,
    };
}

const NEXT =
    "Look at each image: keep one only if it shows the place and would please the reader, and say which places stay without a photo. A 360° view shows distorted. For a place marked failed with rate, call again in a minute: ten places take two calls. Write photo, photo_credit and photo_page as they are, in three columns of the rows (prepare_data) or of a table joined to the layer (add_join), then set_fields with photo as an image, photo_credit as text and photo_page as a link with showLabel false. For several photos of one place, write them in one value of a row, a list of {src: photo, credit: photo_credit, page: photo_page}, and set_fields with widget gallery. The photo stays on its service: the map shows it from there.";

/**
 * Finds photos of places.
 *
 * @param ctx - The tool context: the root, for a layer's places, and the guarded fetcher.
 * @param args - The arguments, as the schema checked them.
 * @returns The photos of each place with their credit, and their thumbnails as images; a refusal
 *   when no service answered for any place.
 */
async function findPhotos(ctx: ToolContext, args: PhotoArgs): Promise<Outcome> {
    if ((args.places === undefined) === (args.layer === undefined)) {
        return refuse("places-or-layer", "give either places or layer");
    }
    try {
        const from =
            args.layer === undefined
                ? { places: args.places ?? [], next: null }
                : await placesOfLayer(ctx.root, args.layer);
        if ("ok" in from) return from;
        const found = await Promise.all(from.places.map((p) => photosAt(p, args, ctx.fetch)));
        const failures = found.flatMap((f) => f.failures);
        if (found.every((f) => f.seen.length === 0 && f.failures.length > 0)) {
            return refuse(
                "photos-unavailable",
                "the photo services gave nothing to look at (see details.failed): this says nothing of the photos they hold; with rate, call again in a minute",
                { failed: failures.slice(0, 2).map((f) => ({ ...f })) }
            );
        }
        const images: ToolImage[] = [];
        const places = found.map((f) => {
            const json = placeJson(f, images.length);
            images.push(...f.seen.map(({ image }) => image));
            return json;
        });
        return ok(
            { places, ...(from.next !== null ? { nextFrom: from.next } : {}), next: NEXT },
            images
        );
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        if (err instanceof PrepareError) return refuse(err.code, err.message);
        throw err;
    }
}

/** The `find_photos` tool: photos of places, handed back as images. */
export const findPhotosTool = defineTool({
    name: "find_photos",
    title: "Find photos of places",
    description:
        "Finds free photos near places — the stages of a trip, the points of a layer — on Wikimedia Commons, completed by Panoramax, and hands their thumbnails back as images to look at: each with its address, its ready credit (author, date, licence, source), its distance. Call it only to put photos on a map, one call per group of places: the services forbid sweeping a territory. The positions are sent to them. It chooses nothing and writes nothing: a near photo often shows something else, so keep one only after looking, and none rather than a wrong one. No photo and a service that does not answer are two different answers.",
    quotesData: true,
    input: inputSchema,
    readOnly: true,
    openWorld: true,
    run: (args, ctx) => findPhotos(ctx, args),
});
