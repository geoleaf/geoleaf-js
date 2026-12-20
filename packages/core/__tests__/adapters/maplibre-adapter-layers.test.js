/**
 * Unit tests for MaplibreAdapter — layers.
 *
 * Layers, popups, sentinel, getLayerRegistry, markers, clusters, filtering.
 *
 * Extracted from maplibre-adapter.test.js to stay under 700 lines.
 *
 */

vi.mock("../../src/kernel/events/event-bus.js", () => ({
    dispatchGeoLeafEvent: vi.fn(),
}));

vi.mock("../../src/kernel/security/dom-security.js", () => ({
    DOMSecurity: {
        setSafeHTML: vi.fn((el, html) => {
            el.innerHTML = html;
        }),
        setTextContent: vi.fn((el, text) => {
            el.textContent = text;
        }),
    },
}));

// Mock canvas 2D context — jsdom does not implement getContext('2d').
// Required for setLayerStyle hatch tests that call registerHatchPattern → generateHatchImage.
const _mockHatchCtx = {
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    rotate: vi.fn(),
    translate: vi.fn(),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(16), width: 4, height: 4 })),
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    globalAlpha: 1,
    lineCap: "butt",
};
HTMLCanvasElement.prototype.getContext = vi.fn(() => _mockHatchCtx);

import { MaplibreAdapter } from "../../src/adapters/maplibre/maplibre-adapter.js";
import { DOMSecurity } from "../../src/kernel/security/dom-security.js";

// ── Mock MapLibre GL ─────────────────────────────────────────────────────────

let mockMapInstance;

beforeEach(() => {
    const _sources = {};
    const _layers = {};
    // The style's drawing order, bottom first: `addLayer` inserts before `beforeId` when the
    // style holds it, on top otherwise, as the engine does.
    const _order = [];
    mockMapInstance = {
        getLayersOrder: vi.fn(() => [..._order]),
        on: vi.fn(),
        off: vi.fn(),
        once: vi.fn(),
        remove: vi.fn(),
        getCenter: vi.fn().mockReturnValue({ lat: 45, lng: -73 }),
        getZoom: vi.fn().mockReturnValue(10),
        getBounds: vi.fn().mockReturnValue({
            getSouthWest: () => ({ lat: 44, lng: -74 }),
            getNorthEast: () => ({ lat: 46, lng: -72 }),
        }),
        jumpTo: vi.fn(),
        easeTo: vi.fn(),
        flyTo: vi.fn(),
        fitBounds: vi.fn(),
        getContainer: vi.fn().mockReturnValue(document.createElement("div")),
        getCanvas: vi.fn().mockReturnValue({ style: { cursor: "" } }),
        project: vi.fn().mockReturnValue({ x: 100, y: 200 }),
        unproject: vi.fn().mockReturnValue({ lat: 45, lng: -73 }),
        resize: vi.fn(),
        addControl: vi.fn(),
        removeControl: vi.fn(),
        addSource: vi.fn((id, config) => {
            // `updateData` present for the same reason as in `__mocks__/maplibre-gl.cjs`:
            // omitting it silently routes every write through the full re-feed.
            _sources[id] = {
                id,
                ...config,
                setData: vi.fn(),
                updateData: vi.fn().mockResolvedValue(undefined),
            };
        }),
        removeSource: vi.fn((id) => {
            delete _sources[id];
        }),
        getSource: vi.fn((id) => _sources[id] || null),
        addLayer: vi.fn((layerDef, beforeId) => {
            _layers[layerDef.id] = layerDef;
            const at = beforeId === undefined ? -1 : _order.indexOf(beforeId);
            if (at === -1) _order.push(layerDef.id);
            else _order.splice(at, 0, layerDef.id);
        }),
        removeLayer: vi.fn((id) => {
            delete _layers[id];
            if (_order.includes(id)) _order.splice(_order.indexOf(id), 1);
        }),
        // A bare spy: it keeps no order. What a move DOES to the stack is proven on an ordered
        // map in `maplibre-layer-order.test.ts`; here it only says whether the engine was asked.
        moveLayer: vi.fn(),
        getLayer: vi.fn((id) => _layers[id] || null),
        setLayoutProperty: vi.fn(),
        setPaintProperty: vi.fn(),
        // Keeps what it is given, as the engine does: `getFilter` reads it back.
        setFilter: vi.fn((id, filter) => {
            if (_layers[id]) _layers[id].filter = filter;
        }),
        getFilter: vi.fn((id) => _layers[id]?.filter ?? null),
        addImage: vi.fn(),
        removeImage: vi.fn(),
        hasImage: vi.fn().mockReturnValue(false),
        loaded: vi.fn().mockReturnValue(true),
        isStyleLoaded: vi.fn().mockReturnValue(true),
    };

    const mockMarkerInstance = {
        setLngLat: vi.fn().mockReturnThis(),
        addTo: vi.fn().mockReturnThis(),
        remove: vi.fn().mockReturnThis(),
        getElement: vi.fn(() => document.createElement("div")),
    };

    const mockPopupInstance = {
        setHTML: vi.fn().mockReturnThis(),
        setDOMContent: vi.fn().mockReturnThis(),
        setLngLat: vi.fn().mockReturnThis(),
        addTo: vi.fn().mockReturnThis(),
        remove: vi.fn().mockReturnThis(),
        once: vi.fn(),
        on: vi.fn(),
    };

    globalThis.maplibregl = {
        // Vitest 4: mocks invoked with `new` cannot use mockReturnValue nor an arrow
        // mockImplementation. Use a class whose constructor returns the fake instance
        // (the adapter calls `new maplibregl.Map/Marker/Popup(...)`).
        Map: vi.fn().mockImplementation(
            class {
                constructor() {
                    return mockMapInstance;
                }
            }
        ),
        Marker: vi.fn().mockImplementation(
            class {
                constructor() {
                    return mockMarkerInstance;
                }
            }
        ),
        Popup: vi.fn().mockImplementation(
            class {
                constructor() {
                    return mockPopupInstance;
                }
            }
        ),
    };
});

