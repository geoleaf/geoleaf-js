/**
 * The pure half: points along a line, altitudes of its vertices, climb, slopes, walking time.
 */
import { describe, expect, it } from "vitest";

import { climbsOf, slopeClassesOf, slopesOf } from "../climb-stats.js";
import { vertexElevations } from "../geometry-elevation.js";
import { resampleLine } from "../resample-line.js";
import { walkingSeconds } from "../walking-time.js";

const SAMPLING = { stepMetres: 10, maxPoints: 2000 };
const bare = (n: number): Float64Array => new Float64Array(n).fill(NaN);

describe("vertexElevations", () => {
    it("lit des altitudes complètes, et laisse NaN où il n'y en a pas", () => {
        expect([
            ...vertexElevations([
                [0, 0, 12],
                [0, 1],
                [0, 2, 0],
            ]),
        ]).toEqual([12, NaN, 0]);
    });

    it("tient des altitudes toutes à zéro pour absentes", () => {
        expect([
            ...vertexElevations([
                [0, 0, 0],
                [0, 1, 0],
            ]),
        ]).toEqual([NaN, NaN]);
    });

    it("écarte une altitude impossible", () => {
        const line = [
            [0, 0, 30000],
            [0, 1, -9999],
            [0, 2, Infinity],
            [0, 3, 100],
        ];
        expect([...vertexElevations(line)]).toEqual([NaN, NaN, NaN, 100]);
    });
});

describe("resampleLine", () => {
    it("coupe en pas égaux et garde exactement les deux bouts", () => {
        const line = [
            [6, 45],
            [6.001, 45.0007],
            [6.0013, 45.004],
        ];
        const sampled = resampleLine(line, bare(3), SAMPLING)!;

        expect(sampled.positions[0]).toEqual([6, 45]);
        expect(sampled.positions.at(-1)).toEqual([6.0013, 45.004]);
        expect(sampled.distances.at(-1)).toBe(sampled.length);
        const steps = [...sampled.distances].slice(1).map((d, i) => d - sampled.distances[i]!);
        expect(Math.max(...steps)).toBeLessThanOrEqual(10);
        expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(1e-9);
    });

    it("mesure un degré de méridien à 111,2 km, et allonge le pas au plafond de points", () => {
        const sampled = resampleLine(
            [
                [0, 0],
                [0, 1],
            ],
            bare(2),
            SAMPLING
        )!;

        expect(sampled.length).toBeCloseTo(111195, 0);
        expect(sampled.positions).toHaveLength(2000);
    });

    it("interpole l'altitude, et un sommet sans altitude n'efface pas celle de son voisin", () => {
        const line = [
            [0, 0],
            [0, 0.0009],
            [0, 0.0018],
        ];
        const all = resampleLine(line, Float64Array.of(100, 200, 100), SAMPLING)!;
        // The summit falls between two points: at most half a step is lost.
        expect(Math.max(...all.elevations)).toBeGreaterThan(195);
        const half = resampleLine(line, Float64Array.of(100, 200, NaN), SAMPLING)!;
        expect(half.elevations[0]).toBe(100);
        expect(half.elevations.at(-1)).toBeNaN();
    });

    it("traverse l'antiméridien sans faire le tour du monde", () => {
        const sampled = resampleLine(
            [
                [179.999, 0],
                [-179.999, 0],
            ],
            bare(2),
            SAMPLING
        )!;

        expect(sampled.length).toBeLessThan(230);
        expect(sampled.positions.every(([lon]) => Math.abs(lon) > 179.9)).toBe(true);
    });

    it("passe les sommets doublés, et refuse une ligne sans longueur", () => {
        const twice = resampleLine(
            [
                [0, 0],
                [0, 0],
                [0, 0.001],
            ],
            bare(3),
            SAMPLING
        )!;
        expect(twice.positions.flat().every(Number.isFinite)).toBe(true);
        expect(
            resampleLine(
                [
                    [1, 1],
                    [1, 1],
                ],
                bare(2),
                SAMPLING
            )
        ).toBeNull();
    });
});

