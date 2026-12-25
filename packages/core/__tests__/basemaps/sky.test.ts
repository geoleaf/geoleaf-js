/**
 * The sky a profile declares — `map.sky` for every basemap, `basemaps.<id>.sky` for one — written
 * to the engine's root `sky` block, and kept there across what the engine does behind the
 * kernel's back: a style it rebuilds, a write it refuses while rebuilding, a basemap switch it
 * rebuilds no style for.
 *
 * The kernel is real — registry, strategies, sky — and only the engine is faked
 * (`createStyleEngine`). Its `setSky` behaves as MapLibre 6.22's `Style.setSky`: it throws while
 * a style is being rebuilt, and compares only the properties it is given — so a sky written
 * with fewer properties than the one before would keep some of the old one's.
 *
 * What only the real engine can say — the sky drawn, the fog over the ground — is judged by the
 * E2E suite.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const Log = vi.hoisted(() => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
}));
vi.mock("../../src/utils/log/index.js", () => ({ Log }));

const resolveWmtsTilesUrl = vi.hoisted(() => vi.fn());
const buildWmsUrl = vi.hoisted(() => vi.fn());
vi.mock("../../src/kernel/basemaps/wmts-resolver.js", () => ({ buildWmsUrl, resolveWmtsTilesUrl }));

import {
    _baseLayers,
    _resetStateForTesting,
    registerBaseLayer,
    resetBasemapRegistry,
    setBaseLayer,
    setMap,
} from "../../src/kernel/basemaps/registry.ts";
import { resetSky, setMapSky, syncSkyToBasemap } from "../../src/kernel/basemaps/sky.ts";
import { createStyleEngine, type StyleEngine, type StyleJSON } from "../_helpers/style-engine.ts";

const TILES_A = "https://a.example.com/{z}/{x}/{y}.png";
const TILES_B = "https://b.example.com/{z}/{x}/{y}.png";
const STYLE_A = "https://styles.example.com/a.json";
const STYLE_B = "https://styles.example.com/b.json";

/** The engine's defaults, for the properties a declaration leaves out. */
const ENGINE_DEFAULTS = {
    "sky-color": "#88C6FC",
    "horizon-color": "#ffffff",
    "fog-color": "#ffffff",
    "fog-ground-blend": 0.5,
    "horizon-fog-blend": 0.8,
    "sky-horizon-blend": 0.8,
    "atmosphere-blend": 0.8,
};

const DUSK = {
    skyColor: "#1b2a4a",
    horizonColor: "#f2a65a",
    fogColor: "#c9b8a8",
    fogGroundBlend: 0.3,
    horizonFogBlend: 0.6,
    skyHorizonBlend: 0.4,
    atmosphereBlend: 0.9,
};
const DUSK_ENGINE = {
    "sky-color": "#1b2a4a",
    "horizon-color": "#f2a65a",
    "fog-color": "#c9b8a8",
    "fog-ground-blend": 0.3,
    "horizon-fog-blend": 0.6,
    "sky-horizon-blend": 0.4,
    "atmosphere-blend": 0.9,
};
const NOON = { skyColor: "#88ccff" };
const NOON_ENGINE = { ...ENGINE_DEFAULTS, "sky-color": "#88ccff" };
/** A sky the basemap's STYLE carries, which no profile declared. */
const STYLE_OWN_SKY = { "sky-color": "#00ff00", "fog-ground-blend": 1 };

const g = globalThis as unknown as { GeoLeaf?: { Core?: unknown } };
let previousCore: unknown;
let engine: StyleEngine;

function register(id: string, definition: Record<string, unknown>): void {
    registerBaseLayer(id, { id, label: id, ...definition } as never);
}
const tiles = (url: string, extra: Record<string, unknown> = {}) => ({ url, ...extra });

function vectorStyle(name: string, extra: Record<string, unknown> = {}): StyleJSON {
    return {
        version: 8,
        name,
        sources: { base: { type: "vector", url: `https://tiles.test/${name}.json` } },
        layers: [{ id: "land", type: "fill", source: "base" }],
        ...extra,
    };
}

