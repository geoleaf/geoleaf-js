/**
 * A line in, a profile out — and, when there is none, the reason given and nothing sent.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { getPluginConfig } from "../config.js";
import type { Pixels } from "../dem-decode.js";
import { createTileReader } from "../dem-tiles.js";
import { checkDem } from "../elevation-sources.js";
import { computeProfile, type ElevationProfile } from "../line-profile.js";
import { buildPublicApi } from "../public-api.js";
import {
    flat,
    installPage,
    mapbox,
    removePage,
    stubFetch,
    terrarium,
    toPixels,
} from "./_helpers/tiles.js";

const LINE = [
    [6.887, 45.96],
    [6.892, 45.981],
];
const withZ = (...z: Array<number | undefined>): number[][] =>
    z.map((h, i) => [6.887 + i * 0.001, 45.96, ...(h === undefined ? [] : [h])]);
const dem = (host: string, extra: Record<string, unknown> = {}) => ({
    url: `https://${host}/{z}/{x}/{y}.png`,
    attribution: `© ${host}`,
    ...extra,
});

/** Computes with images that are what `pixels` says of the host asked. */
async function compute(line: unknown, pixels: (body: string) => Pixels = () => flat(500)) {
    const reader = createTileReader({
        readPixels: async (blob) => pixels(await blob.text()),
    });
    return computeProfile(line, undefined, reader);
}
const profileOf = async (...args: Parameters<typeof compute>): Promise<ElevationProfile> => {
    const outcome = await compute(...args);
    if (!outcome.ok) throw new Error(outcome.reason);
    return outcome.profile;
};
/** Each host answers its own name. */
const hosts = (): string[] => stubFetch((url) => new Response(new URL(url).host));
const hostsOf = (asked: string[]): string[] => [...new Set(asked.map((u) => new URL(u).host))];

beforeEach(() => void installPage());
afterEach(removePage);

describe("les altitudes de la ligne", () => {
    it("une ligne complète ne demande rien à personne, et ne crédite personne", async () => {
        const asked = hosts();
        const profile = await profileOf(withZ(1000, 1060, 1030));

        expect(asked).toEqual([]);
        expect(profile.credits).toEqual([]);
        expect(profile.ascent).toBeCloseTo(60, 0);
        expect(profile.descent).toBeCloseTo(30, 0);
        expect([profile.elevations[0], profile.elevations.at(-1)]).toEqual([1000, 1030]);
        expect(profile.minElevation).toBe(1000);
        expect(profile.walkingSeconds).toBeGreaterThan(0);
        for (const list of [profile.distances, profile.slopes, profile.slopeClasses]) {
            expect(list).toHaveLength(profile.positions.length);
        }
    });

    it("une ligne en partie couverte ne remplace que ce qui manque", async () => {
        installPage({ dem: dem("dem.test") });
        hosts();
        const profile = await profileOf(
            withZ(900, 900, undefined, undefined, undefined, undefined)
        );

        expect(profile.elevations[0]).toBe(900);
        expect(profile.elevations.at(-1)).toBe(500);
        expect(profile.credits).toEqual(["© dem.test"]);
    });

    it.each([
        ["un seul point", [[1, 1]]],
        [
            "deux fois le même",
            [
                [1, 1],
                [1, 1],
            ],
        ],
        ["une coordonnée absente", [[1, 1], [2]]],
        [
            "des morceaux",
            [
                [
                    [1, 1],
                    [2, 2],
                ],
            ],
        ],
        [
            "des mètres projetés",
            [
                [766900, 5776000],
                [767000, 5777000],
            ],
        ],
        ["rien", null],
    ])("%s : `not-a-line`, sans requête", async (_name, line) => {
        const asked = hosts();
        expect(await compute(line)).toEqual({ ok: false, reason: "not-a-line" });
        expect(asked).toEqual([]);
    });
});

