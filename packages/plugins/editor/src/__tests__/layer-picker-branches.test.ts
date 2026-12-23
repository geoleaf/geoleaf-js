/*!
 * Tests — `selection/layer-picker.ts`, branch coverage.
 *
 * The file sat at ~59% branches: `selection.test.ts` covers the wiring
 * (`initLayerPicker` / `destroyLayerPicker`) but none of the PATHS of
 * `_handleClick` and `_handleMove` — non-select tool, unsupported geometry,
 * ignored Terra Draw feature, feature rejected by the adapter, hover in/out,
 * raw vs prefixed id resolution. We replay these handlers by capturing them
 * on a fake map.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("terra-draw", () => ({
    TerraDraw: vi.fn(),
    TerraDrawPointMode: vi.fn(),
    TerraDrawLineStringMode: vi.fn(),
    TerraDrawPolygonMode: vi.fn(),
    TerraDrawSelectMode: vi.fn(),
}));
vi.mock("terra-draw-maplibre-gl-adapter", () => ({ TerraDrawMapLibreGLAdapter: vi.fn() }));

// The host surface the picker now reads to recover the SOURCE geometry. Declared through
// `vi.hoisted` because the factory below closes over it and `vi.mock` is hoisted above the
// imports. ⚠️ The double REPRODUCES the real constraint: `Layers.getFeatureById` THROWS for a
// layer declared in the profile but never loaded — what the core does, and the reason
// `poi-snap.ts` guards its own read. A more permissive double would let through exactly what
// a browser sees on the first click.
const _host = vi.hoisted(
    () =>
        ({}) as {
            Layers?: { getFeatureById?(layerId: string, id: string | number): unknown };
            UI?: { notify?: { error?(message: string): void } };
        }
);

// Whether another plugin's tool holds exclusive mode, as the host-runtime seam reports it from
// the adapter driving the map.
const _exclusive = vi.hoisted(() => ({ held: false }));

vi.mock("@geoleaf/host-runtime", () => ({
    getGeoLeaf: () => _host,
    isExclusiveMode: () => _exclusive.held,
    coreConfigGet: () => undefined,
    Log: { debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// Control of the editable layers — the picker reads them via getEditableLayers().
vi.mock("../config.js", async (importActual) => ({
    ...(await importActual()),
    getEditableLayers: vi.fn(() => [{ id: "roads" }]),
}));

import { initLayerPicker, destroyLayerPicker } from "../selection/layer-picker.js";
import { getSelection, clearSelection } from "../selection/selection-state.js";
import type { TerraDrawAdapterInstance } from "../drawing/terra-draw-adapter.js";
import type { EditorTool } from "../types.js";

function adapter(over: Partial<TerraDrawAdapterInstance> = {}): TerraDrawAdapterInstance {
    return {
        getActiveTool: vi.fn((): EditorTool | null => "select"),
        addFeature: vi.fn(() => "td-new"),
        selectFeature: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        setMode: vi.fn(),
        destroy: vi.fn(),
        ...over,
    } as unknown as TerraDrawAdapterInstance;
}

/** Fake map that CAPTURES the `on(type, fn)` handlers to replay them. */
function mapCapture(features: unknown[] = []) {
    const canvas = document.createElement("canvas");
    const h: Record<string, (e: unknown) => void> = {};
    const map = {
        getCanvas: () => canvas,
        on: vi.fn((type: string, fn: (e: unknown) => void) => (h[type] = fn)),
        off: vi.fn(),
        queryRenderedFeatures: vi.fn(() => features),
        _canvas: canvas,
        click: (pt = { x: 1, y: 2 }) => h.click({ point: pt }),
        move: (pt = { x: 1, y: 2 }) => h.mousemove({ point: pt }),
        _h: h,
    };
    return map;
}

function feat(over: Record<string, unknown> = {}) {
    return {
        layer: { id: "gl-roads-fill" },
        geometry: { type: "Point", coordinates: [2.352, 48.857] },
        id: "f1",
        properties: { name: "x" },
        ...over,
    };
}

beforeEach(() => {
    clearSelection();
    delete _host.Layers;
    delete _host.UI;
});
afterEach(() => destroyLayerPicker());

