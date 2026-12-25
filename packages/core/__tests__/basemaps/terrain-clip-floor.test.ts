/**
 * The lowest elevation the engine places its far clipping plane from — lowered to that of the
 * ground it draws, on the terrain in place and on nothing else.
 *
 * The engine reads the lowest point of the ONE tile under the center: near a summit, the lower
 * ground far away is cut, and the page shows through the canvas in a band at the top of the map
 * (maplibre/maplibre-gl-js#9335). What the band looks like is judged in a browser, by the E2E
 * suite; this holds what the kernel writes on the engine's terrain, and that it takes it back.
 *
 * The kernel is real — registry, strategies, terrain — and only the engine is faked: like the
 * real one, it builds a new terrain at each `setTerrain`, its methods inherited from its class.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const Log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }));
vi.mock("../../src/utils/log/index.js", () => ({ Log }));
vi.mock("../../src/kernel/basemaps/wmts-resolver.js", () => ({
    buildWmsUrl: vi.fn(() => null),
    resolveWmtsTilesUrl: vi.fn(),
}));

import {
    _baseLayers,
    _resetStateForTesting,
    refreshBasemap,
    registerBaseLayer,
    resetBasemapRegistry,
    setBaseLayer,
    setMap,
} from "../../src/kernel/basemaps/registry.ts";
import { _resetTerrainStateForTesting } from "../../src/kernel/basemaps/terrain.ts";
import { EngineTerrain, createStyleEngine, type StyleEngine } from "../_helpers/style-engine.ts";

const METHOD = "getMinTileElevationForLngLatZoom";
const g = globalThis as unknown as { GeoLeaf?: { Core?: unknown } };
let previousCore: unknown;
let engine: StyleEngine;

function useBasemap(id: string, terrain?: Record<string, unknown>): void {
    registerBaseLayer(id, {
        id,
        label: id,
        url: `https://${id}.example.com/{z}/{x}/{y}.png`,
        ...(terrain && {
            terrain: {
                enabled: true,
                demUrl: "https://dem.example.com/{z}/{x}/{y}.png",
                ...terrain,
            },
        }),
    } as never);
    setBaseLayer(id);
}
const selected = { default3D: true, pitch: 60 };

/** The terrain the engine holds — fails when there is none. */
function live(): EngineTerrain {
    const { terrain } = engine;
    if (!terrain) throw new Error("aucun relief posé");
    return terrain;
}
const read = (from: EngineTerrain = live()): number => from[METHOD]({}, 10);
/** True when the kernel wrote on this very instance. */
const written = (from: EngineTerrain): boolean => Object.hasOwn(from, METHOD);
/** How many `terrain` handlers of the module the map holds, told apart by name from the others. */
const terrainListeners = (): number => {
    const of = (spy: unknown): number =>
        (spy as { mock: { calls: unknown[][] } }).mock.calls.filter(
            ([type, handler]) =>
                type === "terrain" && (handler as { name?: string })?.name === "_onTerrain"
        ).length;
    return of(engine.on) - of(engine.off);
};

beforeEach(() => {
    vi.clearAllMocks();
    previousCore = g.GeoLeaf?.Core;
    g.GeoLeaf = { ...(g.GeoLeaf ?? {}), Core: null };
    engine = createStyleEngine();
    setMap(engine as never);
    EngineTerrain.underCenter = 900;
    EngineTerrain.drawn = -6000;
    EngineTerrain.held = [];
});

afterEach(() => {
    for (const key of Object.keys(_baseLayers)) delete _baseLayers[key];
    _resetStateForTesting();
    _resetTerrainStateForTesting();
    setMap(null);
    g.GeoLeaf = { ...(g.GeoLeaf ?? {}), Core: previousCore };
});

describe("plancher de coupe — la valeur rendue au moteur", () => {
    it("le point le plus bas des tuiles dessinées, relu à chaque appel", () => {
        useBasemap("relief", selected);
        expect(read()).toBe(-6000);

        EngineTerrain.drawn = -200;
        expect(read()).toBe(-200);
    });

    it("jamais plus haut que ce que lit le moteur", () => {
        useBasemap("relief", selected);
        EngineTerrain.underCenter = -7000;

        expect(read()).toBe(-7000);
    });

    it("le sol d'une tuile d'altitude tenue mais pas dessinée, exagération comprise", () => {
        // A far tile behind the plane is not drawn: only the coarse tile held says how deep it is.
        useBasemap("relief", selected);
        EngineTerrain.drawn = -10;
        EngineTerrain.held = [0, null, -4000];
        live().exaggeration = 1.5;

        expect(read()).toBe(-6000);
    });

    it("un moteur qui ne donne plus ses tuiles tenues : le point bas des tuiles dessinées", () => {
        useBasemap("relief", selected);
        Object.assign(live(), { tileManager: { tileManager: {} } });

        expect(read()).toBe(-6000);
    });

    it("aucune tuile dessinée : la valeur du moteur", () => {
        useBasemap("relief", selected);
        EngineTerrain.drawn = null;

        expect(read()).toBe(900);
    });

    it("une lecture des tuiles qui échoue rend la valeur du moteur", () => {
        useBasemap("relief", selected);
        Object.assign(live(), {
            getCoverageIndex: () => {
                throw new Error("torn down");
            },
        });

        expect(read()).toBe(900);
    });
});