/** The climbs of altitudes read every ten metres. */
const climbsEvery10 = (elevations: readonly number[], reversal?: number) =>
    climbsOf(
        Float64Array.from(elevations, (_, i) => i * 10),
        Float64Array.from(elevations),
        reversal
    );

/** Its two sums. */
const climbOf = (elevations: readonly number[], reversal?: number) => {
    const { ascent, descent } = climbsEvery10(elevations, reversal);
    return { ascent, descent };
};

describe("climbsOf", () => {
    it("rend chaque montée du pied au sommet, et leur somme est le total", () => {
        const { ascent, climbs } = climbsEvery10([100, 104, 101, 180, 176, 190, 120, 124, 160]);
        expect(climbs).toEqual([
            { from: 0, to: 50, ascent: 90 },
            { from: 60, to: 80, ascent: 40 },
        ]);
        expect(climbs.reduce((sum, c) => sum + c.ascent, 0)).toBe(ascent);
    });

    it("le cumul ne redescend jamais, et finit au total", () => {
        const { ascent, climbed } = climbsEvery10([100, 104, 101, 180, 176, 190, 120, 124, 160]);
        expect([...climbed]).toEqual([0, 4, 4, 80, 80, 90, 90, 94, 130]);
        expect(climbed.at(-1)).toBe(ascent);
    });

    it("compte une rampe entière, dans les deux sens", () => {
        const up = Array.from({ length: 101 }, (_, i) => i * 3);
        expect(climbOf(up)).toEqual({ ascent: 300, descent: 0 });
        expect(climbOf(up.reverse())).toEqual({ ascent: 0, descent: 300 });
    });

    it("ignore une dent de scie sous le seuil, sans raboter les vraies montées", () => {
        const teeth = Array.from({ length: 1000 }, (_, i) => (i % 2 ? 4 : 0));
        expect(climbOf(teeth)).toEqual({ ascent: 0, descent: 0 });
        expect(climbOf([100, 104, 101, 180, 176, 190, 120, 124])).toEqual({
            ascent: 90,
            descent: 70,
        });
    });

    it("un plat bruité ne monte pas", () => {
        let seed = 7;
        const noise = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 8 - 4;
        const path = Array.from({ length: 2000 }, () => 500 + noise());
        expect(climbOf(path)).toEqual({ ascent: 0, descent: 0 });
        expect(climbOf(path, 0.1).ascent).toBeGreaterThan(1000);
    });
});

describe("slopes", () => {
    it("mesure une pente constante, signée", () => {
        const distances = Float64Array.from({ length: 50 }, (_, i) => i * 10);
        const slopes = slopesOf(
            distances,
            distances.map((d) => 1000 - d * 0.12)
        );
        expect(Math.min(...slopes)).toBeCloseTo(-12, 6);
        expect(Math.max(...slopes)).toBeCloseTo(-12, 6);
    });

    it("range par raideur, montée ou descente, la borne dans la classe du dessus", () => {
        const bounds = [5, 10, 15, 20];
        expect([...slopeClassesOf([0, 4.9, 5, -12, 15, -20, 80], bounds)]).toEqual([
            0, 0, 1, 2, 3, 4, 4,
        ]);
    });
});

describe("walkingSeconds — DIN 33466", () => {
    it.each([
        ["à plat, 4 km/h", 8000, 0, 0, 2],
        ["8 km et 600 m de montée : 2 h + la moitié de 2 h", 8000, 600, 0, 3],
        ["la montée domine : 3 h + la moitié de 1 h", 4000, 900, 0, 3.5],
        ["la descente compte à 500 m/h", 4000, 300, 500, 2.5],
    ])("%s", (_name, length, up, down, hours) => {
        expect(walkingSeconds(length, up, down)).toBeCloseTo(hours * 3600, 6);
    });
});
