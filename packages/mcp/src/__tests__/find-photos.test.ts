/**
 * `find_photos`: what two services answer, turned into photos to look at. The services are third
 * parties: their HTML, their hidden characters, their camera data and their wrong dates stay out.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { dayOf, photoAddress, plainText, spread, type Photo } from "../data/photo.js";
import { FetchRefused, type FetchRequest } from "../net/guarded-fetch.js";
import type { Fetcher, Outcome } from "../tool.js";
import { addLayerTool } from "../tools/add-layer.js";
import { findPhotosTool } from "../tools/find-photos.js";
import { contextOn, fakeFetcher, tempRoot } from "./helpers.js";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const THUMB = "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/11";
const INSTANCE = "https://panoramax.example.org/derivates";

interface CommonsCase {
    readonly title: string;
    readonly artist?: string;
    readonly date?: string;
    readonly lat?: number;
    readonly licence?: string;
    readonly mime?: string;
}

const commonsPage = (c: CommonsCase): object => {
    const file = c.title.replaceAll(" ", "_");
    return {
        title: `File:${c.title}.jpg`,
        imageinfo: [
            {
                mime: c.mime ?? "image/jpeg",
                thumburl: `${THUMB}/${file}.jpg/500px-${file}.jpg?utm_source=commons`,
                descriptionurl: `https://commons.wikimedia.org/wiki/File:${file}.jpg`,
                extmetadata: {
                    Artist: { value: c.artist ?? '<a href="//x.org/U" title="U">Ann</a>' },
                    LicenseShortName: { value: c.licence ?? "CC BY-SA 4.0" },
                    DateTimeOriginal: { value: c.date ?? "Taken on\u00a07 September 2007" },
                },
            },
        ],
        coordinates: [{ lat: c.lat ?? 48.684, lon: -2.318 }],
    };
};

interface PanoramaxCase {
    readonly n: number;
    readonly drive?: string;
    readonly view?: number;
    readonly date?: string;
}

const panoramaxFeature = (c: PanoramaxCase): object => ({
    id: `00000000-0000-4000-8000-${String(c.n).padStart(12, "0")}`,
    collection: c.drive ?? "drive-a",
    geometry: { type: "Point", coordinates: [-2.318, 48.684 + c.n / 10_000] },
    properties: {
        "geovisio:thumbnail": `${INSTANCE}/${c.n}.jpg`,
        "geovisio:producer": "motocultrice",
        license: "CC-BY-SA-4.0",
        datetime: c.date ?? "2024-09-15T10:20:46+00:00",
        "pers:interior_orientation": { field_of_view: c.view ?? 70 },
        exif: { "Exif.Photo.BodySerialNumber": "SERIAL-123" },
    },
});

type Answer = { readonly status?: number; readonly body?: string | Uint8Array } | Error;

/** The two services, and thumbnails that read unless `thumbnail` says otherwise. */
function services(
    commons: readonly object[] | Answer,
    panoramax: readonly object[] | Answer = [],
    thumbnail: (
        req: FetchRequest
    ) => { body: Uint8Array | string; finalUrl?: string } | Error = () => ({
        body: JPEG,
    })
): Fetcher & { calls: FetchRequest[] } {
    const calls: FetchRequest[] = [];
    const answerOf = (req: FetchRequest): Answer & { finalUrl?: string } => {
        const isListed = (v: readonly object[] | Answer): v is readonly object[] =>
            Array.isArray(v);
        if (req.url.startsWith("https://commons.wikimedia.org/w/api.php"))
            return isListed(commons)
                ? { body: JSON.stringify({ query: { pages: commons } }) }
                : commons;
        if (req.url.startsWith("https://api.panoramax.xyz/api/search?"))
            return isListed(panoramax)
                ? { body: JSON.stringify({ features: panoramax }) }
                : panoramax;
        return thumbnail(req);
    };
    return Object.assign(
        (req: FetchRequest) => {
            calls.push(req);
            return fakeFetcher({ [req.url]: answerOf(req) })(req);
        },
        { calls }
    );
}

const PLACE = { name: "Phare du cap Fréhel", lat: 48.684, lon: -2.318 };

const run = (
    fetch: Fetcher,
    args: object = { places: [PLACE] },
    root = "/nowhere"
): Promise<Outcome> => findPhotosTool.run(findPhotosTool.input.parse(args), contextOn(root, fetch));