describe("_handleClick — les gardes", () => {
    it("ignore le clic quand l'outil actif n'est pas `select`", () => {
        const a = adapter({ getActiveTool: vi.fn((): EditorTool | null => "point") });
        const map = mapCapture([feat()]);
        initLayerPicker(a, map as never);
        map.click();
        expect(a.addFeature).not.toHaveBeenCalled();
    });

    it("ne fait rien après destroy — la carte est nulle (`if (!map) return`)", () => {
        const a = adapter();
        const map = mapCapture([feat()]);
        initLayerPicker(a, map as never);
        const fire = map._h.click;
        destroyLayerPicker();
        expect(() => fire({ point: { x: 1, y: 2 } })).not.toThrow();
        expect(a.addFeature).not.toHaveBeenCalled();
    });

    it("ignore une feature d'une couche Terra Draw (préfixe `td-`)", () => {
        const a = adapter();
        const map = mapCapture([feat({ layer: { id: "td-abc" } })]);
        initLayerPicker(a, map as never);
        map.click();
        expect(a.addFeature).not.toHaveBeenCalled();
    });

    it("ignore une feature d'une couche non éditable", () => {
        const a = adapter();
        const map = mapCapture([feat({ layer: { id: "gl-rivers-fill" } })]);
        initLayerPicker(a, map as never);
        map.click();
        expect(a.addFeature).not.toHaveBeenCalled();
    });

    it("ignore une géométrie non supportée (MultiPolygon) — `if (!modeName) return`", () => {
        const a = adapter();
        const map = mapCapture([feat({ geometry: { type: "MultiPolygon", coordinates: [] } })]);
        initLayerPicker(a, map as never);
        map.click();
        expect(a.addFeature).not.toHaveBeenCalled();
    });

    it("abandonne quand l'adaptateur rejette la feature (`addFeature` → null)", () => {
        const a = adapter({ addFeature: vi.fn(() => null) });
        const map = mapCapture([feat()]);
        initLayerPicker(a, map as never);
        map.click();
        expect(a.selectFeature).not.toHaveBeenCalled();
        expect(getSelection()).toBeNull();
    });
});

describe("_handleClick — le chemin nominal", () => {
    it("charge la feature, mémorise la sélection, notifie le hook et la sélectionne", () => {
        const a = adapter();
        const onHostFeatureSelected = vi.fn();
        const map = mapCapture([feat()]);
        initLayerPicker(a, map as never, { onHostFeatureSelected });
        map.click();

        expect(a.addFeature).toHaveBeenCalledTimes(1);
        expect(a.selectFeature).toHaveBeenCalledWith("td-new");
        expect(onHostFeatureSelected).toHaveBeenCalledWith("roads", "f1");
        const snap = getSelection();
        expect(snap).toMatchObject({ terradrawId: "td-new", featureId: "f1", layerId: "roads" });
        // the coordinates were rounded to 9 decimal places
        expect(
            (a.addFeature as ReturnType<typeof vi.fn>).mock.calls[0][0].geometry.coordinates
        ).toEqual([2.352, 48.857]);
    });

    // 🛑 REQUALIFIED TWICE. It first read "une feature sans id donne un featureId vide" on a
    // fixture carrying neither `id` nor `properties.id`, and stayed green whichever of the two
    // the picker read. It then held that such a feature was LOADED with an empty identity —
    // which is the silent edit: dragged, reshaped, deselected, and nothing written. What must
    // hold is that it is refused at the click, in words, and that nothing is loaded.
    it("une feature sans AUCUNE identité est refusée au clic, et dite", () => {
        const error = vi.fn();
        _host.UI = { notify: { error } };
        const a = adapter();
        const onHostFeatureSelected = vi.fn();
        const map = mapCapture([feat({ id: undefined })]);
        initLayerPicker(a, map as never, { onHostFeatureSelected });
        map.click();
        expect(error).toHaveBeenCalledTimes(1);
        expect(error).toHaveBeenCalledWith(expect.stringMatching(/noFeatureId|identif|Kennung/i));
        expect(a.addFeature).not.toHaveBeenCalled();
        expect(a.selectFeature).not.toHaveBeenCalled();
        expect(onHostFeatureSelected).not.toHaveBeenCalled();
        expect(getSelection()).toBeNull();
    });

    // Witness of the refusal above: the same click on the same layer, with an identity, loads
    // the feature and says nothing.
    it("et la même feature AVEC une identité est chargée sans un mot", () => {
        const error = vi.fn();
        _host.UI = { notify: { error } };
        const a = adapter();
        const map = mapCapture([feat()]);
        initLayerPicker(a, map as never);
        map.click();
        expect(error).not.toHaveBeenCalled();
        expect(a.addFeature).toHaveBeenCalledTimes(1);
        expect(getSelection()?.featureId).toBe("f1");
    });

    // The whole point of the fix: while the core set `promoteId` on POINT sources only
    // (`maplibre-layer-builders.ts`), a line or polygon layer got no top-level `id` from MapLibre
    // at all — and every downstream gate is guarded on `featureId`. The core now promotes `id` on
    // every layer source; this case keeps the picker's own fallback proven on its own.
    it("résout l'identifiant depuis `properties.id` quand la feature n'a pas d'`id` de premier niveau", () => {
        const a = adapter();
        const onHostFeatureSelected = vi.fn();
        const map = mapCapture([
            feat({
                id: undefined,
                geometry: {
                    type: "LineString",
                    coordinates: [
                        [1, 2],
                        [3, 4],
                    ],
                },
                properties: { id: "cable-7", name: "x" },
            }),
        ]);
        initLayerPicker(a, map as never, { onHostFeatureSelected });
        map.click();
        expect(getSelection()?.featureId).toBe("cable-7");
        expect(onHostFeatureSelected).toHaveBeenCalledWith("roads", "cable-7");
    });

    it("préfère l'`id` de premier niveau quand les deux sont présents", () => {
        const a = adapter();
        const map = mapCapture([feat({ id: "top", properties: { id: "prop" } })]);
        initLayerPicker(a, map as never);
        map.click();
        expect(getSelection()?.featureId).toBe("top");
    });

    it("résout aussi une couche éditable à id BRUT (sans préfixe `gl-`)", () => {
        const a = adapter();
        const map = mapCapture([feat({ layer: { id: "roads" } })]);
        initLayerPicker(a, map as never);
        map.click();
        expect(getSelection()?.layerId).toBe("roads");
    });

    it("charge une LineString (arrondi récursif des coordonnées imbriquées)", () => {
        const a = adapter();
        const map = mapCapture([
            feat({
                geometry: {
                    type: "LineString",
                    coordinates: [
                        [1.123456789012, 2],
                        [3, 4],
                    ],
                },
            }),
        ]);
        initLayerPicker(a, map as never);
        map.click();
        const coords = (a.addFeature as ReturnType<typeof vi.fn>).mock.calls[0][0].geometry
            .coordinates;
        expect(coords[0][0]).toBe(1.123456789); // arrondi à 9 décimales
    });
});