afterEach(() => {
    delete globalThis.maplibregl;
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function createInitedAdapter() {
    const adapter = new MaplibreAdapter();
    adapter.init({ container: "map", center: { lat: 45, lng: -73 }, zoom: 12 });
    return adapter;
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe("MaplibreAdapter — Layers", () => {
    describe("addGeoJSONLayer", () => {
        let adapter;
        beforeEach(() => {
            adapter = createInitedAdapter();
        });

        it("adds source and sub-layers for polygon data", () => {
            const data = {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Polygon" } }],
            };
            adapter.addGeoJSONLayer("parks", data, { fillColor: "#0f0" });

            expect(mockMapInstance.addSource).toHaveBeenCalledWith(
                "gl-src-parks",
                expect.objectContaining({ type: "geojson", data })
            );
            expect(mockMapInstance.addLayer).toHaveBeenCalledWith(
                expect.objectContaining({ id: "gl-parks-fill", type: "fill" }),
                expect.anything()
            );
            expect(mockMapInstance.addLayer).toHaveBeenCalledWith(
                expect.objectContaining({ id: "gl-parks-line", type: "line" }),
                expect.anything()
            );
        });

        // 🔴 Seen red on the adapter that read no `attribution` option: the contract declared it
        // and its TSDoc promised it in the attribution control, and the source never carried it.
        it("🔴 pose le crédit déclaré d'une couche sur sa source, nettoyé", () => {
            const data = { type: "FeatureCollection", features: [{ geometry: { type: "Point" } }] };
            adapter.addGeoJSONLayer("sites", data, {
                attribution:
                    '© <a href="https://example.org/">Source</a><img src=x onerror="alert(1)">',
            });
            const config = mockMapInstance.addSource.mock.calls.find(
                ([id]) => id === "gl-src-sites"
            )?.[1];
            expect(config?.attribution).toContain('href="https://example.org/"');
            expect(config?.attribution).not.toMatch(/<img|onerror/);
        });

        it("ne pose aucun crédit sur la source d'une couche qui n'en déclare pas", () => {
            const data = { type: "FeatureCollection", features: [{ geometry: { type: "Point" } }] };
            adapter.addGeoJSONLayer("plain", data, {});
            const config = mockMapInstance.addSource.mock.calls.find(
                ([id]) => id === "gl-src-plain"
            )?.[1];
            expect(config).toBeDefined();
            expect("attribution" in config).toBe(false);
        });

        // 🛑 The sub-layer set is frozen at creation. A layer served EMPTY and declaring
        // `geometry: "polyline"` — the spelling most profiles use — brought nothing to it:
        // only `geometryType` was read, so its lines had no sub-layer to be drawn by.
        it.each(["geometry", "geometryType"])(
            "builds the declared family's sub-layer when the layer declares `%s`",
            (key) => {
                adapter.addGeoJSONLayer(
                    "tracks",
                    { type: "FeatureCollection", features: [{ geometry: { type: "Point" } }] },
                    { [key]: "polyline" }
                );
                expect(mockMapInstance.addLayer).toHaveBeenCalledWith(
                    expect.objectContaining({ id: "gl-tracks-line", type: "line" }),
                    expect.anything()
                );
                expect(mockMapInstance.addLayer).toHaveBeenCalledWith(
                    expect.objectContaining({ id: "gl-tracks-circle", type: "circle" }),
                    expect.anything()
                );
            }
        );

        it("adds circle sub-layer for Point data", () => {
            const data = {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Point" } }],
            };
            adapter.addGeoJSONLayer("points", data);
            expect(mockMapInstance.addLayer).toHaveBeenCalledWith(
                expect.objectContaining({ id: "gl-points-circle", type: "circle" }),
                expect.anything()
            );
        });

        it("throws on duplicate layer id", () => {
            const data = { type: "FeatureCollection", features: [] };
            adapter.addGeoJSONLayer("dup", data);
            expect(() => adapter.addGeoJSONLayer("dup", data)).toThrow(
                'layer "dup" already exists'
            );
        });

        it("creates sentinel layer on first call", () => {
            adapter.addGeoJSONLayer("first", { type: "FeatureCollection", features: [] });
            expect(mockMapInstance.addLayer).toHaveBeenCalledWith(
                expect.objectContaining({ id: "gl-sentinel-poi", type: "background" })
            );
        });

        it("adds hidden layers when visible is false", () => {
            const data = {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Point" } }],
            };
            adapter.addGeoJSONLayer("hidden", data, { visible: false });
            const circleCall = mockMapInstance.addLayer.mock.calls.find(
                (c) => c[0].id === "gl-hidden-circle"
            );
            expect(circleCall[0].layout).toEqual(expect.objectContaining({ visibility: "none" }));
        });
    });

    describe("removeLayer", () => {
        let adapter;
        beforeEach(() => {
            adapter = createInitedAdapter();
        });

        it("removes all sub-layers and source", () => {
            const data = {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Point" } }],
            };
            adapter.addGeoJSONLayer("toremove", data);
            adapter.removeLayer("toremove");
            expect(mockMapInstance.removeLayer).toHaveBeenCalledWith("gl-toremove-circle");
            expect(mockMapInstance.removeSource).toHaveBeenCalledWith("gl-src-toremove");
        });

        it("does nothing for unknown layer id", () => {
            adapter.removeLayer("nonexistent");
            expect(mockMapInstance.removeLayer).not.toHaveBeenCalled();
        });
    });

    describe("hasLayer", () => {
        it("returns true for registered layer", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("test", { type: "FeatureCollection", features: [] });
            expect(adapter.hasLayer("test")).toBe(true);
        });

        it("returns false for unknown layer", () => {
            expect(createInitedAdapter().hasLayer("unknown")).toBe(false);
        });
    });

    describe("showLayer / hideLayer", () => {
        let adapter;
        beforeEach(() => {
            adapter = createInitedAdapter();
            const data = {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Point" } }],
            };
            adapter.addGeoJSONLayer("toggle", data);
        });

        it("hideLayer sets visibility to none", () => {
            adapter.hideLayer("toggle");
            expect(mockMapInstance.setLayoutProperty).toHaveBeenCalledWith(
                "gl-toggle-circle",
                "visibility",
                "none"
            );
        });

        it("showLayer sets visibility to visible", () => {
            adapter.hideLayer("toggle");
            mockMapInstance.setLayoutProperty.mockClear();
            adapter.showLayer("toggle");
            expect(mockMapInstance.setLayoutProperty).toHaveBeenCalledWith(
                "gl-toggle-circle",
                "visibility",
                "visible"
            );
        });
    });

    describe("updateLayerData", () => {
        it("replaces source data via setData", () => {
            const adapter = createInitedAdapter();
            const data = {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Point" } }],
            };
            adapter.addGeoJSONLayer("live", data);
            const newData = { type: "FeatureCollection", features: [{}, {}] };
            adapter.updateLayerData("live", newData);
            expect(mockMapInstance.getSource("gl-src-live").setData).toHaveBeenCalledWith(newData);
        });

        it("does nothing for unknown layer id", () => {
            createInitedAdapter().updateLayerData("nonexistent", {});
        });
    });

    // 🛑 A LAYER'S SUB-LAYERS WERE DECIDED ONCE, FROM ITS FIRST BATCH. A layer created with
    // points had nothing to draw a polygon with: written later, the polygon was stored and
    // never drawn. The set is now COMPLETED when a write shows a family the layer lacks.
    describe("une écriture complète les sous-couches de la famille qui manque", () => {
        const fc = (...types) => ({
            type: "FeatureCollection",
            features: types.map((type) => ({ type: "Feature", geometry: { type } })),
        });
        const subs = (adapter, id) => adapter.getLayerRegistry().getSubLayerIds(id);
        /** The layer's sub-layers as the engine draws them, bottom first. */
        const drawn = (id) =>
            mockMapInstance.getLayersOrder().filter((layerId) => layerId.startsWith(`gl-${id}-`));

        it("née avec des points, elle reçoit un polygone : fond et contour sont ajoutés", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("L", fc("Point"));
            expect(subs(adapter, "L")).toEqual(["gl-L-circle"]);
            adapter.updateLayerData("L", fc("Point", "Polygon"));
            // Drawn BELOW the points, as a creation would have stacked them — and the
            // registry lists them in that order: its first id is the bottom of the layer.
            expect(drawn("L")).toEqual(["gl-L-fill", "gl-L-line", "gl-L-circle"]);
            expect(subs(adapter, "L")).toEqual(["gl-L-fill", "gl-L-line", "gl-L-circle"]);
        });

        it("née avec des lignes, elle reçoit un polygone : le fond seul, pas une seconde ligne", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("L", fc("LineString"));
            const before = mockMapInstance.addLayer.mock.calls.length;
            adapter.updateLayerData("L", fc("Polygon"));
            const added = mockMapInstance.addLayer.mock.calls.slice(before).map((c) => c[0].id);
            expect(added).toEqual(["gl-L-fill"]);
            expect(drawn("L")).toEqual(["gl-L-fill", "gl-L-line"]);
        });

        it("née avec des polygones, elle reçoit un point : le cercle au-dessus de sa pile", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("L", fc("Polygon"));
            adapter.addGeoJSONLayer("ABOVE", fc("Polygon"), { zIndex: 5 });
            adapter.updateLayerData("L", fc("Polygon", "Point"));
            // Above its own stack, and still below the layer ranked above it.
            // The two layers' own sub-layers — the style also holds the POI sentinel, on top.
            const own = (layerId) => /^gl-(L|ABOVE)-/.test(layerId);
            expect(mockMapInstance.getLayersOrder().filter(own)).toEqual([
                "gl-L-fill",
                "gl-L-line",
                "gl-L-circle",
                "gl-ABOVE-fill",
                "gl-ABOVE-line",
            ]);
        });

        it("la sous-couche ajoutée porte sa garde de géométrie", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("L", fc("Point"));
            adapter.updateLayerData("L", fc("Polygon"));
            expect(mockMapInstance.getFilter("gl-L-fill")).toEqual([
                "match",
                ["geometry-type"],
                ["Polygon", "MultiPolygon"],
                true,
                false,
            ]);
        });

        it("elle naît masquée quand la couche l'est", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("L", fc("Point"));
            adapter.hideLayer("L");
            adapter.updateLayerData("L", fc("Polygon"));
            const fill = mockMapInstance.addLayer.mock.calls.find((c) => c[0].id === "gl-L-fill");
            expect(fill[0].layout.visibility).toBe("none");
        });

        it("elle reçoit le filtre que la couche porte, composé avec sa garde", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("L", fc("Point"));
            const panel = ["in", ["get", "id"], ["literal", ["a"]]];
            adapter.setLayerFilter("L", panel);
            adapter.updateLayerData("L", fc("Polygon"));
            expect(mockMapInstance.getFilter("gl-L-fill")).toEqual([
                "all",
                ["match", ["geometry-type"], ["Polygon", "MultiPolygon"], true, false],
                panel,
            ]);
            // And clearing the filter later gives the guard back, not `null`.
            adapter.setLayerFilter("L", null);
            expect(mockMapInstance.getFilter("gl-L-fill")).toEqual([
                "match",
                ["geometry-type"],
                ["Polygon", "MultiPolygon"],
                true,
                false,
            ]);
        });

        it("elle est repeinte avec le style posé depuis la création", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("L", fc("Point"), { fillColor: "#111111" });
            adapter.setLayerStyle("L", { fillColor: "#ff0000" });
            mockMapInstance.setPaintProperty.mockClear();
            adapter.updateLayerData("L", fc("Polygon"));
            expect(mockMapInstance.setPaintProperty).toHaveBeenCalledWith(
                "gl-L-fill",
                "fill-color",
                "#ff0000"
            );
        });

        it("un diff qui AJOUTE une géométrie neuve complète la couche aussi", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("L", fc("Point"), { promoteId: "id" });
            mockMapInstance.getSource("gl-src-L").updateData = vi.fn(() => Promise.resolve());
            adapter.applyDataDiff("L", {
                add: [
                    {
                        type: "Feature",
                        id: "p",
                        properties: { id: "p" },
                        geometry: { type: "LineString", coordinates: [] },
                    },
                ],
            });
            expect(drawn("L")).toEqual(["gl-L-line", "gl-L-circle"]);
        });

        it("une écriture qui ne montre rien de neuf n'ajoute rien", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("L", fc("Point"));
            const before = mockMapInstance.addLayer.mock.calls.length;
            adapter.updateLayerData("L", fc("Point", "MultiPoint"));
            adapter.updateLayerData("L", { type: "FeatureCollection", features: [] });
            // Features without a geometry show nothing either — not "all three families".
            adapter.updateLayerData("L", { type: "FeatureCollection", features: [{}, {}] });
            expect(mockMapInstance.addLayer.mock.calls.length).toBe(before);
        });

        it("une couche REGROUPÉE n'est pas complétée : sa source n'indexe que des points", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("L", fc("Point"), { cluster: true });
            const before = mockMapInstance.addLayer.mock.calls.length;
            adapter.updateLayerData("L", fc("Point", "Polygon"));
            expect(mockMapInstance.addLayer.mock.calls.length).toBe(before);
        });

        it("🛑 deux couches regroupées ajoutées du rang BAS au rang HAUT : chaque compteur reste sur tous les cercles", () => {
            // The count band sits under the sentinel; a higher-ranked layer added afterwards
            // anchored on the sentinel too and drew its circles over the earlier count.
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("A", fc("Point"), { cluster: true, zIndex: 1 });
            adapter.addGeoJSONLayer("B", fc("Point"), { cluster: true, zIndex: 2 });
            const order = mockMapInstance.getLayersOrder();
            const at = (id) => order.indexOf(id);
            const circles = ["gl-A-clusters", "gl-B-clusters"].map(at);
            const counts = ["gl-A-cluster-count", "gl-B-cluster-count"].map(at);
            expect(Math.min(...counts)).toBeGreaterThan(Math.max(...circles));
            // And the rank still holds between the circles.
            expect(at("gl-B-clusters")).toBeGreaterThan(at("gl-A-clusters"));
        });

        it("une couche recréée sous le même id repart de ses propres options", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("L", fc("Point"));
            adapter.setLayerStyle("L", { fillColor: "#ff0000" });
            adapter.removeLayer("L");
            adapter.addGeoJSONLayer("L", fc("Point"), { fillColor: "#00ff00" });
            mockMapInstance.setPaintProperty.mockClear();
            adapter.updateLayerData("L", fc("Polygon"));
            expect(mockMapInstance.setPaintProperty).not.toHaveBeenCalledWith(
                "gl-L-fill",
                "fill-color",
                "#ff0000"
            );
        });
    });

    describe("setLayerStyle", () => {
        it("updates paint properties on circle sub-layer", () => {
            const adapter = createInitedAdapter();
            const data = {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Point" } }],
            };
            adapter.addGeoJSONLayer("styled", data);
            adapter.setLayerStyle("styled", { fillColor: "#ff0000" });
            expect(mockMapInstance.setPaintProperty).toHaveBeenCalledWith(
                "gl-styled-circle",
                "circle-color",
                "#ff0000"
            );
        });

        it("does nothing for unknown layer id", () => {
            createInitedAdapter().setLayerStyle("nonexistent", { fillColor: "#000" });
            expect(mockMapInstance.setPaintProperty).not.toHaveBeenCalled();
        });
    });

    describe("setLayerFilter", () => {
        // The guard a point sub-layer carries — see `geometryGuard` in maplibre-primitives.
        const POINT_GUARD = ["match", ["geometry-type"], ["Point", "MultiPoint"], true, false];
        const LINE_GUARD = [
            "match",
            ["geometry-type"],
            ["LineString", "MultiLineString", "Polygon", "MultiPolygon"],
            true,
            false,
        ];

        it("composes the caller filter with the sub-layer geometry guard", () => {
            const adapter = createInitedAdapter();
            const data = {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Point" } }],
            };
            adapter.addGeoJSONLayer("filtered", data);
            const filter = ["==", ["get", "type"], "park"];
            adapter.setLayerFilter("filtered", filter);
            expect(mockMapInstance.setFilter).toHaveBeenCalledWith("gl-filtered-circle", [
                "all",
                POINT_GUARD,
                filter,
            ]);
        });

        // 🛑 One filter per OWNER (3.12.0). Hiding an edited feature wrote the layer's only
        // filter, and so replaced the panel's: every filtered-out feature came back, and
        // releasing the edit cleared the filter outright.
        it("composes two owners' filters, and clearing one leaves the other", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("own", {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Point" } }],
            });
            const panel = ["==", ["get", "type"], "park"];
            const hidden = ["!=", ["get", "id"], "7"];
            adapter.setLayerFilter("own", panel);
            adapter.setLayerFilter("own", hidden, "hidden");
            expect(mockMapInstance.setFilter).toHaveBeenLastCalledWith("gl-own-circle", [
                "all",
                POINT_GUARD,
                ["all", panel, hidden],
            ]);
            adapter.setLayerFilter("own", null, "hidden");
            expect(mockMapInstance.setFilter).toHaveBeenLastCalledWith("gl-own-circle", [
                "all",
                POINT_GUARD,
                panel,
            ]);
            adapter.setLayerFilter("own", null);
            expect(mockMapInstance.setFilter).toHaveBeenLastCalledWith(
                "gl-own-circle",
                POINT_GUARD
            );
        });

        // 🛑 Clearing must restore the GUARD, never `null`. A bare null would re-open the
        // defect for exactly as long as no filter is active.
        it("restores the guard alone when null is passed", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("f2", {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Point" } }],
            });
            adapter.setLayerFilter("f2", null);
            expect(mockMapInstance.setFilter).toHaveBeenCalledWith("gl-f2-circle", POINT_GUARD);
        });

        // 🛑 A clustered layer's sub-layers are BUILT with the cluster predicates: the
        // unclustered circle with `!point_count`, the bubbles and their count with
        // `point_count`. A caller's filter was substituted for them — every centroid drawn as
        // a point, every point as a bubble — and clearing it removed them for good.
        it("composes with a clustered layer's own predicates, and gives them back", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer(
                "grp",
                { type: "FeatureCollection", features: [{ geometry: { type: "Point" } }] },
                { cluster: true }
            );
            const subIds = adapter.getLayerRegistry().getSubLayerIds("grp");
            const built = new Map(subIds.map((s) => [s, mockMapInstance.getFilter(s)]));
            const withCluster = [...built.values()].filter((f) =>
                JSON.stringify(f).includes("point_count")
            );
            expect(withCluster).toHaveLength(3);

            const hidden = ["!=", ["get", "id"], "7"];
            adapter.setLayerFilter("grp", hidden, "hidden");
            for (const s of subIds) {
                expect(mockMapInstance.getFilter(s)).toEqual(["all", built.get(s), hidden]);
            }
            adapter.setLayerFilter("grp", null, "hidden");
            for (const s of subIds) expect(mockMapInstance.getFilter(s)).toEqual(built.get(s));
        });

        // 🛑 The built filters are read once and kept: a layer removed then created again under
        // the same id — clustered this time — must be read again, or its filter would compose
        // with the old circle's guard and draw the centroids as points once more.
        it("forgets a removed layer's built filters", () => {
            const adapter = createInitedAdapter();
            const pts = { type: "FeatureCollection", features: [{ geometry: { type: "Point" } }] };
            adapter.addGeoJSONLayer("again", pts);
            adapter.setLayerFilter("again", ["==", ["get", "type"], "park"]);
            adapter.removeLayer("again");
            adapter.addGeoJSONLayer("again", pts, { cluster: true });
            const built = mockMapInstance.getFilter("gl-again-circle");
            expect(JSON.stringify(built)).toContain("point_count");
            const hidden = ["!=", ["get", "id"], "7"];
            adapter.setLayerFilter("again", hidden, "hidden");
            expect(mockMapInstance.getFilter("gl-again-circle")).toEqual(["all", built, hidden]);
        });

        it("gives each sub-layer of a mixed layer its own guard", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("mixed", {
                type: "FeatureCollection",
                features: [{ geometry: { type: "LineString" } }, { geometry: { type: "Point" } }],
            });
            adapter.setLayerFilter("mixed", null);
            expect(mockMapInstance.setFilter).toHaveBeenCalledWith("gl-mixed-line", LINE_GUARD);
            expect(mockMapInstance.setFilter).toHaveBeenCalledWith("gl-mixed-circle", POINT_GUARD);
        });
    });

    // 🛑 The label layer is built over the layer's source, outside its sub-layers: the filter
    // never reached it, and a feature filtered out on the GPU path kept its label on the map.
    describe("followLayerFilter", () => {
        const TILT = ["<=", ["pitch"], 45];
        const pts = { type: "FeatureCollection", features: [{ geometry: { type: "Point" } }] };
        const addLabels = (id) =>
            mockMapInstance.addLayer({
                id: `gl-${id}-label-text`,
                type: "symbol",
                source: `gl-src-${id}`,
                filter: TILT,
            });

        it("draws the active filter at once, composed with the tilt bound", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("lab", pts);
            const panel = ["in", ["id"], ["literal", [1, 3]]];
            adapter.setLayerFilter("lab", panel);
            addLabels("lab");
            adapter.followLayerFilter("lab", "gl-lab-label-text");
            expect(mockMapInstance.getFilter("gl-lab-label-text")).toEqual(["all", TILT, panel]);
        });

        it("follows the later filters, and gives the tilt bound back when cleared", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("lab", pts);
            addLabels("lab");
            adapter.followLayerFilter("lab", "gl-lab-label-text");
            expect(mockMapInstance.getFilter("gl-lab-label-text")).toEqual(TILT);
            const panel = ["==", ["get", "type"], "park"];
            adapter.setLayerFilter("lab", panel);
            expect(mockMapInstance.getFilter("gl-lab-label-text")).toEqual(["all", TILT, panel]);
            adapter.setLayerFilter("lab", null);
            expect(mockMapInstance.getFilter("gl-lab-label-text")).toEqual(TILT);
        });

        it("reads the built filter again when the label layer is re-created", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("lab", pts);
            const panel = ["==", ["get", "type"], "park"];
            adapter.setLayerFilter("lab", panel);
            addLabels("lab");
            adapter.followLayerFilter("lab", "gl-lab-label-text");
            // The renderer removes and re-adds it on each render, with its own filter.
            mockMapInstance.removeLayer("gl-lab-label-text");
            const tilt30 = ["<=", ["pitch"], 30];
            mockMapInstance.addLayer({
                id: "gl-lab-label-text",
                type: "symbol",
                source: "gl-src-lab",
                filter: tilt30,
            });
            adapter.followLayerFilter("lab", "gl-lab-label-text");
            expect(mockMapInstance.getFilter("gl-lab-label-text")).toEqual(["all", tilt30, panel]);
        });
    });

    describe("getLayerRegistry", () => {
        it("returns the layer registry instance", () => {
            const registry = new MaplibreAdapter().getLayerRegistry();
            expect(typeof registry.has).toBe("function");
            expect(typeof registry.get).toBe("function");
        });

        it("reflects layers added via addGeoJSONLayer", () => {
            const adapter = createInitedAdapter();
            adapter.addGeoJSONLayer("tracked", { type: "FeatureCollection", features: [] });
            expect(adapter.getLayerRegistry().has("tracked")).toBe(true);
        });
    });
});