describe("quelle source répond", () => {
    const terrain = { demUrl: "https://fond.test/{z}/{x}/{y}.png", demAttribution: "© Fond" };

    it("le MNT déclaré passe avant celui du fond", async () => {
        installPage({ dem: dem("dem.test") }, { terrain });
        const asked = hosts();
        expect((await profileOf(LINE)).credits).toEqual(["© dem.test"]);
        expect(hostsOf(asked)).toEqual(["dem.test"]);
    });

    it.each([
        ["relief", { terrain }],
        ["ombrage", { terrain: { enabled: false }, hillshade: terrain }],
    ])("sans MNT déclaré, celui du fond actif : %s", async (_name, basemap) => {
        installPage({}, basemap);
        const asked = hosts();
        expect((await profileOf(LINE)).credits).toEqual(["© Fond"]);
        expect(hostsOf(asked)).toEqual(["fond.test"]);
    });

    it("le zoom et l'encodage du fond sont les siens", async () => {
        const block = { ...terrain, demMaxZoom: 9, demEncoding: "mapbox" };
        installPage({ fallbackDem: false }, { terrain: block });
        const asked = hosts();
        const profile = await profileOf(LINE, () => toPixels(256, () => mapbox(640)));
        expect(profile.maxElevation).toBeCloseTo(640, 1);
        expect(asked.every((url) => url.startsWith("https://fond.test/9/"))).toBe(true);
    });

    it("un MNT de fond sans crédit est sauté, et c'est dit", async () => {
        const log = installPage({}, { terrain: { demUrl: terrain.demUrl } });
        const asked = hosts();
        expect((await profileOf(LINE)).credits).toEqual([expect.stringContaining("Mapterhorn")]);
        expect(hostsOf(asked)).toEqual(["tiles.mapterhorn.com"]);
        expect(log.warn).toHaveBeenCalledOnce();
    });

    it("le repli complète ce que la source ne couvre pas, et les deux sont crédités", async () => {
        installPage({ dem: dem("dem.test"), fallbackDem: dem("repli.test") });
        hosts();
        // The declared tiles only know the northern half of each tile.
        const half = toPixels(256, (i) => (i < 32768 ? terrarium(800) : [0, 0, 0]));
        const profile = await profileOf(LINE, (host) => (host === "dem.test" ? half : flat(500)));

        expect(profile.credits).toEqual(["© dem.test", "© repli.test"]);
        expect(new Set(profile.elevations.map(Math.round))).toEqual(new Set([800, 500]));
    });

    it("le repli coupé : `tile` quand la source ne couvre pas, `no-source` quand il n'y en a pas", async () => {
        stubFetch(() => new Response(null, { status: 404 }));
        installPage({ dem: dem("dem.test"), fallbackDem: false });
        expect(await compute(LINE)).toEqual({ ok: false, reason: "tile" });
        installPage({ fallbackDem: false });
        expect(await compute(LINE)).toEqual({ ok: false, reason: "no-source" });
    });

    it("un hôte en panne ne passe pas la main au repli", async () => {
        installPage({ dem: dem("dem.test"), fallbackDem: dem("repli.test") });
        const asked = stubFetch(() => new Response(null, { status: 503 }));
        expect(await compute(LINE)).toEqual({ ok: false, reason: "network" });
        expect(hostsOf(asked)).toEqual(["dem.test"]);
    });
});