describe("_handleClick — la géométrie chargée dans Terra Draw", () => {
    /** A tile-clipped line: what `queryRenderedFeatures` hands back. */
    const TILE = {
        type: "LineString",
        coordinates: [
            [3, 3],
            [4, 4],
        ],
    };
    /** The same line in the source: what the profile actually carries. */
    const SOURCE = {
        type: "LineString",
        coordinates: [
            [1, 1],
            [2, 2],
            [3, 3],
            [4, 4],
            [5, 5],
        ],
    };

    function lineHit() {
        return feat({ id: undefined, geometry: TILE, properties: { id: "cable-7" } });
    }
    function geomOf(a: TerraDrawAdapterInstance) {
        return (a.addFeature as ReturnType<typeof vi.fn>).mock.calls[0][0].geometry;
    }

    // `queryRenderedFeatures` returns the geometry MapLibre RASTERISED, clipped to about
    // 1.5 tile. Editing that copy and saving it truncates the feature in the store — silently,
    // because the shape that comes back looks perfectly valid.
    it("charge la géométrie SOURCE, pas celle de la tuile", () => {
        const a = adapter();
        _host.Layers = { getFeatureById: vi.fn(() => ({ geometry: SOURCE })) };
        const map = mapCapture([lineHit()]);
        initLayerPicker(a, map as never);
        map.click();

        expect(_host.Layers.getFeatureById).toHaveBeenCalledWith("roads", "cable-7");
        expect(geomOf(a).coordinates).toEqual(SOURCE.coordinates);
        expect(getSelection()?.originalGeom).toMatchObject({ coordinates: SOURCE.coordinates });
    });

    // A vector-tile layer keeps `features: []` in the core, so the source is unreachable by
    // construction. The tile copy is then the only thing there is — the repli must stay.
    it("retombe sur la géométrie de tuile quand la source ne rend rien (couche VT, non chargée)", () => {
        const a = adapter();
        _host.Layers = { getFeatureById: vi.fn(() => null) };
        const map = mapCapture([lineHit()]);
        initLayerPicker(a, map as never);
        map.click();
        expect(geomOf(a).coordinates).toEqual(TILE.coordinates);
    });

    it("retombe sur la géométrie de tuile quand la lecture JETTE (couche déclarée jamais chargée)", () => {
        const a = adapter();
        _host.Layers = {
            getFeatureById: vi.fn(() => {
                throw new Error("layer not loaded");
            }),
        };
        const map = mapCapture([lineHit()]);
        initLayerPicker(a, map as never);
        map.click();
        expect(geomOf(a).coordinates).toEqual(TILE.coordinates);
    });

    // Without an identity there is nothing to look the source up BY — which is why the
    // geometry fix depends on the identifier fix and not the other way round.
    it("ne consulte même pas la source quand aucune identité n'est résolue", () => {
        const a = adapter();
        _host.Layers = { getFeatureById: vi.fn(() => ({ geometry: SOURCE })) };
        const map = mapCapture([feat({ id: undefined, geometry: TILE })]);
        initLayerPicker(a, map as never);
        map.click();
        expect(_host.Layers.getFeatureById).not.toHaveBeenCalled();
        // …and nothing is loaded at all: the click is refused before any geometry is chosen.
        expect(a.addFeature).not.toHaveBeenCalled();
    });

    it("arrondit AUSSI la géométrie source — Terra Draw refuse une précision excessive", () => {
        const a = adapter();
        _host.Layers = {
            getFeatureById: vi.fn(() => ({
                geometry: {
                    type: "LineString",
                    coordinates: [
                        [1.1234567891234, 2],
                        [3, 4],
                    ],
                },
            })),
        };
        const map = mapCapture([lineHit()]);
        initLayerPicker(a, map as never);
        map.click();
        expect(geomOf(a).coordinates[0][0]).toBe(1.123456789);
    });
});