describe("MaplibreAdapter — Markers", () => {
    describe("createMarker", () => {
        let adapter;
        beforeEach(() => {
            adapter = createInitedAdapter();
        });

        it("creates a marker and adds it to the map", () => {
            adapter.createMarker("m1", { lat: 45, lng: -73 });
            expect(globalThis.maplibregl.Marker).toHaveBeenCalledTimes(1);
            const marker = globalThis.maplibregl.Marker.mock.results[0].value;
            expect(marker.setLngLat).toHaveBeenCalledWith([-73, 45]);
            expect(marker.addTo).toHaveBeenCalledWith(mockMapInstance);
        });

        it("updates position if marker id already exists", () => {
            adapter.createMarker("m2", { lat: 45, lng: -73 });
            const marker = globalThis.maplibregl.Marker.mock.results[0].value;
            adapter.createMarker("m2", { lat: 46, lng: -74 });
            expect(marker.setLngLat).toHaveBeenCalledWith([-74, 46]);
            expect(globalThis.maplibregl.Marker).toHaveBeenCalledTimes(1);
        });

        it("🛑 relays pitchAlignment at creation — a marker lies flat on a tilted map only so", () => {
            // The guidance's position marker must lie on the map when the camera tilts; MapLibre
            // decides it at creation, and this option was dropped on the way.
            adapter.createMarker(
                "m-pitch",
                { lat: 45, lng: -73 },
                { pitchAlignment: "map", rotationAlignment: "map" }
            );
            expect(globalThis.maplibregl.Marker).toHaveBeenCalledWith(
                expect.objectContaining({ pitchAlignment: "map", rotationAlignment: "map" })
            );
        });

        it("passes draggable option", () => {
            adapter.createMarker("m3", { lat: 45, lng: -73 }, { draggable: true });
            expect(globalThis.maplibregl.Marker).toHaveBeenCalledWith(
                expect.objectContaining({ draggable: true })
            );
        });

        it("passes icon SVG through DOMSecurity.setSafeHTML", () => {
            adapter.createMarker("m4", { lat: 45, lng: -73 }, { icon: "<svg><circle/></svg>" });
            expect(DOMSecurity.setSafeHTML).toHaveBeenCalled();
            expect(globalThis.maplibregl.Marker).toHaveBeenCalledWith(
                expect.objectContaining({ element: expect.any(HTMLElement) })
            );
        });

        it("sets iconSize dimensions on element", () => {
            adapter.createMarker(
                "m5",
                { lat: 45, lng: -73 },
                { icon: "<svg></svg>", iconSize: [24, 32] }
            );
            const opts = globalThis.maplibregl.Marker.mock.calls[0][0];
            expect(opts.element.style.width).toBe("24px");
            expect(opts.element.style.height).toBe("32px");
        });

        // This case pinned the defect — `offset: [12, 16]` on a centred icon: the user's position
        // stood 11 px right and below of where it was.
        it("puts the iconAnchor point of the icon on the position", () => {
            adapter.createMarker("m6", { lat: 45, lng: -73 }, { iconAnchor: [12, 16] });
            expect(globalThis.maplibregl.Marker).toHaveBeenCalledWith(
                expect.objectContaining({ anchor: "top-left", offset: [-12, -16] })
            );
        });
    });

    describe("removeMarker", () => {
        it("removes a known marker", () => {
            const adapter = createInitedAdapter();
            adapter.createMarker("rm1", { lat: 45, lng: -73 });
            adapter.removeMarker("rm1");
            expect(globalThis.maplibregl.Marker.mock.results[0].value.remove).toHaveBeenCalled();
        });

        it("does nothing for unknown marker id", () => {
            createInitedAdapter().removeMarker("nonexistent");
        });
    });

    describe("updateMarkerPosition", () => {
        it("updates lngLat on an existing marker", () => {
            const adapter = createInitedAdapter();
            adapter.createMarker("up1", { lat: 45, lng: -73 });
            adapter.updateMarkerPosition("up1", { lat: 46, lng: -74 });
            expect(
                globalThis.maplibregl.Marker.mock.results[0].value.setLngLat
            ).toHaveBeenCalledWith([-74, 46]);
        });

        it("does nothing for unknown marker id", () => {
            createInitedAdapter().updateMarkerPosition("nonexistent", { lat: 0, lng: 0 });
        });
    });
});

