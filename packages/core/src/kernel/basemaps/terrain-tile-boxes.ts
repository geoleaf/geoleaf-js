/*!
 * GeoLeaf Core – Basemaps / Terrain tile boxes
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 *
 * Works around a second defect of MapLibre GL JS over a terrain, beside the one of
 * `terrain-clip-floor.ts`: a piece of far ground drawn without its image.
 *
 * The engine keeps the tiles of a source whose BOX is in view, and the height of a box comes from
 * the finest elevation tile loaded for it (`terrain.getMinMaxElevation`). The ground itself is
 * drawn from the elevation tile of the TERRAIN tile, which is coarser far away. A public elevation
 * source does not say the same thing at every level: around an island its fine tiles hold the sea
 * at 0 m where the coarser ones hold its floor at −4 000 m. The image tile is then judged at sea
 * level, above the screen, and left out; the sea floor is drawn, on screen, with nothing on it.
 *
 * A box is widened here to hold also what its terrain tile draws. Where the levels agree, nothing
 * changes: the fine tile lies within the coarse one's range, give or take the same ground.
 *
 * Written on the INSTANCE of the terrain, by `terrain-clip-floor.ts`, which follows it. The methods
 * are internal to the engine: when one is missing nothing is written. The module goes away once
 * the engine judges a tile on the ground it draws.
 * https://geoleaf.dev
 */

/** The engine's internal answer: `null` when no elevation tile is loaded. */
interface ElevationRange {
    minElevation: number | null;
    maxElevation: number | null;
}

/** What this module reads of the engine's `OverscaledTileID`. */
interface EngineTileId {
    wrap: number;
    canonical: { z: number; x: number; y: number };
    scaledTo(z: number): EngineTileId;
}

/** What this module reads of the engine's coverage: the levels drawn, finest first, and its tiles. */
interface DrawnTiles {
    zooms: readonly number[];
    samplerPerTile: { has(key: string): boolean };
}

type ReadRange = (tileId: EngineTileId) => ElevationRange;

interface BoxedTerrain {
    getMinMaxElevation?: ReadRange;
    getCoverageIndex(): DrawnTiles | null | undefined;
}

function _isBoxedTerrain(terrain: object): terrain is BoxedTerrain {
    return (
        "getMinMaxElevation" in terrain &&
        typeof terrain.getMinMaxElevation === "function" &&
        "getCoverageIndex" in terrain &&
        typeof terrain.getCoverageIndex === "function"
    );
}

/** The terrain tile that draws the ground of a finer tile, or `null` when there is none. */
function _drawnParent(terrain: BoxedTerrain, tileId: EngineTileId): EngineTileId | null {
    const drawn = terrain.getCoverageIndex();
    if (!drawn) return null;
    for (const z of drawn.zooms) {
        if (z >= tileId.canonical.z) continue;
        const parent = tileId.scaledTo(z);
        const { x, y } = parent.canonical;
        if (drawn.samplerPerTile.has(`${parent.wrap}/${z}/${x}/${y}`)) return parent;
    }
    return null;
}

/** The two ranges in one; `own` when the drawn one is not known. */
function _union(own: ElevationRange, drawn: ElevationRange): ElevationRange {
    if (own.minElevation === null || own.maxElevation === null) return own;
    if (drawn.minElevation === null || drawn.maxElevation === null) return own;
    return {
        minElevation: Math.min(own.minElevation, drawn.minElevation),
        maxElevation: Math.max(own.maxElevation, drawn.maxElevation),
    };
}

/**
 * Makes the box of every tile hold the ground its terrain tile draws.
 *
 * @param terrain - The engine's terrain instance.
 */
export function widenTileBoxes(terrain: object): void {
    if (!_isBoxedTerrain(terrain)) return;
    const read = terrain.getMinMaxElevation;
    if (!read) return;
    terrain.getMinMaxElevation = (tileId) => {
        const own = read.call(terrain, tileId);
        try {
            const parent = _drawnParent(terrain, tileId);
            return parent ? _union(own, read.call(terrain, parent)) : own;
        } catch {
            // Called while the engine chooses its tiles: an exception here would stop the map.
            return own;
        }
    };
}

/**
 * Gives the terrain its own reading back — the one it inherits from its class.
 *
 * @param terrain - The instance written on.
 */
export function restoreTileBoxes(terrain: object): void {
    if (_isBoxedTerrain(terrain)) delete terrain.getMinMaxElevation;
}
