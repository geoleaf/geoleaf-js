/**
 * What the chart is drawn from: the altitudes it spans, its graduations, the stretches of one
 * colour, the line at a distance — and the figures in words.
 */
import { afterEach, describe, expect, it } from "vitest";

import { elevationDomain, pointAt, roundTicks, slopeRuns } from "../chart-scale.js";
import { distanceText, durationText, metresText, phrase, slopeText } from "../figure-text.js";
import type { ElevationProfile } from "../line-profile.js";

/** Intl writes narrow and non-breaking spaces; what matters here is the figure. */
const plain = (text: string): string => text.replace(/[\u00a0\u202f]/g, " ");

describe("elevationDomain", () => {
    it("never spans less than 60 m: a towpath is not a mountain", () => {
        const [low, high] = elevationDomain(100, 104);
        expect(high - low).toBeGreaterThanOrEqual(60);
        expect((high + low) / 2).toBeCloseTo(102);
    });

    it("leaves a little air around a real climb", () => {
        const [low, high] = elevationDomain(1000, 2000);
        expect([low, high]).toEqual([920, 2080]);
    });
});

describe("roundTicks", () => {
    it("gives round values inside the range, no more than asked", () => {
        expect(roundTicks(1873, 2352, 4)).toEqual([2000, 2200]);
        expect(roundTicks(0, 7300, 8)).toEqual([0, 1000, 2000, 3000, 4000, 5000, 6000, 7000]);
        expect(roundTicks(-35, 35, 3)).toEqual([0]);
    });

    it("gives none for an empty range", () => {
        expect(roundTicks(5, 5, 4)).toEqual([]);
    });
});

describe("slopeRuns", () => {
    it("joins end to end, each stretch starting on the last point of the one before", () => {
        expect(slopeRuns(Uint8Array.from([0, 0, 2, 2, 1]))).toEqual([
            { slopeClass: 0, from: 0, to: 2 },
            { slopeClass: 2, from: 2, to: 4 },
        ]);
        expect(slopeRuns(Uint8Array.from([3, 3]))).toEqual([{ slopeClass: 3, from: 0, to: 1 }]);
    });
});

describe("pointAt", () => {
    const profile = {
        positions: [
            [6, 45],
            [6.1, 45],
            [6.1, 45.1],
        ],
        elevations: Float64Array.from([100, 200, 100]),
        slopes: Float64Array.from([10, 10, -10]),
        length: 2000,
    } as unknown as ElevationProfile;

    it("reads between two points", () => {
        const at = pointAt(profile, 500);
        expect(at.position[0]).toBeCloseTo(6.05);
        expect(at.elevation).toBe(150);
        expect(at.slope).toBe(10);
    });

    it("stays on the line, both ends included", () => {
        expect(pointAt(profile, -5).position).toEqual([6, 45]);
        expect(pointAt(profile, 9999).position).toEqual([6.1, 45.1]);
        expect(pointAt(profile, 9999).distance).toBe(2000);
    });
});

describe("figures in words", () => {
    afterEach(() => void Reflect.deleteProperty(globalThis, "GeoLeaf"));

    it("writes them in French when no language is known", () => {
        expect(plain(distanceText(849.6))).toBe("850 m");
        expect(plain(distanceText(999.7))).toBe("1 km");
        expect(plain(distanceText(12_431))).toBe("12,4 km");
        expect(plain(metresText(2352.4))).toBe("2 352 m");
        expect(plain(slopeText(12.4))).toBe("+12 %");
        expect(plain(slopeText(-8))).toBe("-8 %");
        expect(plain(slopeText(-0.2))).toBe("0 %");
    });

    it("rounds a walking time to five minutes, to the minute when short", () => {
        expect(plain(durationText(9300))).toBe("2 h 35 min");
        expect(plain(durationText(7180))).toBe("2 h");
        expect(plain(durationText(200))).toBe("3 min");
        expect(plain(durationText(5))).toBe("1 min");
    });

    it("follows the active language", () => {
        Reflect.set(globalThis, "GeoLeaf", { I18n: { getActiveLang: () => "en" } });
        expect(plain(distanceText(12_431))).toBe("12.4 km");
    });

    it("puts a value in its place as it is, whatever it holds", () => {
        Reflect.set(globalThis, "GeoLeaf", { I18n: { getLabel: () => "Profil — {0}" } });
        expect(phrase("k", "Tour $& {1}")).toBe("Profil — Tour $& {1}");
    });
});
