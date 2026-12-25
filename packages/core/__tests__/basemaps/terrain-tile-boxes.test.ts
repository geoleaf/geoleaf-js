/**
 * The box a tile is judged in view with holds the ground its terrain tile DRAWS, not only what a
 * finer elevation tile says. What the hole looks like is judged in a browser; this holds the rule.
 */
import { describe, expect, it, vi } from "vitest";
import { restoreTileBoxes, widenTileBoxes } from "../../src/kernel/basemaps/terrain-tile-boxes.js";

interface Id {
    wrap: number;
    canonical: { z: number; x: number; y: number };
    scaledTo(z: number): Id;
}
const id = (z: number, x: number, y: number, wrap = 0): Id => ({
    wrap,
    canonical: { z, x, y },
    scaledTo: (to) => id(to, x >> (z - to), y >> (z - to), wrap),
});
type Range = { minElevation: number | null; maxElevation: number | null };

/** An engine terrain: ranges by tile, and the terrain tiles drawn. */
class Terrain {
    ranges: Record<string, Range> = {
        "12/2683/2292": { minElevation: -222, maxElevation: 658 },
        "11/1341/1146": { minElevation: -4269, maxElevation: 4873 },
    };
    drawn = ["0/14/9/9", "0/11/1341/1146"];
    getCoverageIndex = vi.fn(() => ({ zooms: [14, 11], samplerPerTile: new Set(this.drawn) }));
    getMinMaxElevation({ canonical: { z, x, y } }: Id): Range {
        return this.ranges[`${z}/${x}/${y}`] ?? { minElevation: null, maxElevation: null };
    }
}

describe("terrain tile boxes", () => {
    it("a finer tile's box holds what its terrain tile draws", () => {
        const terrain = new Terrain();
        widenTileBoxes(terrain);
        expect(terrain.getMinMaxElevation(id(12, 2683, 2292))).toEqual({
            minElevation: -4269,
            maxElevation: 4873,
        });
    });

    it("is left as read when no drawn tile holds it, in this copy of the world", () => {
        const terrain = new Terrain();
        const own = terrain.ranges["12/2683/2292"];
        widenTileBoxes(terrain);
        expect(terrain.getMinMaxElevation(id(12, 2683, 2292, 1))).toEqual(own);
        terrain.drawn = [];
        expect(terrain.getMinMaxElevation(id(12, 2683, 2292))).toEqual(own);
    });

    it("stays unknown when the engine does not know it, and when the drawn ground is not known", () => {
        const terrain = new Terrain();
        widenTileBoxes(terrain);
        expect(terrain.getMinMaxElevation(id(13, 5367, 4585)).minElevation).toBeNull();
        delete terrain.ranges["11/1341/1146"];
        expect(terrain.getMinMaxElevation(id(12, 2683, 2292)).minElevation).toBe(-222);
    });

    it("a coverage that fails leaves the engine's own reading", () => {
        const terrain = new Terrain();
        widenTileBoxes(terrain);
        terrain.getCoverageIndex.mockImplementation(() => {
            throw new Error("torn down");
        });
        expect(terrain.getMinMaxElevation(id(12, 2683, 2292)).minElevation).toBe(-222);
    });

    it("writes on the instance alone, and gives it back", () => {
        const terrain = new Terrain();
        widenTileBoxes(terrain);
        expect(Object.hasOwn(terrain, "getMinMaxElevation")).toBe(true);
        expect(new Terrain().getMinMaxElevation(id(12, 2683, 2292)).minElevation).toBe(-222);
        restoreTileBoxes(terrain);
        expect(Object.hasOwn(terrain, "getMinMaxElevation")).toBe(false);
        widenTileBoxes({});
        restoreTileBoxes({});
    });
});
