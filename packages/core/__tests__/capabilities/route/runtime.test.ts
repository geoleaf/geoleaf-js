/**
 * Unit tests — capabilities/route config + resolver + endpoint-deriver + apply +
 * lifecycle (S11). The route capability decorates a bound polyline layer with
 * start / end endpoint markers derived from its line features. The line itself is
 * rendered by the GeoJSON engine; the capability only adds the endpoints.
 *
 * The runtime seams (`Config.get`, `Core.getMap`, `Layers.getFeatures`) are typed
 * imports of the core singletons — mocked here.
 */
import { describe, it, expect, afterEach, vi } from "vitest";

const { configGet, coreGetMap, layersGetFeatures, layersIsVisible, layersGetVisibleSubset } =
    vi.hoisted(() => ({
        layersGetVisibleSubset: vi.fn<(...a: unknown[]) => unknown>(() => null),
        configGet: vi.fn(),
        coreGetMap: vi.fn(),
        layersGetFeatures: vi.fn(),
        layersIsVisible: vi.fn<(...a: unknown[]) => boolean>(() => true),
    }));

vi.mock("../../../src/kernel/config/config-primitives.js", () => ({
    Config: { get: (...a: unknown[]) => configGet(...a) },
}));
vi.mock("../../../src/api/geoleaf.core.js", () => ({
    Core: { getMap: (...a: unknown[]) => coreGetMap(...a) },
}));
vi.mock("../../../src/api/geoleaf.layers.js", () => ({
    Layers: {
        getFeatures: (...a: unknown[]) => layersGetFeatures(...a),
        isVisible: (...a: unknown[]) => layersIsVisible(...a),
        getVisibleSubset: (...a: unknown[]) => layersGetVisibleSubset(...a),
    },
}));

const { getRouteConfig } = await import("../../../src/capabilities/route/config.ts");
const { resolveLayerBinding, resolveEndpointConfig } =
    await import("../../../src/capabilities/route/resolver.ts");
const { deriveEndpoints } = await import("../../../src/capabilities/route/endpoint-deriver.ts");
const { applyToLayer, endpointsLayerId, followVisibility } =
    await import("../../../src/capabilities/route/apply.ts");
const { RouteLifecycle } = await import("../../../src/capabilities/route/lifecycle.ts");
import { layerDecorations } from "../../../src/kernel/shared/index.js";
import type { RouteMapAdapter } from "../../../src/capabilities/route/types.ts";

/** Narrow a value the test relies on; throws, like the untyped access it replaces. */
function must<T>(value: T | null | undefined, what: string): T {
    if (value == null) throw new Error(`missing: ${what}`);
    return value;
}

/** What the recording adapter keeps of one `addGeoJSONLayer` call, read as the suite reads it. */
type Recorded = {
    id: string;
    data: {
        features: { properties: Record<string, unknown>; geometry: { coordinates: unknown } }[];
    };
    style: Record<string, unknown>;
};

/** The first feature of a derived collection; throws where `features[0].x` would. */
const first = (fc: GeoJSON.FeatureCollection) => must(fc.features[0], "first feature");

const CONFIG = {
    enabled: true,
    layers: {
        routes: { start: { fillColor: "#111111" }, end: { fillColor: "#222222" } },
        oneway: { showEnd: false },
    },
};

/** A LineString feature. */
function line(id: string, coords: number[][]): GeoJSON.Feature<GeoJSON.LineString> {
    return {
        type: "Feature",
        id,
        geometry: { type: "LineString", coordinates: coords },
        properties: {},
    };
}

/** A recording mock adapter (addGeoJSONLayer + removeLayer). */
/**
 * A minimal route layer: one line, two vertices.
 *
 * ⚠️ Hoisted to the module — it lived inside `describe("applyToLayer")`, hence
 * invisible to the neighbouring block. Rewriting a second one would have set
 * two identical fixtures nothing holds together: the day one gains a vertex,
 * the other proves something else without saying so.
 */
const oneLine = () => [
    line("r1", [
        [0, 0],
        [2, 2],
    ]),
];

function makeAdapter() {
    const added: Recorded[] = [];
    const removed: string[] = [];
    const adapter: RouteMapAdapter = {
        addGeoJSONLayer: (id, data, style) =>
            added.push({ id, data: data as Recorded["data"], style: style as Recorded["style"] }),
        removeLayer: (id) => removed.push(id),
    };
    return {
        adapter,
        added,
        removed,
    };
}