describe("ce qui est refusé avant toute requête", () => {
    it.each([
        ["une adresse http", { url: "http://dem.test/{z}/{x}/{y}.png" }],
        ["des identifiants dans l'adresse", { url: "https://u:p@dem.test/{z}/{x}/{y}.png" }],
        ["une coordonnée oubliée", { url: "https://dem.test/{z}/{x}.png" }],
        ["un jeton que rien ne remplit", { url: "https://dem.test/{z}/{x}/{y}.png?k={key}" }],
        ["aucune adresse", { url: undefined }],
        ["un encodage inconnu", { encoding: "gsi" }],
        ["un zoom qui n'en est pas un", { maxZoom: 4.5 }],
        ["aucun crédit", { attribution: undefined }],
        ["un crédit vide", { attribution: "  " }],
    ])("%s", async (_name, bad) => {
        const log = installPage({ dem: dem("dem.test", bad) });
        const asked = hosts();
        expect(await compute(LINE)).toEqual({ ok: false, reason: "refused" });
        expect(asked).toEqual([]);
        expect(log.error).toHaveBeenCalledOnce();
    });

    it("l'adresse http d'un fond, et celle d'un repli", async () => {
        const asked = hosts();
        const http = "http://x.test/{z}/{x}/{y}.png";
        installPage({}, { terrain: { demUrl: http, demAttribution: "©" } });
        expect(await compute(LINE)).toEqual({ ok: false, reason: "refused" });
        installPage({ dem: dem("dem.test"), fallbackDem: dem("x.test", { url: http }) });
        expect(await compute(LINE)).toEqual({ ok: false, reason: "refused" });
        expect(asked).toEqual([]);
    });

    it("une adresse relative suit la page : admise en https, refusée en http", () => {
        const relative = dem("", { url: "./dem/{z}/{x}/{y}.png" });
        const base = document.createElement("base");
        document.head.append(base);
        base.href = "https://app.test/carte/";
        expect(checkDem(relative)?.url).toBe("./dem/{z}/{x}/{y}.png");
        base.href = "http://app.test/carte/";
        expect(checkDem(relative)).toBeNull();
        base.remove();
    });
});

describe("trous", () => {
    /** Tiles with an empty band, so many pixels high, across the middle of the line. */
    const band = (rows: number): Pixels =>
        toPixels(256, (i) => {
            const y = Math.floor(i / 256);
            return y >= 120 && y < 120 + rows ? [0, 0, 0] : terrarium(500 + y);
        });

    it("un trou court est enjambé, un long est refusé, jamais de NaN", async () => {
        installPage({ dem: dem("dem.test"), fallbackDem: false });
        hosts();
        const profile = await profileOf(LINE, () => band(4));
        expect(profile.elevations.every(Number.isFinite)).toBe(true);
        expect(await compute(LINE, () => band(60))).toEqual({ ok: false, reason: "tile" });
    });
});

describe("réglages et façade", () => {
    it("coupé, il répond `disabled`", async () => {
        installPage({ enabled: false });
        expect(await buildPublicApi().compute(withZ(1, 2))).toEqual({
            ok: false,
            reason: "disabled",
        });
    });

    it("la façade passe la ligne et le signal", async () => {
        const api = buildPublicApi();
        expect((await api.compute(withZ(10, 30))).ok).toBe(true);
        expect(await api.compute(withZ(10, 30), { signal: AbortSignal.abort() })).toEqual({
            ok: false,
            reason: "aborted",
        });
    });

    it("🛑 `reverse` lit la ligne depuis sa fin : ce qui descendait monte", async () => {
        const api = buildPublicApi();
        const line = withZ(3000, 2900, 2950, 1400);
        const [down, up] = await Promise.all([
            api.compute(line),
            api.compute(line, { reverse: true }),
        ]);
        if (!down.ok || !up.ok) throw new Error("no profile");
        expect(up.profile.ascent).toBeCloseTo(down.profile.descent, 6);
        expect(up.profile.descent).toBeCloseTo(down.profile.ascent, 6);
        expect(up.profile.elevations[0]).toBe(1400);
        expect(up.profile.positions[0]).toEqual(down.profile.positions.at(-1));
        expect(up.profile.distances[0]).toBe(0);
        expect(up.profile.distances.at(-1)).toBeCloseTo(down.profile.length, 6);
        expect(up.profile.climbed.at(-1)).toBeCloseTo(up.profile.ascent, 6);
        expect(up.profile.climbs[0]?.from).toBe(0);
        expect(up.profile.walkingSeconds).toBeGreaterThan(down.profile.walkingSeconds);
    });

    it("une borne ou un pas inutilisable rend son défaut, un excès est ramené au plafond", () => {
        installPage({ slopeClasses: [5, 4, 3, 2], sampling: { stepMetres: "x", maxPoints: 1e9 } });
        const config = getPluginConfig();
        expect(config.slopeClasses).toEqual([5, 10, 15, 20]);
        expect(config.sampling).toEqual({ stepMetres: 10, maxPoints: 10000 });
        installPage({ slopeClasses: [3, 6, 9, 12] });
        expect(getPluginConfig().slopeClasses).toEqual([3, 6, 9, 12]);
    });
});