interface Shown {
    readonly photos: ReadonlyArray<Record<string, unknown>>;
    readonly [key: string]: unknown;
}

const placesOf = (out: Outcome): readonly Shown[] => {
    if (!out.ok) throw new Error(JSON.stringify(out));
    return (out.data as unknown as { places: readonly Shown[] }).places;
};

describe("find_photos", () => {
    it("a field that cannot be turned into text costs one photo, not the answer", async () => {
        const unreadable = { toString: 1, valueOf: 1 };
        const broken = [
            { ...panoramaxFeature({ n: 1 }), id: unreadable },
            { ...panoramaxFeature({ n: 2 }), collection: unreadable },
        ];
        const [place] = placesOf(await run(services([], [...broken, panoramaxFeature({ n: 3 })])));
        expect(place?.photos).toHaveLength(2);
    });

    it("hands back each photo with its ready credit and its image, in the same order", async () => {
        const out = await run(services([commonsPage({ title: "Phare du Cap Frehel" })]));
        expect(placesOf(out)).toEqual([
            {
                name: PLACE.name,
                photos: [
                    {
                        image: 1,
                        photo: `${THUMB}/Phare_du_Cap_Frehel.jpg/500px-Phare_du_Cap_Frehel.jpg`,
                        photo_credit: "Ann, 2007, CC BY-SA 4.0, Wikimedia Commons",
                        title: "Phare du Cap Frehel",
                        photo_page:
                            "https://commons.wikimedia.org/wiki/File:Phare_du_Cap_Frehel.jpg",
                        distance: 0,
                    },
                ],
            },
        ]);
        expect(out.ok && out.images).toEqual([
            { data: Buffer.from(JPEG).toString("base64"), mimeType: "image/jpeg" },
        ]);
    });

    it("puts the photos that name the place before the nearer ones, one author after the other", async () => {
        const fetch = services([
            commonsPage({ title: "Gull" }),
            commonsPage({ title: "Phare 1", lat: 48.685 }),
            commonsPage({ title: "Phare 2", lat: 48.686 }),
            commonsPage({ title: "Le cap et le phare", lat: 48.687, artist: "Bob" }),
        ]);
        const [place] = placesOf(await run(fetch));
        expect(place?.photos.map((p) => p["title"])).toEqual([
            "Phare 1",
            "Le cap et le phare",
            "Phare 2",
        ]);
        expect(place?.["more"]).toBe(true);
        const [after] = placesOf(await run(fetch, { places: [PLACE], skip: 3 }));
        expect(after?.photos[0]?.["title"]).toBe("Gull");
    });

    it("asks Panoramax only where Commons lacks photos", async () => {
        const three = [1, 2, 3].map((n) => commonsPage({ title: `Phare ${n}` }));
        const full = services(three);
        await run(full);
        expect(full.calls.some((c) => c.url.includes("panoramax"))).toBe(false);
        const short = services([three[0] ?? {}], [panoramaxFeature({ n: 1 })]);
        const [place] = placesOf(await run(short));
        expect(place?.photos.map((p) => p["photo_credit"])).toEqual([
            "Ann, 2007, CC BY-SA 4.0, Wikimedia Commons",
            "motocultrice, 2024-09-15, CC BY-SA 4.0, Panoramax",
        ]);
        const search = new URL(short.calls.find((c) => c.url.includes("/api/search"))?.url ?? "");
        expect(search.searchParams.get("place_position")).toBe("-2.318,48.684");
        expect(search.searchParams.get("place_distance")).toBe("0-500");
    });

    it("spreads the frames of a drive and puts a 360° view last, said as such", async () => {
        const fetch = services(
            [],
            [
                panoramaxFeature({ n: 1, view: 360, drive: "c" }),
                panoramaxFeature({ n: 2 }),
                panoramaxFeature({ n: 3 }),
                panoramaxFeature({ n: 4, drive: "b" }),
            ]
        );
        const [first] = placesOf(await run(fetch));
        expect(first?.photos.map((p) => p["photo"])).toEqual(
            [2, 4, 3].map((n) => `${INSTANCE}/${n}.jpg`)
        );
        const [rest] = placesOf(await run(fetch, { places: [PLACE], skip: 3 }));
        expect(rest?.photos).toMatchObject([{ photo: `${INSTANCE}/1.jpg`, is360: true }]);
    });

    it("lets nothing of the camera out, nor an impossible date", async () => {
        const out = await run(
            services([], [panoramaxFeature({ n: 1, date: "2074-01-01T00:00:00Z" })])
        );
        expect(JSON.stringify(out)).not.toMatch(/SERIAL|exif|2074/i);
        expect(placesOf(out)[0]?.photos[0]).toMatchObject({
            date: "unknown",
            photo_credit: "motocultrice, CC BY-SA 4.0, Panoramax",
        });
    });

    it("tells a place without photo from a service that does not answer", async () => {
        const [none] = placesOf(await run(services([], [])));
        expect(none).toMatchObject({ photos: [], note: expect.stringContaining("no photo") });
        expect(none?.["failed"]).toBeUndefined();
        const down = { status: 503 };
        expect(await run(services(down, down))).toMatchObject({
            ok: false,
            code: "photos-unavailable",
            details: { failed: [{ code: "http-status" }, { code: "http-status" }] },
        });
        const [half] = placesOf(await run(services(down, [panoramaxFeature({ n: 1 })])));
        expect(half).toMatchObject({
            photos: [{ image: 1 }],
            failed: [{ source: "commons", code: "http-status" }],
        });
    });

    it("calls a page in place of the answer, or a 429, by its name", async () => {
        const page = { body: "<html>busy</html>" };
        expect(await run(services(page, { status: 429 }))).toMatchObject({
            ok: false,
            details: { failed: [{ code: "bad-answer" }, { code: "rate" }] },
        });
    });

    it("says a limit reached on the thumbnails, once, not as an absence", async () => {
        const pages = [1, 2, 3].map((n) => commonsPage({ title: `Phare ${n}` }));
        const refused = new FetchRefused("rate", "too many requests");
        const [place] = placesOf(
            await run(
                services(pages, [], (req) =>
                    req.url.includes("Phare_1") ? { body: JPEG } : refused
                )
            )
        );
        expect(place).toMatchObject({ photos: [{ title: "Phare 1" }], unread: 2 });
        expect(place?.["failed"]).toEqual([
            { source: "Wikimedia Commons", code: "rate", reason: "too many requests" },
        ]);
    });

    it("gives the map the address the picture is really at, without what traces the visitor", async () => {
        const moved = "https://storage.example.net/1.jpg";
        const [place] = placesOf(
            await run(
                services([], [panoramaxFeature({ n: 1 })], () => ({
                    body: JPEG,
                    finalUrl: `${moved}?token=x`,
                }))
            )
        );
        expect(place?.photos[0]?.["photo"]).toBe(moved);
    });

    it.each([
        ["a page in place of the image", "<html></html>"],
        ["an image over the bound", new Uint8Array(200_000).fill(0xff)],
    ])("leaves out %s", async (_, body) => {
        const out = await run(services([commonsPage({ title: "Phare" })], [], () => ({ body })));
        expect(placesOf(out)[0]).toMatchObject({ photos: [], unread: 1 });
        expect(out.ok && out.images).toBeFalsy();
    });

    it("keeps out a drawing, a photo without licence and an address no map may name", async () => {
        const local = JSON.parse(
            JSON.stringify(panoramaxFeature({ n: 1 })).replace(INSTANCE, "https://127.0.0.1")
        ) as object;
        const fetch = services(
            [
                commonsPage({ title: "Plan", mime: "image/svg+xml" }),
                commonsPage({ title: "P", licence: "" }),
            ],
            [local]
        );
        expect(placesOf(await run(fetch))[0]?.photos).toEqual([]);
    });
});