describe("MaplibreAdapter — Popups", () => {
    describe("createPopup", () => {
        it("creates popup with string content via setHTML", () => {
            const adapter = createInitedAdapter();
            adapter.createPopup("<p>Hello</p>");
            expect(globalThis.maplibregl.Popup.mock.results[0].value.setHTML).toHaveBeenCalledWith(
                "<p>Hello</p>"
            );
        });

        it("creates popup with HTMLElement via setDOMContent", () => {
            const adapter = createInitedAdapter();
            const el = document.createElement("div");
            adapter.createPopup(el);
            expect(
                globalThis.maplibregl.Popup.mock.results[0].value.setDOMContent
            ).toHaveBeenCalledWith(el);
        });

        it("passes maxWidth, className, closeOnClick options", () => {
            createInitedAdapter().createPopup("test", {
                maxWidth: 300,
                className: "my-popup",
                closeOnClick: false,
            });
            expect(globalThis.maplibregl.Popup).toHaveBeenCalledWith(
                expect.objectContaining({
                    maxWidth: "300px",
                    className: "my-popup",
                    closeOnClick: false,
                })
            );
        });

        it("passes minWidth and maxHeight options", () => {
            createInitedAdapter().createPopup("test", { minWidth: 100, maxHeight: 400 });
            expect(globalThis.maplibregl.Popup).toHaveBeenCalledWith(
                expect.objectContaining({ minWidth: "100px", maxHeight: "400px" })
            );
        });
    });

    describe("openPopup", () => {
        it("sets position and adds popup to map", () => {
            const adapter = createInitedAdapter();
            const popup = adapter.createPopup("content");
            adapter.openPopup(popup, { lat: 45, lng: -73 });
            const mock = globalThis.maplibregl.Popup.mock.results[0].value;
            expect(mock.setLngLat).toHaveBeenCalledWith([-73, 45]);
            expect(mock.addTo).toHaveBeenCalledWith(mockMapInstance);
        });

        it("opens popup without position", () => {
            const adapter = createInitedAdapter();
            const popup = adapter.createPopup("content");
            adapter.openPopup(popup);
            const mock = globalThis.maplibregl.Popup.mock.results[0].value;
            expect(mock.setLngLat).not.toHaveBeenCalled();
            expect(mock.addTo).toHaveBeenCalledWith(mockMapInstance);
        });
    });

    describe("closePopup", () => {
        it("closes a specific popup", () => {
            const adapter = createInitedAdapter();
            const popup = adapter.createPopup("content");
            adapter.openPopup(popup, { lat: 45, lng: -73 });
            adapter.closePopup(popup);
            expect(globalThis.maplibregl.Popup.mock.results[0].value.remove).toHaveBeenCalled();
        });

        it("closes all open popups when called without argument", () => {
            const adapter = createInitedAdapter();
            const p1 = adapter.createPopup("one");
            const p2 = adapter.createPopup("two");
            adapter.openPopup(p1, { lat: 45, lng: -73 });
            adapter.openPopup(p2, { lat: 46, lng: -74 });
            adapter.closePopup();
            expect(globalThis.maplibregl.Popup.mock.results[0].value.remove).toHaveBeenCalled();
            expect(globalThis.maplibregl.Popup.mock.results[1].value.remove).toHaveBeenCalled();
        });
    });
});