describe("_handleMove — le curseur", () => {
    it("passe le curseur en pointeur au survol d'une couche éditable", () => {
        const a = adapter({ getActiveTool: vi.fn((): EditorTool | null => null) });
        const map = mapCapture([feat()]);
        initLayerPicker(a, map as never);
        map.move();
        expect(map._canvas.style.cursor).toBe("pointer");
    });

    it("remet le curseur par défaut hors d'une couche éditable", () => {
        const a = adapter({ getActiveTool: vi.fn((): EditorTool | null => null) });
        const map = mapCapture([feat({ layer: { id: "gl-rivers-fill" } })]);
        initLayerPicker(a, map as never);
        map.move();
        expect(map._canvas.style.cursor).toBe("");
    });

    it("ne touche pas au curseur quand un outil de dessin est armé", () => {
        const a = adapter({ getActiveTool: vi.fn((): EditorTool | null => "point") });
        const map = mapCapture([feat()]);
        initLayerPicker(a, map as never);
        map._canvas.style.cursor = "crosshair";
        map.move();
        expect(map._canvas.style.cursor).toBe("crosshair");
    });

    // The guard above only saw the editor's OWN Terra Draw tools. A tool from
    // another plugin (measure, proximity search) holds exclusive mode on the adapter,
    // and had its crosshair overwritten on every mousemove.
    it("🔴 ne touche pas au curseur quand un AUTRE plugin a pris la main (mode exclusif)", () => {
        const a = adapter({ getActiveTool: vi.fn((): EditorTool | null => null) });
        const map = mapCapture([feat()]);
        initLayerPicker(a, map as never);
        _exclusive.held = true;
        try {
            map._canvas.style.cursor = "crosshair";
            map.move();
            expect(map._canvas.style.cursor).toBe("crosshair");
        } finally {
            _exclusive.held = false;
        }
    });

    it("une feature Terra Draw ne compte pas comme survol éditable", () => {
        const a = adapter({ getActiveTool: vi.fn((): EditorTool | null => "select") });
        const map = mapCapture([feat({ layer: { id: "td-abc" } })]);
        initLayerPicker(a, map as never);
        map.move();
        expect(map._canvas.style.cursor).toBe("");
    });

    it("ne fait rien après destroy (`if (!map) return`)", () => {
        const a = adapter();
        const map = mapCapture([feat()]);
        initLayerPicker(a, map as never);
        const fire = map._h.mousemove;
        destroyLayerPicker();
        expect(() => fire({ point: { x: 1, y: 2 } })).not.toThrow();
    });
});
