/**
 * R5 — Tests app/init-features.ts (initBasemaps, initGeoJSON).
 */
import { vi, describe, it, expect, beforeEach } from "vitest";

/** Element `i` of `arr`; throws when absent, as the untyped read did on the next access. */
function at<T>(arr: readonly T[], i: number): T {
    const v = arr[i];
    if (v === undefined) throw new TypeError(`no element at index ${i}`);
    return v;
}
("use strict");

import { initBasemaps, initGeoJSON } from "../../src/app/init-features.js";

describe("app/init-features (R5)", () => {
    const AppLog = {
        log: vi.fn(),
        warn: vi.fn(),
        info: vi.fn(),
    };
    const map = { fitBounds: vi.fn(), on: vi.fn() };

    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe("initBasemaps", () => {
        it("ne fait rien si BaseLayers absent", () => {
            initBasemaps({ GeoLeaf: {}, cfg: {}, map, AppLog } as never);
            expect(AppLog.warn).toHaveBeenCalledWith("BaseLayers module not found.");
        });
        it("calls baseLayersModule.init avec basemaps du cfg", () => {
            const initFn = vi.fn();
            const GeoLeaf = { BaseLayers: { init: initFn } };
            const cfg = {
                basemaps: {
                    street: {
                        id: "street",
                        label: "Street",
                        url: "https://tile.example/{z}/{x}/{y}.png",
                        defaultBasemap: true,
                    },
                },
                ui: {},
            };
            initBasemaps({ GeoLeaf, cfg, map, AppLog } as never);
            expect(initFn).toHaveBeenCalledWith(
                expect.objectContaining({
                    map,
                    activeKey: "street",
                    baselayers: expect.any(Object),
                })
            );
        });
    });

    describe("initBasemaps — fond actif", () => {
        // The defaults are registered only when the profile declares no basemap: falling back
        // to `street` would name a basemap the profile never declared.
        it("sans `defaultBasemap`, active le premier fond déclaré", () => {
            const initFn = vi.fn();
            const GeoLeaf = { BaseLayers: { init: initFn } };
            const cfg = {
                basemaps: {
                    plan: { id: "plan", label: "Plan", url: "https://a.example/{z}/{x}/{y}.png" },
                    ortho: {
                        id: "ortho",
                        label: "Ortho",
                        url: "https://b.example/{z}/{x}/{y}.png",
                    },
                },
            };
            initBasemaps({ GeoLeaf, cfg, map, AppLog } as never);
            expect(at(at(initFn.mock.calls, 0), 0).activeKey).toBe("plan");
        });
        it("`defaultBasemap` l'emporte sur l'ordre de déclaration", () => {
            const initFn = vi.fn();
            const GeoLeaf = { BaseLayers: { init: initFn } };
            const cfg = {
                basemaps: {
                    plan: { id: "plan", url: "https://a.example/{z}/{x}/{y}.png" },
                    ortho: {
                        id: "ortho",
                        url: "https://b.example/{z}/{x}/{y}.png",
                        defaultBasemap: true,
                    },
                },
            };
            initBasemaps({ GeoLeaf, cfg, map, AppLog } as never);
            expect(at(at(initFn.mock.calls, 0), 0).activeKey).toBe("ortho");
        });
        it("sans fond déclaré, laisse `init` choisir parmi les défauts", () => {
            const initFn = vi.fn();
            initBasemaps({
                GeoLeaf: { BaseLayers: { init: initFn } },
                cfg: {},
                map,
                AppLog,
            } as never);
            expect(at(at(initFn.mock.calls, 0), 0).activeKey).toBeUndefined();
        });
    });

    describe("initGeoJSON", () => {
        // F0/S8: GeoLeaf.GeoJSON.init() + loadFromActiveProfile were moved to
        // GeoJSONModule.init() (see geojson-module.test.ts). initGeoJSON now only wires
        // the boot toast + the ThemeSelector / LayerManager pipeline.
        it("enregistre map.on geoleaf:geojson:layers-loaded et showNotification", () => {
            const initFn = vi.fn();
            const onFn = vi.fn();
            const mapWithOn = { ...map, on: onFn };
            const showNotification = vi.fn();
            const GeoLeaf = { GeoJSON: { init: initFn } };
            initGeoJSON({
                GeoLeaf,
                _cfg: {},
                map: mapWithOn,
                AppLog,
                _app: { showNotification },
            } as never);
            expect(onFn).toHaveBeenCalledWith(
                "geoleaf:geojson:layers-loaded",
                expect.any(Function)
            );
            const handler = at(onFn.mock.calls, 0)[1];
            // The shape REALLY emitted. `loader/profile.ts` does
            // `map.fire(type, { count, layers })`, and MapLibre merges the
            // payload at the event object's first level; the adapter does not re-wrap it.
            handler({ count: 2, layers: ["a", "b"] });
            expect(showNotification).toHaveBeenCalledWith("2 GeoJSON layers loaded", 3000);
        });

        // 🛑 This case is the fix's REASON, and worth guarding explicitly.
        // The test above fed the handler `{ detail: { count } }` — the DOM
        // `CustomEvent` shape, which nothing in this chain produces. It thus
        // passed green while the boot toast never showed in production: a
        // test encoding its author's belief rather than the emitter's contract.
        it("n'affiche RIEN sur une enveloppe `detail` — la forme que personne n'émet", () => {
            const onFn = vi.fn();
            const showNotification = vi.fn();
            initGeoJSON({
                GeoLeaf: { GeoJSON: { init: vi.fn() } },
                _cfg: {},
                map: { ...map, on: onFn },
                AppLog,
                _app: { showNotification },
            } as never);
            const handler = at(onFn.mock.calls, 0)[1];
            handler({ detail: { count: 2 } });
            expect(showNotification).not.toHaveBeenCalled();
        });

        it("ne notifie pas si `count` n'est pas un nombre", () => {
            const onFn = vi.fn();
            const showNotification = vi.fn();
            initGeoJSON({
                GeoLeaf: { GeoJSON: { init: vi.fn() } },
                _cfg: {},
                map: { ...map, on: onFn },
                AppLog,
                _app: { showNotification },
            } as never);
            const handler = at(onFn.mock.calls, 0)[1];
            handler({ count: "2" });
            handler({});
            handler(undefined);
            expect(showNotification).not.toHaveBeenCalled();
        });
    });

    describe("initBasemaps — branches supplémentaires", () => {
        it("utilise GeoLeaf.Baselayers (lowercase b) si BaseLayers absent", () => {
            const initFn = vi.fn();
            const GeoLeaf = { Baselayers: { init: initFn } };
            initBasemaps({ GeoLeaf, cfg: {}, map, AppLog } as never);
            expect(initFn).toHaveBeenCalled();
        });
        it("propage type, style, attribution, minZoom, maxZoom dans baselayers", () => {
            const initFn = vi.fn();
            const GeoLeaf = { BaseLayers: { init: initFn } };
            const cfg = {
                basemaps: {
                    vector: {
                        id: "vector",
                        label: "Vector",
                        url: "u",
                        type: "vector",
                        style: "maplibre://s",
                        attribution: "© maps",
                        minZoom: 2,
                        maxZoom: 18,
                        defaultBasemap: true,
                    },
                },
            };
            initBasemaps({ GeoLeaf, cfg, map, AppLog } as never);
            const entry = at(at(initFn.mock.calls, 0), 0).baselayers.vector;
            expect(entry.type).toBe("vector");
            expect(entry.style).toBe("maplibre://s");
            expect(entry.attribution).toBe("© maps");
            expect(entry.minZoom).toBe(2);
            expect(entry.maxZoom).toBe(18);
        });
        // A profile basemap reaches the registry through this function ONLY: a block it does
        // not hand over never exists for the kernel, whatever the schema accepts.
        it.each([
            ["terrain", { enabled: true, demUrl: "https://dem.example.com/{z}/{x}/{y}.png" }],
            ["wmts", { getCapabilitiesUrl: "https://wmts.example.com/caps.xml", layer: "plan" }],
            ["hillshade", { demUrl: "https://dem.example.com/{z}/{x}/{y}.png", exaggeration: 0.4 }],
            ["imageSource", { url: "https://img.example.com/a.png", coordinates: [] }],
            ["wms", { url: "https://wms.example.com/ows", layers: "plan" }],
            ["sky", { skyColor: "#1a2b3c", fogGroundBlend: 0.7 }],
            // `false` is a declaration: it turns the sky off on that basemap.
            ["sky", false],
        ])("transmet le bloc `%s` d'un fond de profil", (block, value) => {
            const initFn = vi.fn();
            const GeoLeaf = { BaseLayers: { init: initFn } };
            const cfg = { basemaps: { fond: { id: "fond", label: "Fond", [block]: value } } };
            initBasemaps({ GeoLeaf, cfg, map, AppLog } as never);
            const entry = at(at(initFn.mock.calls, 0), 0).baselayers.fond;
            expect(entry[block]).toBe(value);
        });
        it("ne pose aucune clé pour un bloc que le fond ne déclare pas", () => {
            // `registerBaseLayer` shallow-merges over a default of the same key: a key set to
            // `undefined` would erase the block the default carried.
            const initFn = vi.fn();
            const GeoLeaf = { BaseLayers: { init: initFn } };
            const cfg = { basemaps: { fond: { id: "fond", label: "Fond", url: "u" } } };
            initBasemaps({ GeoLeaf, cfg, map, AppLog } as never);
            const entry = at(at(initFn.mock.calls, 0), 0).baselayers.fond;
            for (const block of ["terrain", "wmts", "hillshade", "imageSource", "wms", "sky"]) {
                expect(block in entry).toBe(false);
            }
        });
        it("transmet le ciel de la carte (`map.sky`) au registre des fonds", () => {
            const initFn = vi.fn();
            const GeoLeaf = { BaseLayers: { init: initFn } };
            const sky = { skyColor: "#102030", atmosphereBlend: 0.4 };
            initBasemaps({ GeoLeaf, cfg: { map: { sky }, basemaps: {} }, map, AppLog } as never);
            expect(at(at(initFn.mock.calls, 0), 0).sky).toBe(sky);
        });
        it("warn si BaseLayers.init throw", () => {
            const GeoLeaf = {
                BaseLayers: {
                    init: vi.fn().mockImplementation(() => {
                        throw new Error("boom");
                    }),
                },
            };
            initBasemaps({ GeoLeaf, cfg: { basemaps: {} }, map, AppLog } as never);
            expect(AppLog.warn).toHaveBeenCalledWith(
                expect.stringContaining("BaseLayers.init threw"),
                expect.any(Error)
            );
        });
    });

    describe("initGeoJSON — branches supplémentaires", () => {
        it("count === 1 → message '1 GeoJSON layer loaded'", () => {
            const onFn = vi.fn();
            const mapWithOn = { ...map, on: onFn };
            const showNotification = vi.fn();
            const GeoLeaf = { GeoJSON: { init: vi.fn() } };
            initGeoJSON({
                GeoLeaf,
                _cfg: {},
                map: mapWithOn,
                AppLog,
                _app: { showNotification },
            } as never);
            const handler = at(onFn.mock.calls, 0)[1];
            handler({ count: 1 }); // shape really emitted, not `detail`
            expect(showNotification).toHaveBeenCalledWith("1 GeoJSON layer loaded", 3000);
        });
        it("handler sans count valide — showNotification pas appelé", () => {
            const onFn = vi.fn();
            const mapWithOn = { ...map, on: onFn };
            const showNotification = vi.fn();
            const GeoLeaf = { GeoJSON: { init: vi.fn() } };
            initGeoJSON({
                GeoLeaf,
                _cfg: {},
                map: mapWithOn,
                AppLog,
                _app: { showNotification },
            } as never);
            const handler = at(onFn.mock.calls, 0)[1];
            handler({}); // `{ detail: {} }` passed for the wrong reason
            expect(showNotification).not.toHaveBeenCalled();
        });
        // F2/S8: the ThemeSelector.init pipeline (warn-if-absent, containers guard, init
        // call, init catch) moved from initGeoJSON to the theme-selector capability
        // lifecycle — covered by __tests__/capabilities/theme-selector/lifecycle.test.ts.
        it("buildLoadAllConfigsPromise avec GeoJSONLoader et activeProfile", async () => {
            const loadAll = vi.fn().mockResolvedValue([]);
            const GeoLeaf = {
                GeoJSON: { init: vi.fn() },
                _GeoJSONLoader: { loadAllLayersConfigsForLayerManager: loadAll },
                Config: {
                    getActiveProfile: vi.fn().mockReturnValue({ id: "p1" }),
                    getActiveProfileId: vi.fn().mockReturnValue("p1"),
                },
                ThemeSelector: null,
            };
            initGeoJSON({ GeoLeaf, _cfg: {}, map, AppLog, _app: {} } as never);
            await new Promise((r) => setTimeout(r, 0));
            expect(loadAll).toHaveBeenCalledWith({ id: "p1" });
        });
        it("buildLoadAllConfigsPromise catch → AppLog.warn sur erreur chargement", async () => {
            const loadAll = vi.fn().mockRejectedValue(new Error("load error"));
            const GeoLeaf = {
                GeoJSON: { init: vi.fn() },
                _GeoJSONLoader: { loadAllLayersConfigsForLayerManager: loadAll },
                Config: {
                    getActiveProfile: vi.fn().mockReturnValue({ id: "p1" }),
                    getActiveProfileId: vi.fn().mockReturnValue("p1"),
                },
                ThemeSelector: null,
            };
            initGeoJSON({ GeoLeaf, _cfg: {}, map, AppLog, _app: {} } as never);
            await new Promise((r) => setTimeout(r, 50));
            expect(AppLog.warn).toHaveBeenCalledWith(
                "Error loading layer configs:",
                expect.any(Error)
            );
        });
        it("geoleaf:theme:applied event → populateLayerManagerWithAllConfigs", async () => {
            const populateLayerManagerWithAllConfigs = vi.fn();
            const GeoLeaf = {
                GeoJSON: { init: vi.fn() },
                Config: {
                    getActiveProfile: vi.fn().mockReturnValue(null),
                    getActiveProfileId: vi.fn().mockReturnValue("p1"),
                },
                _GeoJSONLayerManager: { populateLayerManagerWithAllConfigs },
            };
            const primary = document.createElement("div");
            primary.id = "gl-theme-primary-container";
            const secondary = document.createElement("div");
            secondary.id = "gl-theme-secondary-container";
            document.body.appendChild(primary);
            document.body.appendChild(secondary);

            initGeoJSON({ GeoLeaf, _cfg: {}, map, AppLog, _app: {} } as never);
            await new Promise((r) => setTimeout(r, 50));

            populateLayerManagerWithAllConfigs.mockClear();
            document.dispatchEvent(new Event("geoleaf:theme:applied"));
            expect(populateLayerManagerWithAllConfigs).toHaveBeenCalledWith(null);

            primary.remove();
            secondary.remove();
        });
    });
});
