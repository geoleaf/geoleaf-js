/**
 * The credit of the elevation tiles (`demAttribution`), on the sources that draw them: the 3D
 * terrain, the hillshade basemap and the hillshade overlay.
 *
 * It ends as HTML in the credit control, so it is cleaned on the way; and a terrain source kept
 * from one basemap to the next must not keep the credit of the first.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { applyHillshadeBasemap } from "../../src/kernel/basemaps/hillshade.ts";
import {
    _baseLayers,
    _resetStateForTesting,
    registerBaseLayer,
    setBaseLayer,
    setMap,
} from "../../src/kernel/basemaps/registry.ts";
import { _resetTerrainStateForTesting } from "../../src/kernel/basemaps/terrain.ts";
import { createStyleEngine, type StyleEngine } from "../_helpers/style-engine.ts";

const DEM = "https://dem.example.com/{z}/{x}/{y}.png";
const TILES = "https://a.example.com/{z}/{x}/{y}.png";

const g = globalThis as unknown as { GeoLeaf?: { Core?: unknown } };
let previousCore: unknown;
let engine: StyleEngine;

const creditOf = (source: string): unknown =>
    (engine.style().sources[source] as { attribution?: unknown } | undefined)?.attribution;

function show(id: string, definition: Record<string, unknown>): void {
    registerBaseLayer(id, { id, label: id, url: TILES, ...definition } as never);
    setBaseLayer(id);
}

beforeEach(() => {
    previousCore = g.GeoLeaf?.Core;
    g.GeoLeaf = { ...(g.GeoLeaf ?? {}), Core: null };
    engine = createStyleEngine();
    setMap(engine as never);
});

afterEach(() => {
    for (const key of Object.keys(_baseLayers)) delete _baseLayers[key];
    _resetStateForTesting();
    _resetTerrainStateForTesting();
    setMap(null);
    g.GeoLeaf = { ...(g.GeoLeaf ?? {}), Core: previousCore };
});

describe("crédit du MNT — relief 3D", () => {
    const terrain = (demAttribution?: string) => ({
        terrain: { enabled: true, demUrl: DEM, default3D: true, demAttribution },
    });

    it("la source du relief porte le crédit déclaré, pas celui du fond", () => {
        show("a", { attribution: "© Fond", ...terrain("© Altitude") });

        expect(creditOf("terrain-dem")).toBe("© Altitude");
        expect(creditOf("__geoleaf_basemap__")).toBe("© Fond");
    });

    it("sans crédit déclaré, la source n'en porte aucun", () => {
        show("a", terrain());

        expect(engine.style().sources["terrain-dem"]).toBeDefined();
        expect(engine.style().sources["terrain-dem"]).not.toHaveProperty("attribution");
    });

    it("le balisage actif est retiré, le texte reste", () => {
        show("a", terrain('© Altitude<img src=x onerror="alert(1)">'));

        expect(creditOf("terrain-dem")).toBe("© Altitude");
    });

    it("mêmes tuiles, autre crédit : la source est remplacée", () => {
        show("a", terrain("© Un"));
        show("b", terrain("© Deux"));

        expect(creditOf("terrain-dem")).toBe("© Deux");
    });
});

describe("crédit du MNT — ombrage", () => {
    it("recouvrement : sa source porte le crédit du MNT seul", () => {
        show("a", {
            attribution: "© Fond",
            hillshade: { overlay: true, demUrl: DEM, demAttribution: "© Altitude" },
        });

        expect(creditOf("__geoleaf_hillshade_overlay__")).toBe("© Altitude");
    });

    it.each([
        ["les deux crédits, le fond d'abord", "© Fond", "© Altitude", "© Fond | © Altitude"],
        ["un crédit commun une seule fois", "© Même", "© Même", "© Même"],
        ["le MNT seul", undefined, "© Altitude", "© Altitude"],
    ])("fond ombré : %s", (_name, attribution, demAttribution, expected) => {
        applyHillshadeBasemap(
            engine as never,
            {
                id: "h",
                label: "h",
                type: "hillshade",
                attribution,
                hillshade: { demUrl: DEM, demAttribution },
            } as never
        );

        expect(creditOf("__geoleaf_basemap__")).toBe(expected);
    });
});