afterEach(() => {
    RouteLifecycle._reset();
    configGet.mockReset();
    coreGetMap.mockReset();
    layersGetFeatures.mockReset();
});

describe("getRouteConfig", () => {
    it("returns disabled defaults when config is absent", () => {
        configGet.mockImplementation((_k, d) => d);
        expect(getRouteConfig()).toEqual({ enabled: false });
    });
    it("merges modules.route over defaults", () => {
        configGet.mockImplementation((k, d) => (k === "modules.route" ? CONFIG : d));
        expect(getRouteConfig().enabled).toBe(true);
        expect(getRouteConfig().layers?.routes).toBeDefined();
    });
});

describe("resolveLayerBinding / resolveEndpointConfig", () => {
    it("returns null for an unbound layer", () => {
        expect(resolveLayerBinding(CONFIG, "unbound")).toBeNull();
    });
    it("returns the binding for a bound layer", () => {
        expect(resolveLayerBinding(CONFIG, "routes")).toEqual(CONFIG.layers.routes);
    });
    it("applies defaults — both endpoints shown, blue start / orange end", () => {
        const cfg = resolveEndpointConfig({});
        expect(cfg.showStart).toBe(true);
        expect(cfg.showEnd).toBe(true);
        expect(cfg.startStyle.fillColor).toBe("#2b7cff");
        expect(cfg.endStyle.fillColor).toBe("#ff7b32");
    });
    it("honours per-binding overrides", () => {
        const cfg = resolveEndpointConfig({ showEnd: false, start: { fillColor: "#123456" } });
        expect(cfg.showEnd).toBe(false);
        expect(cfg.startStyle.fillColor).toBe("#123456");
    });
});

describe("deriveEndpoints", () => {
    it("derives the first vertex as start", () => {
        const fc = deriveEndpoints(
            [
                line("r1", [
                    [0, 0],
                    [1, 1],
                    [2, 2],
                ]),
            ],
            "start"
        );
        expect(fc.features).toHaveLength(1);
        expect(first(fc).geometry).toEqual({ type: "Point", coordinates: [0, 0] });
        expect(must(first(fc).properties, "properties").role).toBe("start");
        expect(must(first(fc).properties, "properties").routeId).toBe("r1");
    });
    it("derives the last vertex as end", () => {
        const fc = deriveEndpoints(
            [
                line("r1", [
                    [0, 0],
                    [2, 2],
                ]),
            ],
            "end"
        );
        expect((first(fc).geometry as GeoJSON.Point).coordinates).toEqual([2, 2]);
    });
    it("handles MultiLineString (first of first seg / last of last seg)", () => {
        const multi: GeoJSON.Feature<GeoJSON.MultiLineString> = {
            type: "Feature",
            id: "m",
            geometry: {
                type: "MultiLineString",
                coordinates: [
                    [
                        [0, 0],
                        [1, 1],
                    ],
                    [
                        [5, 5],
                        [9, 9],
                    ],
                ],
            },
            properties: {},
        };
        expect(
            (first(deriveEndpoints([multi], "start")).geometry as GeoJSON.Point).coordinates
        ).toEqual([0, 0]);
        expect(
            (first(deriveEndpoints([multi], "end")).geometry as GeoJSON.Point).coordinates
        ).toEqual([9, 9]);
    });
    it("skips non-line features", () => {
        const pt: GeoJSON.Feature<GeoJSON.Point> = {
            type: "Feature",
            geometry: { type: "Point", coordinates: [0, 0] },
            properties: {},
        };
        expect(deriveEndpoints([pt], "start").features).toHaveLength(0);
    });
});

