/*!
 * GeoLeaf Core – Basemaps / Terrain clip floor
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 *
 * Works around a defect of MapLibre GL JS, maplibre/maplibre-gl-js#9335: over a terrain, the
 * engine places its far clipping plane from the lowest elevation of the ONE tile under the
 * center. With the center near a summit, the lower ground far away — a plain, the sea floor —
 * falls behind that plane and is not drawn: a band of page color across the top of a tilted map.
 *
 * The elevation the engine reads there, `terrain.getMinTileElevationForLngLatZoom`, is lowered to
 * the lowest point of the tiles it DRAWS, `terrain.getCoverageIndex().minElevation`: exaggeration
 * included, built and cached by the engine itself, dropped by it when its tiles change — and to
 * that of the elevation tiles it HOLDS. The drawn ones alone would not do: a far tile behind the
 * plane is not drawn, so the plane would never learn how deep its ground is, and the band would
 * stay or not depending on the order the tiles came in. The coarse tile held over it says so. A
 * fixed depth would do too, at a cost: it pushes the plane further than any ground there is, and
 * with it the fog, whose depth is measured to that plane.
 *
 * Written on the INSTANCE of the terrain in place, never on the engine's class, and taken back
 * from it when the terrain goes. The engine builds a new terrain at each `setTerrain`, those it
 * replays by itself included: its `terrain` event says so, and this module follows it.
 *
 * All of it is internal to the engine. When either method is missing nothing is written, and the
 * map is drawn as the engine draws it; when the tiles held cannot be read, the drawn ones decide. `terrain-clip-floor-engine.test.ts` reads the installed
 * engine and goes red when it changes there; the module goes away once the defect is fixed.
 * https://geoleaf.dev
 */

import { Log } from "../../utils/log/index.js";
import type { NativeMap } from "./basemaps-types.js";
import { restoreTileBoxes, widenTileBoxes } from "./terrain-tile-boxes.js";

type ReadElevation = (...args: unknown[]) => unknown;

/** What this module reads of the engine's manager of elevation tiles. */
interface HeldTiles {
    getRenderableIds?(): string[];
    getTileByID?(id: string): { dem?: { min: number } | null } | undefined;
}

/** What this module reads of the engine's internal `Terrain`. */
interface EngineTerrain {
    /** How low the ground is, for the far clipping plane. */
    getMinTileElevationForLngLatZoom?: ReadElevation;
    getCoverageIndex(): { minElevation?: unknown } | null | undefined;
    exaggeration?: number;
    tileManager?: { tileManager?: HeldTiles };
}

/** The map followed, or `null` when no terrain of ours is on. */
let _map: NativeMap | null = null;
/** The terrain instance written on. */
let _lowered: EngineTerrain | null = null;

/** Whether the engine's terrain has the two methods this module relies on. */
function _isEngineTerrain(terrain: object): terrain is EngineTerrain {
    return (
        "getMinTileElevationForLngLatZoom" in terrain &&
        typeof terrain.getMinTileElevationForLngLatZoom === "function" &&
        "getCoverageIndex" in terrain &&
        typeof terrain.getCoverageIndex === "function"
    );
}

/** The terrain the map holds, when this module can work with it. */
function _engineTerrain(map: NativeMap): EngineTerrain | null {
    const terrain = "terrain" in map ? map.terrain : null;
    if (typeof terrain !== "object" || terrain === null) return null;
    if (_isEngineTerrain(terrain)) return terrain;
    Log.debug("[TerrainClipFloor] Engine terrain of an unknown shape: left as it is.");
    return null;
}

/** The lowest point of each elevation tile held, before exaggeration. */
function _heldLows(tiles: HeldTiles): number[] {
    const ids = tiles.getRenderableIds?.() ?? [];
    return ids.map((id) => tiles.getTileByID?.(id)?.dem?.min ?? Infinity);
}

/** The lowest point of the elevation tiles held, exaggerated — `Infinity` when none says. */
function _heldFloor(terrain: EngineTerrain): number {
    const tiles = terrain.tileManager?.tileManager;
    return tiles ? Math.min(..._heldLows(tiles)) * (terrain.exaggeration ?? 1) : Infinity;
}

/** The lowest ground the engine draws or holds, or `undefined` when it does not say. */
function _groundFloor(terrain: EngineTerrain): number | undefined {
    try {
        const drawn = terrain.getCoverageIndex()?.minElevation;
        if (typeof drawn !== "number" || !Number.isFinite(drawn)) return undefined;
        const held = _heldFloor(terrain);
        return Number.isFinite(held) ? Math.min(drawn, held) : drawn;
    } catch {
        // Called while the engine renders: an exception here would stop the map.
        return undefined;
    }
}

/** Gives the terrain written on its own method back — the one it inherits from its class. */
function _restore(): void {
    if (_lowered) {
        delete _lowered.getMinTileElevationForLngLatZoom;
        restoreTileBoxes(_lowered);
    }
    _lowered = null;
}

/** Brings the write in line with the terrain the map holds now. */
function _onTerrain(): void {
    const terrain = _map && _engineTerrain(_map);
    if (terrain === _lowered) return;
    _restore();
    const read = terrain?.getMinTileElevationForLngLatZoom;
    if (!terrain || !read) return;
    terrain.getMinTileElevationForLngLatZoom = (...args) => {
        const own = read.apply(terrain, args);
        const floor = _groundFloor(terrain);
        return typeof own === "number" && floor !== undefined ? Math.min(own, floor) : own;
    };
    // Same instance, same lifetime: the boxes the engine chooses the tiles with.
    widenTileBoxes(terrain);
    _lowered = terrain;
}

/**
 * Lowers the clip floor of the terrain on `map`, and of every terrain that replaces it, until
 * {@link leaveClipFloor}. Called before a terrain is written; does nothing more when the map is
 * followed already.
 *
 * @param map - The native maplibregl.Map instance.
 */
export function followClipFloor(map: NativeMap): void {
    if (_map !== map) {
        leaveClipFloor();
        _map = map;
        map.on("terrain", _onTerrain);
    }
    _onTerrain();
}

/** Stops following the map, and gives the terrain in place its own reading back. */
export function leaveClipFloor(): void {
    _map?.off("terrain", _onTerrain);
    _map = null;
    _restore();
}