type Spy = { mock: { calls: unknown[][] } };
const spy = (name: keyof StyleEngine): Spy => engine[name] as unknown as Spy;

/** The sky the live style holds, or `undefined`. */
const liveSky = (): unknown => engine.style().sky;

/**
 * How many `style.load` handlers of the SKY module the map holds right now — told apart by name
 * from the registry's own, which every vector switch registers once.
 */
function skyListeners(): number {
    const of = (name: "on" | "off"): number =>
        spy(name).mock.calls.filter(
            ([type, handler]) =>
                type === "style.load" && (handler as { name?: string })?.name === "_onStyleLoad"
        ).length;
    return of("on") - of("off");
}

beforeEach(() => {
    vi.clearAllMocks();
    buildWmsUrl.mockReturnValue(null);
    previousCore = g.GeoLeaf?.Core;
    g.GeoLeaf = { ...(g.GeoLeaf ?? {}), Core: null };
    engine = createStyleEngine();
    setMap(engine as never);
});

afterEach(() => {
    for (const key of Object.keys(_baseLayers)) delete _baseLayers[key];
    _resetStateForTesting();
    resetSky();
    setMap(null);
    g.GeoLeaf = { ...(g.GeoLeaf ?? {}), Core: previousCore };
});

describe("ciel — traduction vers le moteur", () => {
    it("les sept clés plates deviennent les sept propriétés du moteur", () => {
        setMapSky(DUSK);
        register("a", tiles(TILES_A));
        setBaseLayer("a");

        expect(liveSky()).toEqual(DUSK_ENGINE);
    });

    it("une clé absente est écrite à la valeur par défaut du moteur", () => {
        setMapSky(NOON);
        register("a", tiles(TILES_A));
        setBaseLayer("a");

        expect(liveSky()).toEqual(NOON_ENGINE);
    });

    it("un ciel plus court que le précédent le remplace en entier, sans hériter de ses clés", () => {
        // The engine compares only the properties it is given: written alone, `sky-color` would
        // match and leave the dusk fog, horizon and blends in place.
        register("crepuscule", tiles(TILES_A, { sky: DUSK }));
        register("midi", tiles(TILES_B, { sky: { skyColor: DUSK.skyColor } }));
        setBaseLayer("crepuscule");

        setBaseLayer("midi");

        expect(liveSky()).toEqual({ ...ENGINE_DEFAULTS, "sky-color": DUSK.skyColor });
    });
});

describe("ciel — priorité : fond, puis carte, puis style", () => {
    it("le ciel du fond l'emporte sur celui de la carte", () => {
        setMapSky(NOON);
        register("a", tiles(TILES_A, { sky: DUSK }));
        setBaseLayer("a");

        expect(liveSky()).toEqual(DUSK_ENGINE);
    });

    it("un fond sans ciel prend celui de la carte", () => {
        setMapSky(NOON);
        register("crepuscule", tiles(TILES_A, { sky: DUSK }));
        register("plat", tiles(TILES_B));
        setBaseLayer("crepuscule");

        setBaseLayer("plat");

        expect(liveSky()).toEqual(NOON_ENGINE);
    });

    it("`sky: false` éteint le ciel de la carte sur ce fond", () => {
        setMapSky(NOON);
        register("a", tiles(TILES_A));
        register("sans", tiles(TILES_B, { sky: false }));
        setBaseLayer("a");

        setBaseLayer("sans");

        expect(liveSky()).toBeUndefined();
    });

    it("le ciel déclaré remplace celui que porte le style du fond", () => {
        setMapSky(NOON);
        register("v", { type: "maplibre", style: STYLE_A });
        setBaseLayer("v");
        engine.deliver(vectorStyle("v", { sky: STYLE_OWN_SKY }));

        expect(liveSky()).toEqual(NOON_ENGINE);
    });

    it("`sky: false` retire aussi le ciel que porte le style du fond", () => {
        register("v", { type: "maplibre", style: STYLE_A, sky: false });
        setBaseLayer("v");
        engine.deliver(vectorStyle("v", { sky: STYLE_OWN_SKY }));

        expect(liveSky()).toBeUndefined();
    });

    it("sans aucune déclaration, rien n'est écrit et la carte n'est pas écoutée", () => {
        register("v", { type: "maplibre", style: STYLE_A });
        register("r", tiles(TILES_A));
        setBaseLayer("v");
        engine.deliver(vectorStyle("v", { sky: STYLE_OWN_SKY }));
        setBaseLayer("r");

        expect(spy("setSky").mock.calls).toEqual([]);
        expect(skyListeners(), "un écouteur du ciel reste posé").toBe(0);
    });
});