describe("the fields of a photo service", () => {
    it("reads an author out of its HTML, without a tag left", () => {
        expect(plainText('<a href="x">Jérôme&nbsp;Bon</a> from Paris &amp; Rome')).toBe(
            "Jérôme Bon from Paris & Rome"
        );
        expect(plainText("<<b>script>alert(1)</b> \u202e x")).not.toMatch(/[<>\u202e]/);
    });

    it("reads a day, a year, or nothing", () => {
        const now = Date.UTC(2026, 11, 30);
        expect(dayOf("2013-05-07 11:47:54", now)).toBe("2013-05-07");
        expect(dayOf("Taken on 7 September 2007", now)).toBe("2007");
        for (const wrong of ["2074-01-01", "2027-01-01", "unknown", "0001-01-01", null])
            expect(dayOf(wrong, now)).toBeNull();
    });

    it("takes https addresses of public hosts only", () => {
        expect(photoAddress("https://a.example.org/x.jpg?u=1#f")).toBe(
            "https://a.example.org/x.jpg"
        );
        for (const wrong of [
            "http://a.example.org/x.jpg",
            "https://localhost/x.jpg",
            "javascript:1",
            3,
        ])
            expect(photoAddress(wrong)).toBeNull();
        // Square brackets are encoded, which names the same file and closes no Markdown link.
        expect(photoAddress("https://a.example.org/![x](y).jpg")).toBe(
            "https://a.example.org/!%5Bx%5D(y).jpg"
        );
        // A long name outside ASCII is kept whole, an endless one is no address.
        const name = encodeURIComponent("я".repeat(120));
        expect(photoAddress(`https://a.example.org/${name}/500px-${name}`)).toContain(name);
        expect(photoAddress(`https://a.example.org/${"a".repeat(3000)}`)).toBeNull();
    });

    it("spread keeps every photo", () => {
        const photo = (series: string, is360 = false): Photo => ({ series, is360 }) as Photo;
        const all = [photo("a"), photo("a"), photo("b", true), photo("c")];
        expect(spread(all).map((p) => p.series)).toEqual(["a", "c", "a", "b"]);
    });
});