describe("MaplibreAdapter — promoteId on the source spec (R6)", () => {
    // ⚠️ NOTHING in this repo asserted `promoteId` before R6, on any path — so the rule
    // that decides it was free to change without a single red. These four cases pin it.
    let adapter;
    beforeEach(() => {
        adapter = createInitedAdapter();
    });

    const sourceOf = (id) => mockMapInstance.getSource(`gl-src-${id}`);

    it("promotes `id` on point, line, polygon and empty layers alike", () => {
        // 🛑 The guard used to be `geomTypes.has("Point")`, so a line or polygon layer had
        // no promoted id at all: `setFeatureState` resolved nothing on it and a partial
        // source update was impossible by construction. Point stays covered too — a test
        // that only checked the new cases could not tell a fix from a regression.
        adapter.addGeoJSONLayer("pts", {
            type: "FeatureCollection",
            features: [{ geometry: { type: "Point" } }],
        });
        adapter.addGeoJSONLayer("lines", {
            type: "FeatureCollection",
            features: [{ geometry: { type: "LineString" } }],
        });
        adapter.addGeoJSONLayer("polys", {
            type: "FeatureCollection",
            features: [{ geometry: { type: "Polygon" } }],
        });
        adapter.addGeoJSONLayer("empty", { type: "FeatureCollection", features: [] });

        for (const id of ["pts", "lines", "polys", "empty"]) {
            expect(sourceOf(id).promoteId, `layer ${id}`).toBe("id");
        }
    });
});