describe("ciel — reprise après ce que fait le moteur", () => {
    it("un fond vectoriel dont le style arrive sans ciel le reçoit au chargement", () => {
        setMapSky(DUSK);
        register("r", tiles(TILES_A));
        register("v", { type: "maplibre", style: STYLE_A });
        setBaseLayer("r");

        setBaseLayer("v");
        engine.deliver(vectorStyle("v"));

        expect(liveSky()).toEqual(DUSK_ENGINE);
    });

    it("aller-retour raster → vecteur → raster : le ciel déclaré tient à chaque étape", () => {
        setMapSky(DUSK);
        register("r", tiles(TILES_A));
        register("v", { type: "maplibre", style: STYLE_A });
        register("w", { type: "maplibre", style: STYLE_B });
        setBaseLayer("r");
        setBaseLayer("v");
        engine.deliver(vectorStyle("v"));
        setBaseLayer("w");
        engine.deliver(vectorStyle("w"));

        // Back to raster: an inline empty style, applied with no download.
        setBaseLayer("r");

        expect(liveSky()).toEqual(DUSK_ENGINE);
    });

    it("un style reconstruit par le moteur hors du registre : le ciel revient", () => {
        setMapSky(DUSK);
        register("a", tiles(TILES_A));
        setBaseLayer("a");

        engine.startRebuild();
        engine.landRebuild();

        expect(liveSky()).toEqual(DUSK_ENGINE);
    });

    it("une écriture refusée pendant une reconstruction est rejouée au chargement", () => {
        setMapSky(NOON);
        register("a", tiles(TILES_A));
        setBaseLayer("a");

        engine.startRebuild();
        syncSkyToBasemap(engine as never, { id: "b", sky: DUSK } as never);
        expect(liveSky(), "le moteur a accepté une écriture en pleine reconstruction").toEqual(
            NOON_ENGINE
        );
        engine.landRebuild();

        expect(liveSky()).toEqual(DUSK_ENGINE);
        expect(Log.debug.mock.calls.map(([m]) => m)).toContain(
            "[Sky] Sky write refused, replayed on style.load:"
        );
    });

    it("vers un fond sans déclaration, sans reconstruction : le ciel du style est rendu", () => {
        // Two raster basemaps: the engine rebuilds no style between them, so the sky the first
        // one wrote would stay on the second if it were not taken back.
        register("crepuscule", tiles(TILES_A, { sky: DUSK }));
        register("plat", tiles(TILES_B));
        setBaseLayer("crepuscule");

        setBaseLayer("plat");

        expect(liveSky()).toBeUndefined();
    });
});

describe("ciel — démontage", () => {
    it("resetBasemapRegistry détache l'écouteur et oublie le ciel de la carte", () => {
        setMapSky(DUSK);
        register("a", tiles(TILES_A));
        setBaseLayer("a");
        expect(skyListeners()).toBe(1);

        resetBasemapRegistry();

        expect(skyListeners()).toBe(0);
        spy("setSky").mock.calls.length = 0;
        engine.startRebuild();
        engine.landRebuild();
        expect(spy("setSky").mock.calls, "le ciel a été écrit sur une carte démontée").toEqual([]);
    });
});