describe("find_photos on a layer", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    beforeEach(async () => {
        ({ root, cleanup } = await tempRoot());
        await mkdir(join(root, "_prepared"));
        const features = [1, 2, 3, 4, 5, 6].map((n) => ({
            type: "Feature",
            properties: { titre: `Lieu ${n}` },
            geometry: { type: "Point", coordinates: [-2.3, 48.6] },
        }));
        const text = JSON.stringify({ type: "FeatureCollection", features });
        await writeFile(join(root, "_prepared", "lieux.geojson"), text);
        const layer = addLayerTool.input.parse({
            profile: "demo",
            layer: "lieux",
            label: "Lieux",
            licence: "ODbL-1.0",
            attribution: "x",
            source: { kind: "prepared", file: "lieux.geojson" },
        });
        expect(await addLayerTool.run(layer, contextOn(root))).toMatchObject({ ok: true });
    });
    afterEach(() => cleanup());

    const layer = (more: object = {}): object => ({
        layer: { profile: "demo", layer: "lieux", name: "titre", ...more },
    });

    it("reads its places five at a time, and says where to go on", async () => {
        const first = await run(services([]), layer(), root);
        expect(placesOf(first).map((p) => p["name"])).toEqual(
            [1, 2, 3, 4, 5].map((n) => `Lieu ${n}`)
        );
        expect(first).toMatchObject({ data: { nextFrom: 5 } });
        const last = await run(services([]), layer({ from: 5 }), root);
        expect(placesOf(last).map((p) => p["name"])).toEqual(["Lieu 6"]);
        expect(JSON.stringify(last)).not.toContain("nextFrom");
    });

    it("refuses what it cannot read places from", async () => {
        const codeOf = async (args: object): Promise<unknown> => {
            const out = await run(services([]), args, root);
            return out.ok ? "ok" : out.code;
        };
        expect(await codeOf(layer({ name: "nom" }))).toBe("unknown-field");
        expect(await codeOf(layer({ from: 9 }))).toBe("not-points");
        expect(await codeOf({ places: [PLACE], ...layer() })).toBe("places-or-layer");
        expect(await codeOf({})).toBe("places-or-layer");
    });

    it("refuses by its name a position that cannot be turned into a number", async () => {
        const unreadable = { toString: 1, valueOf: 1 };
        const lost = {
            type: "Feature",
            properties: { titre: "Nowhere" },
            geometry: { type: "Point", coordinates: [unreadable, 48.6, 12] },
        };
        const text = JSON.stringify({ type: "FeatureCollection", features: [lost] });
        const served = join(root, "demo", "layers", "lieux", "data", "lieux.geojson");
        await writeFile(served, text);
        expect(await run(services([]), layer(), root)).toMatchObject({ code: "not-points" });
    });

    it("🔴 names the layers of the profile when the one asked does not exist", async () => {
        // A model that did not write the map guesses: told « no GeoJSON », it gave up.
        expect(await run(services([]), layer({ layer: "phares" }), root)).toMatchObject({
            ok: false,
            code: "no-layer",
            details: { layers: ["lieux"] },
        });
    });
});
