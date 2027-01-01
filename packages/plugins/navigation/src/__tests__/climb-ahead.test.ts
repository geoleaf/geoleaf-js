/**
 * Unit tests — what an elevation profile says at a place of the circuit.
 */
import { describe, expect, it } from "vitest";
import { createClimbReader, isReadable, type ElevationReading } from "../engine/climb-ahead.js";

const STEP = 10;

/** A path of 3 km: flat, a climb of 100 m from 500 to 1 500 m, flat, one of 10 m, one of 30 m. */
const LEGS: readonly (readonly [number, number, number])[] = [
    [500, 1500, 100],
    [1800, 1900, 10],
    [2400, 2700, 30],
];

function profileOf(length = 3000): ElevationReading {
    const distances = Float64Array.from({ length: length / STEP + 1 }, (_, i) => i * STEP);
    const climbed = distances.map((d) =>
        LEGS.reduce(
            (sum, [from, to, up]) => sum + up * Math.min(1, Math.max(0, (d - from) / (to - from))),
            0
        )
    );
    return {
        distances,
        climbed,
        elevations: climbed.map((c) => 1000 + c),
        climbs: LEGS.map(([from, to, ascent]) => ({ from, to, ascent })),
    };
}

/** Reads a place of a circuit `length` metres long. */
const along = (length = 3000) => {
    const read = createClimbReader(profileOf());
    return (travelled: number) => read(travelled, length - travelled);
};

describe("createClimbReader", () => {
    it("au départ, tout le dénivelé reste ; à l'arrivée, plus rien", () => {
        const at = along();
        expect(at(0).left).toBe(140);
        expect(at(3000).left).toBe(0);
    });

    it("lit l'altitude entre deux points du profil", () => {
        expect(along()(1005).altitude).toBeCloseTo(1050.5, 6);
    });

    it("annonce une montée à 200 m de son pied, pas avant", () => {
        const at = along();
        expect(at(290).next).toBeNull();
        expect(at(310).next).toEqual({ id: 0, distance: 190, ascent: 100, length: 1000 });
    });

    it("dans la montée, dit ce qui en reste", () => {
        const next = along()(1100).next;
        expect(next).toMatchObject({ id: 0, distance: 0, length: 400 });
        expect(next?.ascent).toBeCloseTo(40, 6);
    });

    it("une petite montée compte dans le total et ne s'annonce pas", () => {
        const at = along();
        expect(at(1700).next).toBeNull();
        expect(at(1700).left).toBeCloseTo(40, 6);
        expect(at(1900).left).toBeCloseTo(30, 6);
    });

    it("🛑 un recul du capteur ne fait pas remonter ce qui reste", () => {
        const at = along();
        const { left } = at(1000);
        expect(at(950).left).toBe(left);
        // The altitude is the place's own: it follows the walker.
        expect(at(950).altitude).toBeCloseTo(1045, 6);
    });

    it("🛑 une position fausse, loin devant, ne cache pas la montée qui reste", () => {
        const at = along();
        const { left } = at(600);
        at(2900);
        expect(at(610).left).toBeCloseTo(left - 1, 6);
        expect(at(610).next).toMatchObject({ id: 0 });
    });

    it("ramène la distance du circuit à l'échelle du profil", () => {
        // The same place, measured 1 % longer.
        expect(along(3030)(1010).altitude).toBeCloseTo(1050, 6);
    });
});

describe("isReadable", () => {
    it("refuse un profil sans montées, celui d'une version plus ancienne", () => {
        const { climbs: _, ...older } = profileOf();
        expect(isReadable(older)).toBe(false);
        expect(isReadable(profileOf())).toBe(true);
    });
});