describe("ciel — remplissage sous l'horizon", () => {
    // Over a terrain the engine can leave a band between the sky and the ground undrawn; the
    // page shows there. Under a declared sky, the container's upper half takes the horizon
    // color. What the band looks like is judged in a browser; this says when the fill is there.
    let container: HTMLElement;
    const fill = (): string => container.style.getPropertyValue("background-image");

    beforeEach(() => {
        container = document.createElement("div");
        Object.assign(engine, { getContainer: () => container });
        // The fill waits for the horizon to be on screen: every case starts tilted that far, the
        // others say so.
        engine.setCamera(75);
    });

    it("vue à plat : rien n'est peint, une tuile absente garde la couleur de la page", () => {
        engine.setCamera(0);
        setMapSky(DUSK);
        register("a", tiles(TILES_A));
        setBaseLayer("a");

        expect(fill()).toBe("");
    });

    it("le remplissage vient et part avec l'inclinaison", () => {
        engine.setCamera(0);
        setMapSky(DUSK);
        register("a", tiles(TILES_A));
        setBaseLayer("a");

        // Tilted, the horizon still above the screen: what is not drawn there is ground.
        engine.move(60);
        expect(fill(), "horizon hors de l'écran").toBe("");
        engine.move(68);
        expect(fill(), "juste sous le bord haut").toBe("");
        engine.move(69);
        expect(fill(), "l'horizon entre à l'écran").toContain(DUSK.horizonColor);
        engine.move(10);
        expect(fill(), "revenu à plat").toBe("");
    });

    it("un champ de vision plus large fait entrer l'horizon plus tôt", () => {
        Object.assign(engine, { getVerticalFieldOfView: () => 60 });
        setMapSky(DUSK);
        register("a", tiles(TILES_A));
        setBaseLayer("a");

        engine.move(55);
        expect(fill()).toBe("");
        engine.move(56);
        expect(fill()).toContain(DUSK.horizonColor);
    });

    it("le démontage détache l'écouteur d'inclinaison", () => {
        setMapSky(DUSK);
        register("a", tiles(TILES_A));
        setBaseLayer("a");
        resetBasemapRegistry();

        engine.move(70);

        expect(fill()).toBe("");
    });

    it("sous un ciel déclaré, la moitié haute prend la couleur d'horizon", () => {
        setMapSky(DUSK);
        register("a", tiles(TILES_A));
        setBaseLayer("a");

        expect(fill()).toContain(DUSK.horizonColor);
        expect(fill()).toContain("transparent 50%");
    });

    it("le remplissage suit le ciel du fond actif", () => {
        register("crepuscule", tiles(TILES_A, { sky: DUSK }));
        register("bleu", tiles(TILES_B, { sky: { horizonColor: "#123456" } }));
        setBaseLayer("crepuscule");

        setBaseLayer("bleu");

        expect(fill()).toContain("#123456");
        expect(fill()).not.toContain(DUSK.horizonColor);
    });

    it("`sky: false` et un fond sans déclaration retirent le remplissage", () => {
        setMapSky(DUSK);
        register("a", tiles(TILES_A));
        register("sans", tiles(TILES_B, { sky: false }));
        setBaseLayer("a");
        setBaseLayer("sans");

        expect(fill()).toBe("");
    });

    it("sans aucune déclaration, le conteneur n'est pas touché", () => {
        container.style.setProperty("background-image", "linear-gradient(red, blue)");
        register("a", tiles(TILES_A));
        setBaseLayer("a");

        expect(fill()).toBe("linear-gradient(red, blue)");
    });

    it("une couleur hors de la forme `#rrggbb` n'atteint pas le CSS", () => {
        // The schemas refuse it; a profile loaded without them must not inject a value either.
        // Pasted into the gradient, this one closes it and yields a VALID list with an `url()`.
        setMapSky({
            horizonColor: "red, red), url(https://evil.test/x.png), linear-gradient(red",
        } as never);
        register("a", tiles(TILES_A));
        setBaseLayer("a");

        expect(fill()).toBe("");
    });

    it("le démontage retire le remplissage", () => {
        setMapSky(DUSK);
        register("a", tiles(TILES_A));
        setBaseLayer("a");
        expect(fill()).not.toBe("");

        resetBasemapRegistry();

        expect(fill()).toBe("");
    });
});
