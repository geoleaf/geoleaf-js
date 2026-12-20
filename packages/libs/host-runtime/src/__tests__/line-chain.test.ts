/**
 * @geoleaf/host-runtime — the parts of a line, put end to end
 */
import { describe, expect, it } from "vitest";
import { metresBetween, sewLine } from "../line-chain.js";

type Pos = [number, number];
const SOUTH: Pos[] = [
    [6, 45],
    [6.02, 45],
];

describe("sewLine", () => {
    it("writes a shared vertex once, and keeps the altitudes", () => {
        const parts: [number, number, number][][] = [
            [
                [6, 45, 10],
                [6.01, 45, 20],
            ],
            [
                [6.01, 45, 20],
                [6.02, 45, 30],
            ],
        ];
        expect(sewLine(parts)).toEqual([
            [6, 45, 10],
            [6.01, 45, 20],
            [6.02, 45, 30],
        ]);
    });

    it("sews a seam of about 40 m, and refuses one of about 80 m", () => {
        const after = (gap: number): Pos[] => [
            [6.02 + gap, 45],
            [6.03, 45],
        ];
        expect(sewLine([SOUTH, after(0.0005)])).toHaveLength(4);
        expect(sewLine([SOUTH, after(0.001)])).toBeNull();
    });
});

describe("metresBetween", () => {
    it("measures a degree of latitude", () => {
        expect(metresBetween([6, 45], [6, 46])).toBeCloseTo(111_195, 0);
    });
});

describe("sewLine — parts the data writes in no useful order", () => {
    // Four corners of a block, about 800 m by 1100 m.
    const A: Pos = [6, 45];
    const B: Pos = [6.01, 45];
    const C: Pos = [6.01, 45.01];
    const D: Pos = [6, 45.01];
    const FAR: Pos = [6.05, 45.05];

    it("puts them in order and turns round the ones written backwards", () => {
        expect(
            sewLine([
                [A, B],
                [C, D],
                [C, B],
            ])
        ).toEqual([A, B, C, D]);
    });

    it("gives an open line the direction of the first part of the data", () => {
        expect(
            sewLine([
                [B, C],
                [A, B],
                [D, C],
            ])
        ).toEqual([A, B, C, D]);
        expect(
            sewLine([
                [C, B],
                [A, B],
                [D, C],
            ])
        ).toEqual([D, C, B, A]);
    });

    it("starts a loop where the first part of the data does, and closes it", () => {
        expect(
            sewLine([
                [C, D],
                [B, C],
                [A, D],
                [A, B],
            ])
        ).toEqual([C, D, A, B, C]);
    });

    it("walks each part once on a line that crosses itself", () => {
        // Two loops sharing A: B and C on one side, E and F on the other.
        const E: Pos = [5.99, 45];
        const F: Pos = [5.99, 44.99];
        const sewn = sewLine([
            [A, B],
            [A, E],
            [C, A],
            [F, A],
            [B, C],
            [F, E],
        ]);
        expect(sewn).toHaveLength(7);
        expect(sewn?.[0]).toEqual(A);
        expect(sewn?.[6]).toEqual(A);
        expect(sewn?.filter((p) => p[0] === A[0] && p[1] === A[1])).toHaveLength(3);
    });

    it("keeps the altitudes with their positions on a part turned round", () => {
        const high = (p: Pos, z: number): [number, number, number] => [...p, z];
        expect(
            sewLine([
                [high(A, 1), high(B, 2)],
                [high(D, 4), high(C, 3)],
                [high(B, 2), high(C, 3)],
            ])
        ).toEqual([high(A, 1), high(B, 2), high(C, 3), high(D, 4)]);
    });

    it("🛑 refuses a gap and a branch: no stretch is invented, none is walked twice", () => {
        expect(
            sewLine([
                [A, B],
                [FAR, [6.06, 45.05]],
            ])
        ).toBeNull();
        expect(
            sewLine([
                [A, B],
                [C, B],
                [B, [6.02, 45]],
            ])
        ).toBeNull();
    });

    it("🛑 refuses a loop standing apart from the line, instead of leaving it out", () => {
        const apart: Pos[] = [FAR, [6.06, 45.05], [6.06, 45.06], FAR];
        expect(sewLine([[A, B], apart, [B, C]])).toBeNull();
    });

    describe("ends that meet at one junction without all being near each other", () => {
        // B, then about 40 m and 80 m east of it: the outer two are further apart than a seam.
        const near: Pos = [6.0105, 45];
        const beyond: Pos = [6.011, 45];
        const onwards: Pos[] = [near, FAR];

        it("enters a loop by the end nearest to where the line stands", () => {
            const loop: Pos[] = [beyond, C, near];
            expect(sewLine([onwards, [A, B], loop])).toEqual([A, B, near, C, beyond, near, FAR]);
        });

        it("🛑 refuses when the only way through leaps over more than a seam", () => {
            expect(sewLine([onwards, [A, B], [beyond, C, beyond]])).toBeNull();
        });
    });
});
