/**
 * The corpus: one mountain path seen by three elevation models that owe each other nothing.
 *
 * The bounds come from a measure, with room. At the capture, the three models are 3 to 7 metres
 * apart at the median point, 21 at the worst — that is the models' own disagreement, on a path cut
 * into a slope — and 2 % apart on the climb. A pixel grid read one row off already breaks them.
 */
import { afterEach, beforeEach, expect, it } from "vitest";

import { createTileReader } from "../dem-tiles.js";
import { computeProfile, type ElevationProfile } from "../line-profile.js";
import {
    corpus,
    decodePng,
    installPage,
    mapbox,
    removePage,
    stubFetch,
    toPixels,
} from "./_helpers/tiles.js";

const MEDIAN_M = 10;
const WORST_M = 25;
const CLIMB_SHARE = 0.05;

const PATH = JSON.parse(corpus("flegere-lac-blanc.json").toString("utf8")) as number[][];
const BARE = PATH.map(([lon, lat]) => [lon!, lat!]);

/** The profile read in one tile of the corpus. */
async function fromTile(name: string, encoding = "terrarium"): Promise<ElevationProfile> {
    installPage({
        fallbackDem: false,
        dem: {
            url: "https://dem.test/{z}/{x}/{y}.png",
            attribution: "© test",
            maxZoom: 12,
            encoding,
        },
    });
    const asked = stubFetch(() => new Response("x"));
    const tile = decodePng(corpus(name));
    const pixels =
        encoding === "terrarium"
            ? tile
            : toPixels(tile.width, (i) => {
                  const [r, g, b] = tile.data.subarray(i * 4, i * 4 + 3);
                  return mapbox(r! * 256 + g! + b! / 256 - 32768);
              });
    const reader = createTileReader({ readPixels: () => Promise.resolve(pixels) });
    const outcome = await computeProfile(BARE, undefined, reader);
    expect(asked).toEqual(["https://dem.test/12/2126/1457.png"]);
    if (!outcome.ok) throw new Error(outcome.reason);
    return outcome.profile;
}

async function fromVertices(): Promise<ElevationProfile> {
    const outcome = await computeProfile(PATH);
    if (!outcome.ok) throw new Error(outcome.reason);
    return outcome.profile;
}

function expectSame(a: ElevationProfile, b: ElevationProfile): void {
    const gaps = [...a.elevations].map((h, i) => Math.abs(h - b.elevations[i]!));
    gaps.sort((x, y) => x - y);
    expect(gaps[gaps.length >> 1]).toBeLessThan(MEDIAN_M);
    expect(gaps.at(-1)).toBeLessThan(WORST_M);
    expect(Math.abs(a.ascent - b.ascent) / b.ascent).toBeLessThan(CLIMB_SHARE);
}

beforeEach(() => void installPage());
afterEach(removePage);

it("tuiles de 256 px et altitudes du moteur concordent", async () => {
    expectSame(await fromTile("terrarium-256.png"), await fromVertices());
});

it("tuiles de 512 px et altitudes du moteur concordent", async () => {
    expectSame(await fromTile("terrarium-512.png"), await fromVertices());
});

it("les deux jeux de tuiles concordent", async () => {
    expectSame(await fromTile("terrarium-256.png"), await fromTile("terrarium-512.png"));
});

it("la même tuile en encodage mapbox rend le même profil, au décimètre", async () => {
    const a = await fromTile("terrarium-512.png");
    const b = await fromTile("terrarium-512.png", "mapbox");
    expect(Math.max(...a.elevations.map((h, i) => Math.abs(h - b.elevations[i]!)))).toBeLessThan(
        0.1
    );
});

it("3,1 km, un peu plus de 500 m de montée, deux à trois heures de marche", async () => {
    const profile = await fromTile("terrarium-512.png");
    expect(profile.length).toBeCloseTo(3131, -1);
    expect(profile.ascent).toBeGreaterThan(490);
    expect(profile.ascent).toBeLessThan(520);
    expect(profile.walkingSeconds / 3600).toBeGreaterThan(2);
    expect(profile.walkingSeconds / 3600).toBeLessThan(2.5);
});
