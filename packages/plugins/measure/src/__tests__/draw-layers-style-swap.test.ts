/**
 * measure's sources and layers survive a basemap switch that replaces the map's style.
 *
 * They are placed on the engine directly, outside the GeoLeaf adapter's registry: the transform a
 * style replacement runs carries only what the adapter owns, so the diff removed them — and every
 * finished measure with them, the plugin's writes then landing on sources that were gone.
 * `initLayers` now declares them to the adapter driving the map, which carries them natively.
 *
 * The declaration crosses `@geoleaf/host-runtime`'s seam for real: only the host is faked — a
 * `GeoLeaf.Core` whose adapter records what it is told. The case marked 🔴 was seen red on the
 * code without the declaration. The browser half is `e2e/58-style-swap-keeps-foreign-layers`.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import { makeMockMaplibreMap } from "./setup.js";
import { clearAll, initLayers, releaseLayers } from "../draw-layers.js";

const LAYERS = [
    "gl-measure-polygons-fill",
    "gl-measure-polygons-line",
    "gl-measure-lines-layer",
    "gl-measure-preview-layer",
    "gl-measure-vertices-layer",
    "gl-measure-labels-layer",
];
const SOURCES = [
    "gl-measure-lines",
    "gl-measure-polygons",
    "gl-measure-vertices",
    "gl-measure-labels",
    "gl-measure-preview",
];

/**
 * Installs a host whose one GeoLeaf map drives `native`, and returns its adapter's recorder.
 *
 * @param native - The engine the adapter drives.
 */
function hostDriving(native: unknown) {
    const declare = vi.fn();
    const adapter = { getNativeMap: () => native, declareOwnedStyleIds: declare };
    (globalThis as { GeoLeaf?: unknown }).GeoLeaf = {
        Core: { listMaps: () => ["map"], getMap: () => adapter },
    };
    return declare;
}

afterEach(() => {
    delete (globalThis as { GeoLeaf?: unknown }).GeoLeaf;
});

describe("measure — ses couches sont déclarées à l'adaptateur qui pilote la carte", () => {
    it("🔴 initLayers déclare ses cinq sources et ses six couches, celles-là mêmes qu'il pose", () => {
        const map = makeMockMaplibreMap();
        const declare = hostDriving(map);

        initLayers(map);

        expect(declare).toHaveBeenCalledWith("measure", { layerIds: LAYERS, sourceIds: SOURCES });
        for (const id of LAYERS) expect(map.getLayer(id), `${id} non posée`).toBeDefined();
        for (const id of SOURCES) expect(map.getSource(id), `${id} non posée`).toBeTruthy();
    });

    it("une carte qu'aucun adaptateur GeoLeaf ne pilote : rien n'est déclaré, rien ne lève", () => {
        const map = makeMockMaplibreMap();
        const declare = hostDriving(makeMockMaplibreMap());

        expect(() => initLayers(map)).not.toThrow();
        expect(declare).not.toHaveBeenCalled();
        expect(map.getLayer("gl-measure-lines-layer")).toBeDefined();
    });

    it("sans cœur chargé, les couches sont posées et rien ne lève", () => {
        const map = makeMockMaplibreMap();

        expect(() => initLayers(map)).not.toThrow();
        expect(map.getLayer("gl-measure-lines-layer")).toBeDefined();
    });
});

// The layers are created on ONE map. `GeoLeaf.mount()` gives the application a new one: the
// reference kept here must go with the previous map, or the next writes land on its sources.
describe("releaseLayers — the application is torn down", () => {
    it("🛑 forgets the map: nothing is written to its sources afterwards", () => {
        const setData = vi.fn();
        const map = makeMockMaplibreMap();
        map.getSource = vi.fn(() => ({ setData }));
        initLayers(map);
        clearAll();
        expect(setData).toHaveBeenCalled();
        setData.mockClear();

        releaseLayers();
        clearAll();

        expect(setData).not.toHaveBeenCalled();
    });

    it("the next initLayers creates the sources on the map it is given", () => {
        const first = makeMockMaplibreMap();
        const second = makeMockMaplibreMap();
        initLayers(first);
        releaseLayers();
        initLayers(second);
        expect(second.addSource).toHaveBeenCalledTimes(SOURCES.length);
        expect(second.addLayer).toHaveBeenCalledTimes(LAYERS.length);
    });
});

