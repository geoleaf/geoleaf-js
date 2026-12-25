/**
 * `_applyFeatureVisibilityForLayer` — the LIVE filtering path.
 *
 * It had no direct test (its two consumers mock it wholesale), while the
 * DORMANT native path had ten. The asymmetry being corrected: the dormant
 * gets purged, so the live must first be held.
 *
 * What is at stake here: the choice between the GPU filter by id
 * (`setLayerFilter`, zero re-tiling) and resending the data (`setData`).
 * Picking the wrong branch breaks no test today — it breaks cluster
 * counters, or filters the wrong features when ids are not unique.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Mock } from "vitest";
import type { GeoJSONFeature } from "../../src/kernel/geojson/geojson-types.js";
import type { GeoJSONLayerEntry } from "../../src/kernel/geojson/core-types.js";
const state: { layers: Map<string, unknown>; adapter: Record<string, unknown> | null } = {
    layers: new Map(),
    adapter: null,
};
vi.mock("../../src/kernel/geojson/shared.ts", () => ({
    GeoJSONShared: {
        get state() {
            return state;
        },
    },
}));
import { _applyFeatureVisibilityForLayer } from "../../src/kernel/geojson/geojson-filter.js";

const feat = (id: unknown, props: Record<string, unknown> = {}): GeoJSONFeature => ({
    type: "Feature",
    properties: { id, ...props },
    geometry: { type: "Point", coordinates: [0, 0] },
});
const newStats = () => ({ filtered: 0, total: 0, visible: 0, shownTotal: 0, shownVisible: 0 });
const passAll = () => true;
const passNone = () => false;

/** Reads the i-th recorded call of a mock; throws when there is none. */
function callAt<T extends unknown[]>(calls: T[], i: number): T {
    const call = calls[i];
    if (call === undefined) throw new Error(`no call #${i}`);
    return call;
}