describe("applyToLayer — rang, visibilité, identifiant de la sous-couche", () => {
    // Recipe of the data rendering: markers that stayed over a hidden layer, drawn under every
    // GeoLeaf layer (rank 0, the layer's own points covering them), and `gl-` twice in the id.
    it("l'identifiant ne porte pas `gl-` — l'adaptateur l'ajoute lui-même", () => {
        expect(endpointsLayerId("parcours")).toBe("route-parcours-endpoints");
    });

    it("prend le rang de sa couche, pour être dessinée juste au-dessus", () => {
        const { adapter, added } = makeAdapter();
        adapter.getLayerRegistry = () =>
            ({
                get: (id: string) => (id === "routes" ? { zIndex: 14 } : undefined),
            }) as never;
        layersGetFeatures.mockReturnValue(oneLine());
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        expect(must(added[0], "added layer").style.zIndex).toBe(14);
    });

    it("naît masquée quand sa couche l'est", () => {
        const { adapter, added } = makeAdapter();
        layersGetFeatures.mockReturnValue(oneLine());
        layersIsVisible.mockReturnValueOnce(false);
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        expect(must(added[0], "added layer").style.visible).toBe(false);
    });

    it("suit le basculement de sa couche, et ne touche à rien sans sous-couche", () => {
        const calls: [string, string][] = [];
        const adapter = {
            showLayer: (id: string) => calls.push(["show", id]),
            hideLayer: (id: string) => calls.push(["hide", id]),
            getLayerRegistry: () => ({
                get: (id: string) =>
                    id === endpointsLayerId("routes") ? { zIndex: 14 } : undefined,
            }),
        };
        followVisibility(adapter as never, "routes", false);
        followVisibility(adapter as never, "routes", true);
        followVisibility(adapter as never, "autre", false);
        expect(calls).toEqual([
            ["hide", endpointsLayerId("routes")],
            ["show", endpointsLayerId("routes")],
        ]);
    });
});

describe("applyToLayer", () => {
    // Start and end share ONE layer, and therefore one MapLibre source. The
    // two kinds are told apart by `properties.role` and styled by a data-driven rule.
    it("adds a single endpoints layer carrying both roles for a bound line layer", () => {
        const { adapter, added } = makeAdapter();
        layersGetFeatures.mockReturnValue(oneLine());
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        expect(added).toHaveLength(1);
        expect(must(added[0], "added layer").id).toBe(endpointsLayerId("routes"));
        expect(must(added[0], "added layer").data.features.map((f) => f.properties.role)).toEqual([
            "start",
            "end",
        ]);
    });
    it("styles the end and via roles through data-driven rules, not more layers", () => {
        const { adapter, added } = makeAdapter();
        layersGetFeatures.mockReturnValue(oneLine());
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        // ⚠️ ONE layer is the invariant this test defends (RT-08), and it still holds.
        expect(added).toHaveLength(1);
        const { style } = must(added[0], "added layer");
        // Base style = start; `role == "end"` and `role == "via"` override it.
        expect(style.fillColor).toBe(CONFIG.layers.routes.start.fillColor);
        // ⚠️ The rule list grew from one to two when the `via` role was added, and the
        // assertion stays EXHAUSTIVE on purpose: it is what would catch a third rule appearing by
        // accident, or a role being styled by a second sub-layer instead. Relaxing it to
        // `arrayContaining` would have made the change invisible — which is the opposite of what
        // this test is for.
        expect(style.styleRules).toEqual([
            {
                when: { field: "role", operator: "==", value: "end" },
                style: expect.objectContaining({
                    fillColor: CONFIG.layers.routes.end.fillColor,
                }),
            },
            {
                when: { field: "role", operator: "==", value: "via" },
                style: expect.objectContaining({ fillColor: expect.any(String) }),
            },
        ]);
    });
    it("tells the legend the markers it draws, each with its own style", () => {
        layersGetFeatures.mockReturnValue([...oneLine(), ...oneLine()]);
        const { adapter } = makeAdapter();
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        expect(layerDecorations("routes").map((d) => [d.label, d.symbol.fillColor])).toEqual([
            ["Départ", "#111111"],
            ["Arrivée", "#222222"],
        ]);
        layersGetFeatures.mockReturnValue([]);
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        expect(layerDecorations("routes")).toEqual([]);
    });

    it("respects showEnd: false (start only, still one layer)", () => {
        const { adapter, added } = makeAdapter();
        layersGetFeatures.mockReturnValue(oneLine());
        applyToLayer(adapter, CONFIG, "oneway", ["LineString"]);
        expect(added).toHaveLength(1);
        expect(must(added[0], "added layer").id).toBe(endpointsLayerId("oneway"));
        expect(must(added[0], "added layer").data.features.map((f) => f.properties.role)).toEqual([
            "start",
        ]);
    });
    it("is a no-op for unbound layers", () => {
        const { adapter, added } = makeAdapter();
        applyToLayer(adapter, CONFIG, "unbound", ["LineString"]);
        expect(added).toHaveLength(0);
    });
    it("is a no-op for non-line layers", () => {
        const { adapter, added } = makeAdapter();
        applyToLayer(adapter, CONFIG, "routes", ["Point"]);
        expect(added).toHaveLength(0);
    });
    it("clears previous endpoints before re-adding (idempotent)", () => {
        const { adapter, removed } = makeAdapter();
        layersGetFeatures.mockReturnValue(oneLine());
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        expect(removed).toContain(endpointsLayerId("routes"));
    });
});