// 🛑 On a pitched map the labels lay flat with the ground and shrank with distance: at the
// desktop, under the profile's tilt, a measure's length was a few unreadable pixels. They keep the
// measure's bearing, and face the screen.
describe("étiquettes des mesures — face à l'écran", () => {
    it("the label layer faces the viewport whatever the pitch", () => {
        const map = makeMockMaplibreMap();
        const addLayer = vi.spyOn(map, "addLayer");
        initLayers(map);
        const spec = addLayer.mock.calls
            .map(([l]) => l as { id: string; layout?: Record<string, unknown> })
            .find((l) => l.id === "gl-measure-labels-layer");
        expect(spec?.layout?.["text-pitch-alignment"]).toBe("viewport");
        expect(spec?.layout?.["text-rotation-alignment"]).toBe("map");
    });
});

describe("measure — la police des étiquettes est celle que sert le fond", () => {
    /** The `text-font` the label layer was created with. */
    function labelFont(map: ReturnType<typeof makeMockMaplibreMap>): unknown {
        const calls = (map.addLayer as ReturnType<typeof vi.fn>).mock.calls as Array<
            [{ id: string; layout?: Record<string, unknown> }]
        >;
        return calls.find(([spec]) => spec.id === "gl-measure-labels-layer")?.[0].layout?.[
            "text-font"
        ];
    }

    it("🔴 la couche d'étiquettes demande la pile du premier calque de texte du style", () => {
        const map = makeMockMaplibreMap();
        map.getStyle = () => ({
            layers: [
                { type: "line" },
                { type: "symbol", layout: { "text-font": ["step", ["zoom"], "a", 4, "b"] } },
                { type: "symbol", layout: { "text-font": ["Source Sans Pro Regular"] } },
            ],
        });

        initLayers(map);

        expect(labelFont(map)).toEqual(["Source Sans Pro Regular"]);
        releaseLayers();
    });

    it("un style sans texte, ou illisible : une pile est fixée quand même, jamais celle du moteur", () => {
        const bare = makeMockMaplibreMap();
        bare.getStyle = () => ({ layers: [{ type: "raster" }] });
        initLayers(bare);
        expect(labelFont(bare)).toEqual(["Noto Sans Regular"]);
        releaseLayers();

        const broken = makeMockMaplibreMap();
        broken.getStyle = () => {
            throw new Error("Style is not done loading");
        };
        initLayers(broken);
        expect(labelFont(broken)).toEqual(["Noto Sans Regular"]);
        releaseLayers();
    });

    it("🔴 au changement de fond, la police est relue dans le style entrant — plus après le démontage", () => {
        const map = makeMockMaplibreMap();
        map.getStyle = () => ({ layers: [{ type: "symbol", layout: { "text-font": ["A"] } }] });
        initLayers(map);

        map.getStyle = () => ({ layers: [{ type: "symbol", layout: { "text-font": ["B"] } }] });
        document.dispatchEvent(new CustomEvent("geoleaf:basemap:change", { detail: { key: "x" } }));
        expect(map.setLayoutProperty).toHaveBeenCalledWith("gl-measure-labels-layer", "text-font", [
            "B",
        ]);

        releaseLayers();
        (map.setLayoutProperty as ReturnType<typeof vi.fn>).mockClear();
        document.dispatchEvent(new CustomEvent("geoleaf:basemap:change", { detail: { key: "y" } }));
        expect(map.setLayoutProperty).not.toHaveBeenCalled();
    });
});
