/** The drop touches what it shows, and the bubble never covers it. */
import { describe, expect, it } from "vitest";
import { DROP, place, type Box, type Room } from "../tour/placement.js";

const VIEW = { x: 0, y: 0, width: 1400, height: 900 };
const BUBBLE = { width: 340, height: 160 };
const room = (target: Box, more: Partial<Room> = {}): Room => ({
    target,
    bubble: BUBBLE,
    view: VIEW,
    avoid: [],
    ...more,
});
const box = (x: number, y: number, width = 80, height = 30): Box => ({ x, y, width, height });
const overlaps = (a: Box, b: Box): boolean =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("place", () => {
    it.each([
        ["in the banner", box(700, 10), "below"],
        ["at the foot", box(700, 860), "above"],
        ["against the left edge, no room below or above", box(0, 20, 60, 860), "right"],
        ["against the right edge", box(1340, 20, 60, 860), "left"],
    ])("a target %s", (_where, target, side) => {
        const { bubble, drop } = place(room(target));
        expect(drop?.side).toBe(side);
        const placed = { ...bubble, ...BUBBLE };
        const dropBox = { x: drop?.x ?? 0, y: drop?.y ?? 0, width: DROP, height: DROP };
        expect(overlaps(placed, target)).toBe(false);
        expect(overlaps(placed, dropBox)).toBe(false);
        expect(placed.x).toBeGreaterThanOrEqual(0);
        expect(placed.x + placed.width).toBeLessThanOrEqual(VIEW.width);
        expect(placed.y).toBeGreaterThanOrEqual(0);
        expect(placed.y + placed.height).toBeLessThanOrEqual(VIEW.height);
    });

    it("leaves an open panel uncovered when another side is free", () => {
        const pane = { x: 0, y: 100, width: 330, height: 800 };
        const { bubble } = place(room(box(260, 300, 30, 20), { avoid: [pane] }));
        expect(overlaps({ ...bubble, ...BUBBLE }, pane)).toBe(false);
    });

    it("points at the middle of a region", () => {
        const { drop } = place(room({ x: 0, y: 100, width: 1400, height: 800 }));
        expect((drop?.x ?? 0) + DROP / 2).toBe(700);
        expect(drop?.y).toBeCloseTo(500, -1);
    });

    it("stands alone in the middle without a target", () => {
        const { bubble, drop } = place({ bubble: BUBBLE, view: VIEW, avoid: [] });
        expect(drop).toBeUndefined();
        expect(bubble.x + BUBBLE.width / 2).toBe(700);
    });

    describe("on a phone", () => {
        const phone = { view: { x: 0, y: 0, width: 400, height: 800 }, foot: 660 };

        it("stands on the bars at the foot of the screen", () => {
            const { bubble, drop } = place(room(box(100, 20), phone));
            expect(drop?.side).toBe("below");
            expect(bubble.y + BUBBLE.height).toBeLessThanOrEqual(660);
            expect(bubble.y).toBeGreaterThan(450);
        });

        it("stays over a target of the bars", () => {
            const target = box(10, 680);
            const { bubble, drop } = place(room(target, phone));
            expect(drop?.side).toBe("above");
            expect(overlaps({ ...bubble, ...BUBBLE }, target)).toBe(false);
        });

        it("leaves the panel it explains uncovered", () => {
            const pane = { x: 0, y: 330, width: 400, height: 330 };
            const { bubble } = place(room(box(300, 480), { ...phone, avoid: [pane] }));
            expect(bubble.y + BUBBLE.height).toBeLessThan(480 - DROP);
        });
    });
});