describe("MaplibreAdapter — applyDataDiff (R6)", () => {
    let adapter;
    beforeEach(() => {
        adapter = createInitedAdapter();
        adapter.addGeoJSONLayer("live", {
            type: "FeatureCollection",
            features: [{ geometry: { type: "Point" }, properties: { id: "a" } }],
        });
    });

    it("hands the translated diff to updateData, and never touches setData", () => {
        const source = mockMapInstance.getSource("gl-src-live");
        expect(adapter.applyDataDiff("live", { remove: ["a"] })).toBe(true);
        expect(source.updateData).toHaveBeenCalledWith({ remove: ["a"] });
        expect(source.setData).not.toHaveBeenCalled();
    });

    it("reports false — without touching the source — for an unknown layer or an untranslatable diff", () => {
        // Paired with the acceptance above: an implementation returning a constant fails
        // one of the two, never neither.
        const source = mockMapInstance.getSource("gl-src-live");
        expect(adapter.applyDataDiff("ghost", { remove: ["a"] })).toBe(false);
        const anonymous = { type: "Feature", geometry: null, properties: {} };
        expect(adapter.applyDataDiff("live", { add: [anonymous] })).toBe(false);
        expect(source.updateData).not.toHaveBeenCalled();
        expect(source.setData).not.toHaveBeenCalled();
    });
});

describe("MaplibreAdapter — setLayerZIndex", () => {
    const polygons = {
        type: "FeatureCollection",
        features: [
            { type: "Feature", geometry: { type: "Polygon", coordinates: [] }, properties: {} },
        ],
    };
    let adapter;
    beforeEach(() => {
        adapter = createInitedAdapter();
        adapter.addGeoJSONLayer("a", polygons, { zIndex: 10 });
        adapter.addGeoJSONLayer("b", polygons, { zIndex: 20 });
    });

    it("moves every sub-layer under one anchor, and records the rank", () => {
        expect(adapter.setLayerZIndex("a", 30)).toBe(true);

        expect(mockMapInstance.moveLayer.mock.calls).toEqual([
            ["gl-a-fill", "gl-sentinel-poi"],
            ["gl-a-line", "gl-sentinel-poi"],
        ]);
        expect(adapter.getLayerRegistry().get("a").zIndex).toBe(30);
    });

    it("refuses an unknown layer without asking the engine", () => {
        expect(adapter.setLayerZIndex("ghost", 30)).toBe(false);
        expect(mockMapInstance.moveLayer).not.toHaveBeenCalled();
    });

    it("throws before init(), like every other layer method", () => {
        expect(() => new MaplibreAdapter().setLayerZIndex("a", 30)).toThrow();
    });
});