describe("plancher de coupe — le temps d'un relief", () => {
    it("n'écrit que sur l'instance, jamais sur la classe du moteur", () => {
        useBasemap("relief", selected);

        expect(written(live())).toBe(true);
        expect(read(new EngineTerrain())).toBe(900);
    });

    it("écrit aussi la boîte des tuiles, et la rend avec le reste", () => {
        useBasemap("relief", selected);
        const left = live();
        expect(Object.hasOwn(left, "getMinMaxElevation")).toBe(true);

        useBasemap("plat");

        expect(Object.keys(left)).toEqual(Object.keys(new EngineTerrain()));
    });

    it("n'écrit qu'une fois sur une même instance", () => {
        useBasemap("relief", selected);
        const terrain = live();
        const first = terrain[METHOD];

        refreshBasemap();
        engine.rest(60);

        expect(live()).toBe(terrain);
        expect(terrain[METHOD]).toBe(first);
        expect(terrainListeners()).toBe(1);
    });

    it("vers un fond sans relief : l'instance quittée est rendue, la carte n'est plus écoutée", () => {
        useBasemap("relief", selected);
        const left = live();

        useBasemap("plat");

        expect(written(left)).toBe(false);
        expect(read(left)).toBe(900);
        expect(terrainListeners()).toBe(0);
    });

    it("d'un relief à l'autre : l'ancienne instance est rendue, la neuve est prise", () => {
        useBasemap("relief", selected);
        const left = live();

        useBasemap("autre", { ...selected, exaggeration: 2 });

        expect(written(left)).toBe(false);
        expect(live()).not.toBe(left);
        expect(read()).toBe(-6000);
    });

    it("un relief qui suit l'inclinaison : pris quand il paraît, rendu quand il part", () => {
        useBasemap("incline", { activation: "pitch" });
        engine.rest(40);
        const first = live();
        expect(read(first)).toBe(-6000);

        engine.rest(0);
        expect(engine.terrain).toBeNull();
        expect(written(first)).toBe(false);

        engine.rest(40);
        expect(read()).toBe(-6000);
    });

    it("quitter un relief qui suit l'inclinaison détache l'écouteur", () => {
        useBasemap("incline", { activation: "pitch" });
        engine.rest(40);
        const left = live();
        expect(terrainListeners()).toBe(1);

        useBasemap("plat");

        expect(written(left)).toBe(false);
        expect(terrainListeners()).toBe(0);
    });

    it("un relief que le moteur recrée seul est pris aussi", () => {
        useBasemap("relief", selected);
        const lost = live();
        engine.loseContext();
        engine.restoreContext();

        expect(live()).not.toBe(lost);
        expect(read()).toBe(-6000);
        expect(written(lost)).toBe(false);
    });

    it("le démontage rend l'instance et détache l'écouteur", () => {
        useBasemap("relief", selected);
        const terrain = live();

        resetBasemapRegistry();

        expect(written(terrain)).toBe(false);
        expect(terrainListeners()).toBe(0);
    });
});

describe("plancher de coupe — un moteur qui n'a plus ces méthodes", () => {
    it.each([METHOD, "getCoverageIndex"])("sans %s : rien n'est écrit, le relief tient", (name) => {
        const original = Object.getOwnPropertyDescriptor(EngineTerrain.prototype, name);
        Reflect.deleteProperty(EngineTerrain.prototype, name);
        try {
            useBasemap("relief", selected);

            expect(Object.keys(live())).toEqual(Object.keys(new EngineTerrain()));
            expect(engine.getTerrain()).not.toBeNull();
            expect(Log.debug.mock.calls.map(([m]) => String(m))).toContainEqual(
                expect.stringContaining("[TerrainClipFloor]")
            );
        } finally {
            Object.defineProperty(EngineTerrain.prototype, name, original!);
        }
    });
});