describe("geojson-filter — _applyFeatureVisibilityForLayer (chemin vivant)", () => {
    let setLayerFilter: Mock<(id: string, expr: unknown) => void>;
    let updateLayerData: Mock<(id: string, data: unknown) => void>;

    beforeEach(() => {
        setLayerFilter = vi.fn<(id: string, expr: unknown) => void>();
        updateLayerData = vi.fn<(id: string, data: unknown) => void>();
        state.adapter = { setLayerFilter, updateLayerData };
        state.layers = new Map();
    });

    // The re-feed is a write like any other: its points lost their icons if handed over bare.
    it("🛑 un sous-ensemble renvoyé au moteur garde ses icônes, le magasin n'en sait rien", () => {
        const w = globalThis as { GeoLeaf?: unknown };
        w.GeoLeaf = {
            Taxonomy: { resolvePoiIcon: () => ({ useIcon: true, symbolId: "poi-musee" }) },
        };
        // No id: the subset can only be written, not filtered by the engine.
        const kept = feat(undefined);
        const layer = {
            config: { showIconsOnMap: true },
            features: [kept],
        } as unknown as GeoJSONLayerEntry;
        state.layers.set("l", layer);
        try {
            _applyFeatureVisibilityForLayer(layer, passAll, "l", newStats());
        } finally {
            delete w.GeoLeaf;
        }
        const written = callAt(updateLayerData.mock.calls, 0)[1] as { features: GeoJSONFeature[] };
        expect(written.features[0]?.properties?.["symbolId"]).toBe("poi-musee");
        expect(kept.properties).not.toHaveProperty("symbolId");
    });

    describe("comptes des couches affichées", () => {
        it("🛑 une couche masquée est filtrée mais ne compte pas dans les comptes affichés", () => {
            const shown = {
                geometryType: "point",
                features: [feat("a"), feat("b")],
            } as GeoJSONLayerEntry;
            const hidden = {
                geometryType: "point",
                features: [feat("c"), feat("d"), feat("e")],
                _visibility: { logicalState: false },
            } as GeoJSONLayerEntry;
            const stats = newStats();
            const keepA = (f: GeoJSONFeature) =>
                (f.properties as Record<string, unknown>).id !== "b";
            _applyFeatureVisibilityForLayer(shown, keepA, "shown", stats);
            _applyFeatureVisibilityForLayer(hidden, keepA, "hidden", stats);

            expect(stats).toEqual({
                filtered: 1,
                total: 5,
                visible: 4,
                shownTotal: 2,
                shownVisible: 1,
            });
            // Filtered all the same, so it reappears filtered.
            expect(setLayerFilter).toHaveBeenCalledTimes(2);
        });

        it("une couche sans état logique suit son drapeau `visible`", () => {
            const stats = newStats();
            _applyFeatureVisibilityForLayer(
                {
                    geometryType: "point",
                    features: [feat("a")],
                    visible: false,
                } as GeoJSONLayerEntry,
                passAll,
                "lyr",
                stats
            );
            expect(stats.shownTotal).toBe(0);
            _applyFeatureVisibilityForLayer(
                { geometryType: "point", features: [feat("b")] } as GeoJSONLayerEntry,
                passAll,
                "lyr2",
                stats
            );
            expect(stats.shownTotal).toBe(1);
        });
    });

    describe("chemin GPU par id (ids uniques, non clusterisé)", () => {
        it("pousse une expression match sur les ids visibles", () => {
            const layer = {
                geometryType: "point",
                features: [feat("a"), feat("b"), feat("c")],
            } as GeoJSONLayerEntry;
            const stats = newStats();
            _applyFeatureVisibilityForLayer(
                layer,
                (f) => (f.properties as Record<string, unknown>).id !== "b",
                "lyr",
                stats
            );

            expect(updateLayerData).not.toHaveBeenCalled();
            const [id, expr] = callAt(setLayerFilter.mock.calls, 0);
            expect(id).toBe("lyr");
            expect(expr).toEqual(["match", ["to-string", ["get", "id"]], ["a", "c"], true, false]);
        });

        it("efface le filtre (null) quand tout est visible", () => {
            const layer = {
                geometryType: "point",
                features: [feat("a"), feat("b")],
            } as GeoJSONLayerEntry;
            _applyFeatureVisibilityForLayer(layer, passAll, "lyr", newStats());
            expect(setLayerFilter).toHaveBeenCalledWith("lyr", null);
        });

        it("utilise une sentinelle quand rien n'est visible — sinon le filtre s'effacerait", () => {
            const layer = {
                geometryType: "point",
                features: [feat("a"), feat("b")],
            } as GeoJSONLayerEntry;
            _applyFeatureVisibilityForLayer(layer, passNone, "lyr", newStats());
            const [, expr] = callAt(setLayerFilter.mock.calls, 0);
            expect((expr as unknown[])[2]).toEqual(["__geoleaf_filter_none__"]);
        });
    });

    describe("garde cluster — une couche clusterisée doit être ré-alimentée", () => {
        // A GPU `setFilter` would leave the cluster counters frozen on the
        // BEFORE-filter total: the badge would announce 42 for 3 displayed features.
        const CLUSTER_SIGNALS: [string, Record<string, unknown>][] = [
            ["clusterGroup présent", { clusterGroup: {} }],
            ["config.cluster", { config: { cluster: true } }],
            ["config.clustering", { config: { clustering: true } }],
            ["config.clusterRadius", { config: { clusterRadius: 50 } }],
            ["config.disableClusteringAtZoom", { config: { disableClusteringAtZoom: 14 } }],
        ];

        it.each(CLUSTER_SIGNALS)("%s → setData, jamais setLayerFilter", (_label, extra) => {
            const layer = {
                geometryType: "point",
                features: [feat("a"), feat("b")],
                ...extra,
            } as GeoJSONLayerEntry;
            _applyFeatureVisibilityForLayer(
                layer,
                (f) => (f.properties as Record<string, unknown>).id === "a",
                "lyr",
                newStats()
            );
            expect(setLayerFilter).not.toHaveBeenCalled();
            expect(updateLayerData).toHaveBeenCalledWith("lyr", {
                type: "FeatureCollection",
                features: [expect.objectContaining({ properties: { id: "a" } })],
            });
        });

        // The normaliser hoists `clusterRadius` and `disableClusteringAtZoom` to the root of
        // the config and writes the DECISION beside them: with `clustering: false` the
        // parameters say nothing. Both halves in one test — the layer switched off, and the
        // same layer really grouped, which must still be re-fed.
        it("clustering DÉSACTIVÉ, paramètres déclarés → chemin GPU ; la même couche groupée → setData", () => {
            const config = { clustering: false, clusterRadius: 80, disableClusteringAtZoom: 12 };
            const off = {
                geometryType: "point",
                features: [feat("a"), feat("b")],
                config,
            } as GeoJSONLayerEntry;
            _applyFeatureVisibilityForLayer(
                off,
                (f) => (f.properties as Record<string, unknown>).id === "a",
                "off",
                newStats()
            );
            expect(updateLayerData).not.toHaveBeenCalled();
            expect(setLayerFilter).toHaveBeenCalledWith("off", expect.any(Array));

            const grouped = { ...off, clusterGroup: {} };
            _applyFeatureVisibilityForLayer(
                grouped,
                (f) => (f.properties as Record<string, unknown>).id === "a",
                "on",
                newStats()
            );
            expect(updateLayerData).toHaveBeenCalledWith(
                "on",
                expect.objectContaining({ type: "FeatureCollection" })
            );
        });
    });

    describe("fallback id — le filtre GPU exige des ids uniques", () => {
        it("bascule sur setData quand une feature n'a pas d'id", () => {
            const sansId = { type: "Feature", properties: {}, geometry: null } as never;
            const layer = {
                geometryType: "point",
                features: [feat("a"), sansId],
            } as GeoJSONLayerEntry;
            _applyFeatureVisibilityForLayer(layer, passAll, "lyr", newStats());
            expect(setLayerFilter).not.toHaveBeenCalled();
            expect(updateLayerData).toHaveBeenCalled();
        });

        it("bascule sur setData quand deux features partagent un id", () => {
            // Filtering by id would hide the duplicate along with the original.
            const layer = {
                geometryType: "point",
                features: [feat("a"), feat("a")],
            } as GeoJSONLayerEntry;
            _applyFeatureVisibilityForLayer(layer, passAll, "lyr", newStats());
            expect(setLayerFilter).not.toHaveBeenCalled();
            expect(updateLayerData).toHaveBeenCalled();
        });

        it("accepte un id numérique (l'unicité se juge sur la forme string)", () => {
            const layer = {
                geometryType: "point",
                features: [feat(1), feat(2)],
            } as GeoJSONLayerEntry;
            _applyFeatureVisibilityForLayer(layer, passAll, "lyr", newStats());
            expect(setLayerFilter).toHaveBeenCalled();
        });
    });

    describe("géométrie — une couche de lignes se filtre comme les autres", () => {
        // The filter used to skip every line layer unless it declared `search.enabled: true` — a
        // key the profile schema no longer accepts, so no profile could opt a line layer in.
        // The documented contract is geometry-agnostic: a field without `layers` filters them all.
        for (const geometryType of ["line", "linestring", "polyline", "multiline"]) {
            it(`une couche « ${geometryType} » est filtrée`, () => {
                const layer = {
                    geometryType,
                    features: [feat("a"), feat("b")],
                } as GeoJSONLayerEntry;
                const stats = newStats();
                _applyFeatureVisibilityForLayer(layer, passNone, "lyr", stats);

                expect(setLayerFilter).toHaveBeenCalledWith("lyr", [
                    "match",
                    ["to-string", ["get", "id"]],
                    ["__geoleaf_filter_none__"],
                    true,
                    false,
                ]);
                expect(stats).toMatchObject({ total: 2, visible: 0, filtered: 2 });
            });
        }

        it("un bloc `search` résiduel ne soustrait plus une couche au filtre", () => {
            const layer = {
                geometryType: "point",
                config: { search: { enabled: false } },
                features: [feat("a")],
            } as GeoJSONLayerEntry;
            const stats = newStats();
            _applyFeatureVisibilityForLayer(layer, passNone, "lyr", stats);
            expect(setLayerFilter).toHaveBeenCalled();
            expect(stats.filtered).toBe(1);
        });
    });

    describe("comptage et cas limites", () => {
        it("cumule total / visible / filtered", () => {
            const layer = {
                geometryType: "point",
                features: [feat("a"), feat("b"), feat("c")],
            } as GeoJSONLayerEntry;
            const stats = newStats();
            _applyFeatureVisibilityForLayer(
                layer,
                (f) => (f.properties as Record<string, unknown>).id === "a",
                "l",
                stats
            );
            expect(stats).toMatchObject({ total: 3, visible: 1, filtered: 2 });
        });

        it("ne touche à rien quand la couche n'a aucune feature", () => {
            _applyFeatureVisibilityForLayer(
                { geometryType: "point", features: [] } as never,
                passAll,
                "l",
                {
                    ...newStats(),
                }
            );
            expect(setLayerFilter).not.toHaveBeenCalled();
            expect(updateLayerData).not.toHaveBeenCalled();
        });

        it("ne throw pas sans adaptateur, mais compte quand même", () => {
            state.adapter = null;
            const stats = newStats();
            const layer = { geometryType: "point", features: [feat("a")] } as GeoJSONLayerEntry;
            expect(() => _applyFeatureVisibilityForLayer(layer, passAll, "l", stats)).not.toThrow();
            expect(stats.total).toBe(1);
        });

        it("ne throw pas si l'adaptateur n'expose aucune des deux opérations", () => {
            state.adapter = {};
            const layer = {
                geometryType: "point",
                features: [feat("a"), feat("b")],
            } as GeoJSONLayerEntry;
            expect(() =>
                _applyFeatureVisibilityForLayer(layer, passNone, "l", newStats())
            ).not.toThrow();
        });
    });
});