describe("RouteLifecycle", () => {
    function installAdapter(layerIds: string[], geom: Record<string, string[]>) {
        configGet.mockImplementation((k, d) => (k === "modules.route" ? CONFIG : d));
        const added: Recorded[] = [];
        coreGetMap.mockReturnValue({
            addGeoJSONLayer: (id: string, data: Recorded["data"], style: Recorded["style"]) =>
                added.push({ id, data, style }),
            removeLayer: () => {},
            getLayerRegistry: () => ({
                getAllLayerIds: () => layerIds,
                getGeometryTypes: (id: string) => (geom[id] ? new Set(geom[id]) : undefined),
            }),
        });
        return added;
    }

    it("decorates a bound line layer on geoleaf:layer:added (deferred to a microtask)", async () => {
        layersGetFeatures.mockReturnValue([
            line("r1", [
                [0, 0],
                [2, 2],
            ]),
        ]);
        const added = installAdapter([], {});
        RouteLifecycle.init();
        document.dispatchEvent(
            new CustomEvent("geoleaf:layer:added", {
                detail: {
                    layerId: "routes",
                    sourceId: "gl-src-routes",
                    geometryTypes: ["LineString"],
                },
            })
        );
        // Deferred: `geoleaf:layer:added` is dispatched before the loader writes the
        // layer's features into the `Layers` seam, so endpoints are derived on the
        // next microtask — nothing yet synchronously, present after the flush. This
        // is what makes a layer loaded AFTER boot (theme switch / manual enable) get
        // its endpoints, not only the boot layers caught by the map:ready sweep.
        expect(added).toHaveLength(0);
        await Promise.resolve();
        expect(added.map((a) => a.id)).toContain(endpointsLayerId("routes"));
    });

    it("🛑 decorates a layer whose features reach the store AFTER an await, not in the microtask", async () => {
        // The loader awaits the style between adding the layer and storing its features: the
        // microtask found nothing, and a layer loaded after boot lost its endpoints.
        vi.useFakeTimers();
        try {
            layersGetFeatures.mockReturnValue([]);
            const added = installAdapter([], {});
            RouteLifecycle.init();
            document.dispatchEvent(
                new CustomEvent("geoleaf:layer:added", {
                    detail: { layerId: "routes", sourceId: "s", geometryTypes: ["LineString"] },
                })
            );
            await vi.advanceTimersByTimeAsync(0);
            expect(added).toHaveLength(0);
            layersGetFeatures.mockReturnValue([
                line("r1", [
                    [0, 0],
                    [2, 2],
                ]),
            ]);
            await vi.advanceTimersByTimeAsync(500);
            expect(added.map((a) => a.id)).toContain(endpointsLayerId("routes"));
        } finally {
            vi.useRealTimers();
        }
    });

    it("sweeps existing layers on geoleaf:map:ready", () => {
        layersGetFeatures.mockReturnValue([
            line("r1", [
                [0, 0],
                [2, 2],
            ]),
        ]);
        const added = installAdapter(["routes"], { routes: ["LineString"] });
        RouteLifecycle.init();
        document.dispatchEvent(new CustomEvent("geoleaf:map:ready"));
        expect(added.map((a) => a.id)).toContain(endpointsLayerId("routes"));
    });

    it("sweeps existing layers on geoleaf:app:ready — the moment the boot's layers are loaded", () => {
        // `geoleaf:map:ready` fires once per map since 3.20.6, on the engine's load, BEFORE the
        // boot's layers: the sweep that decorates them is the app:ready one.
        layersGetFeatures.mockReturnValue([
            line("r1", [
                [0, 0],
                [2, 2],
            ]),
        ]);
        const added = installAdapter(["routes"], { routes: ["LineString"] });
        RouteLifecycle.init();
        document.dispatchEvent(new CustomEvent("geoleaf:app:ready"));
        expect(added.map((a) => a.id)).toContain(endpointsLayerId("routes"));
    });

    it("draws the endpoints of the routes a filter keeps, and of all of them once it is lifted", () => {
        configGet.mockReturnValue(CONFIG);
        const { adapter, added, removed } = makeAdapter();
        adapter.getLayerRegistry = () => ({
            getAllLayerIds: () => ["routes"],
            getGeometryTypes: () => new Set(["LineString"]),
        });
        coreGetMap.mockReturnValue(adapter);
        const kept = line("kept", [
            [0, 0],
            [1, 1],
        ]);
        const hidden = line("hidden", [
            [5, 5],
            [6, 6],
        ]);
        layersGetFeatures.mockReturnValue([kept, hidden]);
        const drawn = () => added.at(-1)?.data.features.map((f) => f.properties.routeId);
        const pass = () => document.dispatchEvent(new CustomEvent("geoleaf:filters:applied"));
        RouteLifecycle.init();
        document.dispatchEvent(new CustomEvent("geoleaf:map:ready"));
        expect(drawn()).toEqual(["kept", "hidden", "kept", "hidden"]);

        // A pass that filters nothing redraws nothing.
        pass();
        expect(added).toHaveLength(1);

        layersGetVisibleSubset.mockReturnValue([kept]);
        pass();
        expect(drawn()).toEqual(["kept", "kept"]);

        // Nothing kept: no endpoint at all, and the previous ones are gone.
        layersGetVisibleSubset.mockReturnValue([]);
        const removals = removed.length;
        pass();
        expect(added).toHaveLength(2);
        expect(removed.length).toBe(removals + 1);

        layersGetVisibleSubset.mockReturnValue(null);
        pass();
        expect(drawn()).toEqual(["kept", "hidden", "kept", "hidden"]);
    });

    it("a filter pass moves the endpoints without taking their layer off the map", () => {
        configGet.mockReturnValue(CONFIG);
        const { adapter, added, removed } = makeAdapter();
        const updated: unknown[] = [];
        adapter.updateLayerData = (_id, data) => updated.push(data);
        adapter.getLayerRegistry = () => ({
            getAllLayerIds: () => ["routes"],
            getGeometryTypes: () => new Set(["LineString"]),
            get: (id) => (added.some((a) => a.id === id) ? {} : undefined),
        });
        coreGetMap.mockReturnValue(adapter);
        layersGetFeatures.mockReturnValue(oneLine());
        const pass = () => document.dispatchEvent(new CustomEvent("geoleaf:filters:applied"));
        RouteLifecycle.init();
        document.dispatchEvent(new CustomEvent("geoleaf:map:ready"));
        const removals = removed.length;

        layersGetVisibleSubset.mockReturnValue([]);
        pass();
        layersGetVisibleSubset.mockReturnValue(null);
        pass();
        expect(added).toHaveLength(1);
        expect(removed).toHaveLength(removals);
        expect(updated).toMatchObject([
            { features: [] },
            { features: [{ properties: { role: "start" } }, { properties: { role: "end" } }] },
        ]);
    });

    it("is inert when the capability is disabled (graceful degradation)", () => {
        layersGetFeatures.mockReturnValue([
            line("r1", [
                [0, 0],
                [2, 2],
            ]),
        ]);
        configGet.mockImplementation(() => ({ enabled: false }));
        const added: string[] = [];
        coreGetMap.mockReturnValue({
            addGeoJSONLayer: (id: string) => added.push(id),
            getLayerRegistry: () => null,
        });
        RouteLifecycle.init();
        document.dispatchEvent(
            new CustomEvent("geoleaf:layer:added", {
                detail: { layerId: "routes", sourceId: "s", geometryTypes: ["LineString"] },
            })
        );
        expect(added).toHaveLength(0);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// The `via` role, additive. Added BELOW the existing tests, which pass
// unchanged: the operational definition of "additive" here.
// ─────────────────────────────────────────────────────────────────────────────

/** An already-roled point, as a routing plugin publishes it. */
function roledPoint(role: string, index: number, coords = [1, 2]) {
    return {
        type: "Feature",
        id: `waypoint-${index}`,
        geometry: { type: "Point", coordinates: coords },
        properties: { role, index, step: index + 1, name: `Étape ${index + 1}` },
    };
}

describe("les marqueurs ont DEUX sources, et jamais les deux à la fois", () => {
    afterEach(() => vi.clearAllMocks());

    it("une couche de LIGNES SEULES se comporte exactement comme avant", () => {
        // 🛑 The assertion that defines "additive". It bears on the OUTPUT, not the intention.
        const { adapter, added } = makeAdapter();
        layersGetFeatures.mockReturnValue(oneLine());
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        expect(added).toHaveLength(1);
        expect(must(added[0], "added layer").data.features.map((f) => f.properties.role)).toEqual([
            "start",
            "end",
        ]);
    });

    it("une couche portant des points rôlés les utilise TELS QUELS, sans rien dériver", () => {
        const { adapter, added } = makeAdapter();
        layersGetFeatures.mockReturnValue([
            ...oneLine(),
            roledPoint("origin", 0),
            roledPoint("via", 1),
            roledPoint("destination", 2),
        ]);
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        expect(added).toHaveLength(1);
        // 🛑 THREE markers, not five. Deriving ON TOP of the published points
        // would yield two stacked markers at each end: indistinguishable to
        // the eye, doubled on click, and impossible to explain from the data.
        expect(must(added[0], "added layer").data.features).toHaveLength(3);
        expect(must(added[0], "added layer").data.features.map((f) => f.properties.role)).toEqual([
            "start",
            "via",
            "end",
        ]);
    });

    it("traduit le vocabulaire d'itinéraire vers celui du marqueur, et une seule fois", () => {
        // A plugin publishes `origin`/`destination` — a route's words; the
        // capability has styled `start`/`end` since V1, and its
        // `role == "end"` rule keeps biting thanks to this translation.
        // Renaming either side would have been a breaking change for a synonym.
        const { adapter, added } = makeAdapter();
        layersGetFeatures.mockReturnValue([roledPoint("origin", 0), roledPoint("destination", 1)]);
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        expect(must(added[0], "added layer").data.features.map((f) => f.properties.role)).toEqual([
            "start",
            "end",
        ]);
    });

    it("conserve les propriétés publiées — `step` et `index` survivent", () => {
        // What an eventual label layer will read. Discarding them here would
        // make the numbering unrecoverable without re-publishing.
        const { adapter, added } = makeAdapter();
        layersGetFeatures.mockReturnValue([roledPoint("via", 3)]);
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        expect(
            must(must(added[0], "added layer").data.features[0], "feature 0").properties
        ).toMatchObject({ index: 3, step: 4 });
    });

    it("ignore un point sans rôle, et un rôle inconnu", () => {
        // A mixed layer is not a route layer. Taking any point for a marker
        // would turn any data into waypoints.
        const { adapter, added } = makeAdapter();
        layersGetFeatures.mockReturnValue([
            ...oneLine(),
            { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] }, properties: {} },
            {
                type: "Feature",
                geometry: { type: "Point", coordinates: [0, 0] },
                properties: { role: "pique-nique" },
            },
        ]);
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        // No recognised roled point ⇒ we fall back to derivation, like a line layer.
        expect(must(added[0], "added layer").data.features.map((f) => f.properties.role)).toEqual([
            "start",
            "end",
        ]);
    });

    it("écarte le rôle inconnu SANS écarter le rôle connu qui l'accompagne", () => {
        // ⚠️ The previous test, alone, is VACUOUS: `["start","end"]` is also
        // what code that never looks at the points would yield. It cannot
        // tell "unknowns are discarded" from "points are not read". This one
        // can, because a known role must survive in the same pass.
        const { adapter, added } = makeAdapter();
        layersGetFeatures.mockReturnValue([
            ...oneLine(),
            roledPoint("origin", 0),
            {
                type: "Feature",
                geometry: { type: "Point", coordinates: [9, 9] },
                properties: { role: "pique-nique" },
            },
            roledPoint("destination", 1),
        ]);
        applyToLayer(adapter, CONFIG, "routes", ["LineString"]);
        expect(must(added[0], "added layer").data.features.map((f) => f.properties.role)).toEqual([
            "start",
            "end",
        ]);
        // And these are the PUBLISHED points, not derived ones: derivation
        // would take the line's ends, at [0,0] and [2,2].
        expect(
            must(added[0], "added layer").data.features.map((f) => f.geometry.coordinates)
        ).toEqual([
            [1, 2],
            [1, 2],
        ]);
    });

    it("respecte `showVia: false` sans toucher aux deux autres", () => {
        const { adapter, added } = makeAdapter();
        layersGetFeatures.mockReturnValue([
            roledPoint("origin", 0),
            roledPoint("via", 1),
            roledPoint("destination", 2),
        ]);
        applyToLayer(adapter, { enabled: true, layers: { routes: { showVia: false } } }, "routes", [
            "LineString",
        ]);
        expect(must(added[0], "added layer").data.features.map((f) => f.properties.role)).toEqual([
            "start",
            "end",
        ]);
    });

    it("résout un style `via` par défaut, plus discret que les extrémités", () => {
        // A stop reading as loud as the destination turns a route into a set
        // of equal points, when its whole shape is that one of them is where you are going.
        const cfg = resolveEndpointConfig({});
        expect(cfg.showVia).toBe(true);
        expect(cfg.viaStyle.radius).toBeLessThan(cfg.startStyle.radius as number);
    });
});