describe("MaplibreAdapter — Contract", () => {
    it("exposes every IMapAdapter method", () => {
        const adapter = new MaplibreAdapter();
        const expected = [
            "init",
            "isReady",
            "destroy",
            "setView",
            "getCenter",
            "getZoom",
            "setZoom",
            "panTo",
            "flyTo",
            "fitBounds",
            "getBounds",
            "on",
            "off",
            "once",
            "addGeoJSONLayer",
            "removeLayer",
            "hasLayer",
            "showLayer",
            "hideLayer",
            "updateLayerData",
            "applyDataDiff",
            "setLayerStyle",
            "setLayerFilter",
            "setLayerZIndex",
            "createMarker",
            "removeMarker",
            "updateMarkerPosition",
            "createPopup",
            "openPopup",
            "closePopup",
            "addControl",
            "removeControl",
            "latLngToPoint",
            "pointToLatLng",
            "getContainer",
        ];
        for (const method of expected) {
            expect(typeof adapter[method]).toBe("function");
        }
    });

    it("exposes getNativeMap (escape hatch)", () => {
        expect(typeof new MaplibreAdapter().getNativeMap).toBe("function");
    });
});

// ─── Extended branch coverage ─────────────────────────────────────────

describe("MaplibreAdapter — createMarker with title", () => {
    it("sets aria-label and role=img when title is provided", () => {
        const adapter = createInitedAdapter();
        adapter.createMarker(
            "m-title",
            { lat: 45, lng: -73 },
            {
                icon: '<svg><circle r="5"/></svg>',
                title: "My marker title",
            }
        );
        const markerOpts = globalThis.maplibregl.Marker.mock.calls[0][0];
        expect(markerOpts.element.getAttribute("aria-label")).toBe("My marker title");
        expect(markerOpts.element.getAttribute("role")).toBe("img");
    });
});

describe("MaplibreAdapter — addControl with native IControl", () => {
    it("passes a non-HTMLElement control directly to map.addControl", () => {
        const adapter = createInitedAdapter();
        const nativeControl = {
            onAdd: vi.fn().mockReturnValue(document.createElement("div")),
            onRemove: vi.fn(),
        };
        adapter.addControl(nativeControl, "bottomleft");
        expect(mockMapInstance.addControl).toHaveBeenCalledWith(nativeControl, "bottom-left");
    });
});

describe("MaplibreAdapter — setLayerStyle branches", () => {
    let adapter;

    beforeEach(() => {
        adapter = createInitedAdapter();
    });

    it("setLayerStyle updates fill sub-layer and registers hatch when enabled", () => {
        adapter.addGeoJSONLayer("poly-hatch", {
            type: "FeatureCollection",
            features: [{ geometry: { type: "Polygon" } }],
        });
        mockMapInstance.setPaintProperty.mockClear();
        expect(() =>
            adapter.setLayerStyle("poly-hatch", {
                hatch: {
                    enabled: true,
                    type: "dot",
                    spacingPx: 10,
                    stroke: { color: "#aabbcc", widthPx: 1, opacity: 1 },
                },
            })
        ).not.toThrow();
        expect(mockMapInstance.setPaintProperty).toHaveBeenCalled();
    });

    it("setLayerStyle updates casing sub-layer paint properties", () => {
        adapter.addGeoJSONLayer(
            "poly-casing",
            {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Polygon" } }],
            },
            {
                casing: { enabled: true, color: "#ffffff", widthPx: 3 },
            }
        );
        mockMapInstance.setPaintProperty.mockClear();
        adapter.setLayerStyle("poly-casing", { color: "#ff0000" });
        expect(mockMapInstance.setPaintProperty).toHaveBeenCalledWith(
            "gl-poly-casing-casing",
            expect.any(String),
            expect.anything()
        );
    });

    it("setLayerStyle updates fill-extrusion sub-layer paint properties", () => {
        adapter.addGeoJSONLayer(
            "extrusion-layer",
            {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Polygon" } }],
            },
            { geometry: "fill-extrusion", fillExtrusionColor: "#ff0000", fillExtrusionHeight: 10 }
        );
        mockMapInstance.setPaintProperty.mockClear();
        adapter.setLayerStyle("extrusion-layer", {
            fillExtrusionColor: "#00ff00",
            fillExtrusionHeight: 20,
            fillExtrusionOpacity: 0.8,
        });
        expect(mockMapInstance.setPaintProperty).toHaveBeenCalledWith(
            "gl-extrusion-layer-fill-extrusion",
            "fill-extrusion-color",
            "#00ff00"
        );
        expect(mockMapInstance.setPaintProperty).toHaveBeenCalledWith(
            "gl-extrusion-layer-fill-extrusion",
            "fill-extrusion-height",
            20
        );
    });

    it("addGeoJSONLayer with geometry:fill-extrusion creates only fill-extrusion sub-layer (no line)", () => {
        adapter.addGeoJSONLayer(
            "extrusion-only",
            {
                type: "FeatureCollection",
                features: [{ geometry: { type: "Polygon" } }],
            },
            { geometry: "fill-extrusion", fillExtrusionColor: "#aabbcc", fillExtrusionHeight: 5 }
        );
        const layerCalls = mockMapInstance.addLayer.mock.calls.map((c) => c[0]);
        const types = layerCalls.map((l) => l.type);
        expect(types).toContain("fill-extrusion");
        expect(types).not.toContain("line");
        expect(types).not.toContain("fill");
    });
});

describe("MaplibreAdapter — removeLayer hatch cleanup", () => {
    it("removes hatch pattern images matching the layer prefix, via listImages()", () => {
        const adapter = createInitedAdapter();
        adapter.addGeoJSONLayer("hatch-layer", {
            type: "FeatureCollection",
            features: [{ geometry: { type: "Polygon" } }],
        });
        // Simulate hatch images registered on the engine. Read through the PUBLIC
        // enumeration API — this used to reach into `map.style._images`.
        mockMapInstance.listImages = vi.fn(() => [
            "gl-hatch-hatch-layer-diagonal-45-10-000000-1-1",
            "gl-hatch-other-layer-dot-0-10-ff0000-1-1",
        ]);
        mockMapInstance.removeImage = vi.fn();
        adapter.removeLayer("hatch-layer");
        expect(mockMapInstance.listImages).toHaveBeenCalled();
        expect(mockMapInstance.removeImage).toHaveBeenCalledWith(
            "gl-hatch-hatch-layer-diagonal-45-10-000000-1-1"
        );
        expect(mockMapInstance.removeImage).not.toHaveBeenCalledWith(
            "gl-hatch-other-layer-dot-0-10-ff0000-1-1"
        );
    });

    it("removeLayer does not throw when listImages() is absent from the engine", () => {
        const adapter = createInitedAdapter();
        adapter.addGeoJSONLayer("no-images-layer", {
            type: "FeatureCollection",
            features: [{ geometry: { type: "Polygon" } }],
        });
        // Guard branch: an engine build without the enumeration API must not crash removeLayer.
        mockMapInstance.listImages = undefined;
        expect(() => adapter.removeLayer("no-images-layer")).not.toThrow();
    });
});

describe("MaplibreAdapter — reregisterStyleImages puts the hatch patterns back", () => {
    /** Gives the map double a real image store, so "the engine lost its images" is `clear()`. */
    function withImageStore() {
        const images = new Set();
        mockMapInstance.hasImage = vi.fn((id) => images.has(id));
        mockMapInstance.addImage = vi.fn((id) => images.add(id));
        mockMapInstance.removeImage = vi.fn((id) => images.delete(id));
        mockMapInstance.listImages = vi.fn(() => [...images]);
        return images;
    }

    function addHatchedLayer(adapter, id) {
        adapter.addGeoJSONLayer(id, {
            type: "FeatureCollection",
            features: [{ geometry: { type: "Polygon" } }],
        });
        adapter.setLayerStyle(id, {
            hatch: { enabled: true, type: "diagonal", stroke: { color: "#00ff00" } },
        });
    }

    it("draws a hatched layer's pattern again once the engine has rebuilt the style — with NO profile sprite", () => {
        // The sprite step used to guard the whole method: a profile without a sprite put
        // nothing back at all. No `<svg data-geoleaf-sprite>` is in this document.
        const images = withImageStore();
        const adapter = createInitedAdapter();
        addHatchedLayer(adapter, "zones");
        const pattern = [...images].find((id) => id.startsWith("gl-hatch-zones-"));
        expect(
            pattern,
            "le style hachuré n'a posé aucun motif : le test ne mesure rien"
        ).toBeTruthy();

        images.clear(); // the engine rebuilt the style from scratch
        adapter.reregisterStyleImages();

        expect([...images]).toEqual([pattern]);
    });

    it("adds nothing when the engine kept its images", () => {
        const images = withImageStore();
        const adapter = createInitedAdapter();
        addHatchedLayer(adapter, "zones");
        mockMapInstance.addImage.mockClear();

        adapter.reregisterStyleImages();

        expect(mockMapInstance.addImage).not.toHaveBeenCalled();
        expect(images.size).toBe(1);
    });

    it("does not bring back the pattern of a layer removed since", () => {
        const images = withImageStore();
        const adapter = createInitedAdapter();
        addHatchedLayer(adapter, "zones");
        adapter.removeLayer("zones");
        expect(images.size).toBe(0);

        adapter.reregisterStyleImages();

        expect(images.size).toBe(0);
    });
});

describe("MaplibreAdapter — _ensureSentinel already created", () => {
    it("creates sentinel layer only once across multiple addGeoJSONLayer calls", () => {
        const adapter = createInitedAdapter();
        adapter.addGeoJSONLayer("first-layer", {
            type: "FeatureCollection",
            features: [{ geometry: { type: "Point" } }],
        });
        adapter.addGeoJSONLayer("second-layer", {
            type: "FeatureCollection",
            features: [{ geometry: { type: "Point" } }],
        });
        const sentinelCalls = mockMapInstance.addLayer.mock.calls.filter(
            (c) => c[0]?.id === "gl-sentinel-poi"
        );
        expect(sentinelCalls).toHaveLength(1);
    });
});

// A line is only clicked where its stroke is drawn. `lineHitTolerance` gives it a transparent
// band under it, `2 × tolerance` wide, that the interaction binder listens on too.
describe("MaplibreAdapter — la bande de saisie des lignes (`lineHitTolerance`)", () => {
    const fc = (...types) => ({
        type: "FeatureCollection",
        features: types.map((type) => ({ type: "Feature", geometry: { type } })),
    });
    /** The layer's sub-layers as the engine draws them, bottom first. */
    const drawn = (id) =>
        mockMapInstance.getLayersOrder().filter((layerId) => layerId.startsWith(`gl-${id}-`));
    const specOf = (subId) =>
        mockMapInstance.addLayer.mock.calls.map((c) => c[0]).find((s) => s.id === subId);

    it("une ligne reçoit sa bande SOUS son trait, au-dessus de sa gaine", () => {
        const adapter = createInitedAdapter();
        adapter.addGeoJSONLayer("L", fc("LineString"), {
            weight: 3,
            casing: { enabled: true, color: "#fff" },
            lineHitTolerance: 6,
        });
        expect(drawn("L")).toEqual(["gl-L-casing", "gl-L-hit", "gl-L-line"]);
        expect(adapter.getLayerRegistry().getSubLayerIds("L")).toEqual([
            "gl-L-casing",
            "gl-L-hit",
            "gl-L-line",
        ]);
    });

    it("la bande est transparente, large de 2 × tolérance, aux bouts arrondis, et ne vise que les lignes", () => {
        const adapter = createInitedAdapter();
        adapter.addGeoJSONLayer("L", fc("LineString"), { weight: 3, lineHitTolerance: 6 });
        const hit = specOf("gl-L-hit");
        expect(hit.type).toBe("line");
        expect(hit.source).toBe(specOf("gl-L-line").source);
        expect(hit.paint).toEqual({ "line-color": "rgba(0, 0, 0, 0)", "line-width": 12 });
        expect(hit.layout).toMatchObject({ "line-cap": "round", "line-join": "round" });
        expect(hit.filter).toEqual([
            "match",
            ["geometry-type"],
            ["LineString", "MultiLineString"],
            true,
            false,
        ]);
    });

    it("sans tolérance, ou à 0, la couche est ce qu'elle était : aucune bande", () => {
        const adapter = createInitedAdapter();
        adapter.addGeoJSONLayer("A", fc("LineString"));
        adapter.addGeoJSONLayer("Z", fc("LineString"), { lineHitTolerance: 0 });
        expect(drawn("A")).toEqual(["gl-A-line"]);
        expect(drawn("Z")).toEqual(["gl-Z-line"]);
    });

    it("un polygone seul n'a pas de bande : son intérieur se clique par son fond", () => {
        const adapter = createInitedAdapter();
        adapter.addGeoJSONLayer("P", fc("Polygon"), { lineHitTolerance: 6 });
        expect(drawn("P")).toEqual(["gl-P-fill", "gl-P-line"]);
    });

    it("née de polygones et de points, elle reçoit une ligne : la bande est ajoutée sous le trait", () => {
        const adapter = createInitedAdapter();
        adapter.addGeoJSONLayer("L", fc("Polygon", "Point"), { lineHitTolerance: 6 });
        expect(drawn("L")).toEqual(["gl-L-fill", "gl-L-line", "gl-L-circle"]);
        adapter.updateLayerData("L", fc("Polygon", "Point", "LineString"));
        expect(drawn("L")).toEqual(["gl-L-fill", "gl-L-hit", "gl-L-line", "gl-L-circle"]);
    });

    it("la bande suit sa couche : visibilité, filtre, retrait", () => {
        const adapter = createInitedAdapter();
        adapter.addGeoJSONLayer("L", fc("LineString"), { lineHitTolerance: 6 });

        adapter.hideLayer("L");
        expect(mockMapInstance.setLayoutProperty).toHaveBeenCalledWith(
            "gl-L-hit",
            "visibility",
            "none"
        );

        adapter.setLayerFilter("L", ["==", ["get", "kind"], "cable"]);
        expect(JSON.stringify(mockMapInstance.getFilter("gl-L-hit"))).toContain("cable");

        adapter.removeLayer("L");
        expect(mockMapInstance.getLayer("gl-L-hit")).toBeFalsy();
    });
});
