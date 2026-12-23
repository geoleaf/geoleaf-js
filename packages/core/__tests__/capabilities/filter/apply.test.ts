/**
 * `capabilities/filter/apply` — the LIVE filtering pipeline.
 *
 * No direct test until now: its only two consumers (`contract.test.ts`,
 * `lifecycle.test.js`) `vi.mock` it wholesale. The dormant native path
 * (`taxonomy-options.ts` + `engine/native.ts`) had 10 tests — that imbalance
 * is what gets settled: the dormant leaves, the live gets held.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
    FilterConfig,
    FilterFieldDescriptor,
} from "../../../src/capabilities/filter/types.js";

const filterFeatures = vi.hoisted(() => vi.fn());
const getFeatures = vi.hoisted(() => vi.fn((): unknown[] => []));
vi.mock("../../../src/kernel/geojson/core.js", () => ({
    GeoJSONCore: { filterFeatures, getFeatures },
}));

const dispatchGeoLeafEvent = vi.hoisted(() => vi.fn());
vi.mock("../../../src/kernel/events/event-bus.js", () => ({ dispatchGeoLeafEvent }));

const readActiveFilter = vi.hoisted(() => vi.fn((): unknown[] => []));
vi.mock("../../../src/capabilities/filter/panel/state.js", () => ({ readActiveFilter }));

import {
    applyActiveFilterToSources,
    applyFilterFromPanel,
    resolveOptionsWithData,
} from "../../../src/capabilities/filter/apply.js";
import { renderFilterPanel } from "../../../src/capabilities/filter/panel/render.js";

/** The fr label (`getLabel` falls back to fr when i18n has not been initialised). */
const NO_MATCH = "Aucune entité ne correspond aux filtres";

/** Element `i` of `arr`, throwing when absent (keeps the original assertion's failure mode). */
function at<T>(arr: readonly T[], i: number): T {
    const v = arr[i];
    if (v === undefined) throw new TypeError(`no element at index ${i}`);
    return v;
}

describe("capabilities/filter/apply — applyActiveFilterToSources", () => {
    beforeEach(() => {
        filterFeatures.mockClear();
        getFeatures.mockClear();
        dispatchGeoLeafEvent.mockClear();
        readActiveFilter.mockReset().mockReturnValue([]);
    });

    it("filtre TOUTES les couches en un seul passage, sans seau de géométrie", () => {
        // Three passes by geometry bucket left out every layer whose kind was none of the three
        // canonical names — `mixed`, `unknown` (a layer created empty, filled later) — while the
        // predicate never depended on geometry. One pass reaches every loaded layer.
        applyActiveFilterToSources([]);
        expect(filterFeatures).toHaveBeenCalledTimes(1);
        expect(at(filterFeatures.mock.calls, 0)[1]?.geometryType).toBeUndefined();
    });

    it("passe un prédicat qui reçoit (feature, layerId) — le scope `layers` en dépend", () => {
        // `featurePasses` honours the per-layer scope: without the layerId, a
        // scoped field would apply to every layer.
        applyActiveFilterToSources([
            {
                descriptor: { id: "f1", kind: "boolean", field: "actif", layers: ["lyr-a"] },
                bool: true,
            },
        ]);
        const predicate = at(filterFeatures.mock.calls, 0)[0];
        const refuse = { type: "Feature", properties: { actif: false } };
        // In scope: the field constrains → the feature is rejected.
        expect(predicate(refuse, "lyr-a")).toBe(false);
        // Out of scope: the field does not apply → the feature passes regardless.
        expect(predicate(refuse, "lyr-b")).toBe(true);
    });

    it("le prédicat rejette une feature qui ne satisfait pas le champ actif", () => {
        applyActiveFilterToSources([
            { descriptor: { id: "f1", kind: "boolean", field: "actif" }, bool: true },
        ]);
        const predicate = at(filterFeatures.mock.calls, 0)[0];
        expect(predicate({ type: "Feature", properties: { actif: true } }, "lyr")).toBe(true);
        expect(predicate({ type: "Feature", properties: { actif: false } }, "lyr")).toBe(false);
    });

    it("rend les comptes du noyau — ce qu'il a jugé et ce qu'il a gardé", () => {
        filterFeatures.mockReturnValueOnce({ filtered: 5, total: 5, visible: 0 });
        expect(applyActiveFilterToSources([])).toEqual({ total: 5, visible: 0 });
    });

    it("🛑 compte les seules couches affichées quand le noyau les distingue", () => {
        // "188 of 278 features" on the France theme: the 177 countries of a hidden world layer
        // were counted.
        filterFeatures.mockReturnValueOnce({
            filtered: 268,
            total: 278,
            visible: 188,
            shownTotal: 101,
            shownVisible: 11,
        });
        expect(applyActiveFilterToSources([])).toEqual({ total: 101, visible: 11 });
    });

    it("ne fait rien si le noyau GeoJSON n'expose pas la couture, et ne rend aucun compte", async () => {
        vi.resetModules();
        vi.doMock("../../../src/kernel/geojson/core.js", () => ({ GeoJSONCore: {} }));
        const mod = await import("../../../src/capabilities/filter/apply.ts");
        expect(() => mod.applyActiveFilterToSources([])).not.toThrow();
        expect(mod.applyActiveFilterToSources([])).toBeNull();
        vi.doUnmock("../../../src/kernel/geojson/core.js");
        vi.resetModules();
    });
});

describe("capabilities/filter/apply — applyFilterFromPanel", () => {
    beforeEach(() => {
        filterFeatures.mockClear();
        dispatchGeoLeafEvent.mockClear();
        readActiveFilter.mockReset().mockReturnValue([]);
    });

    it("lit le panneau, applique, puis notifie — dans cet ordre", () => {
        const config = { fields: [] as FilterFieldDescriptor[] } as FilterConfig;
        const panel = null;
        applyFilterFromPanel(panel, config);

        expect(readActiveFilter).toHaveBeenCalledWith(panel, config);
        expect(filterFeatures).toHaveBeenCalledTimes(1);
        expect(dispatchGeoLeafEvent).toHaveBeenCalledWith("geoleaf:filters:applied", {
            reason: "filter",
        });
    });

    // A pass replayed because a layer was written says so: a listener that reloads its data on
    // every pass would otherwise rewrite the layer, hence replay the pass, without end.
    it("dit la cause de la passe : `data` quand elle est rejouée sur des données neuves", () => {
        applyFilterFromPanel(
            null,
            { fields: [] as FilterFieldDescriptor[] } as FilterConfig,
            "data"
        );
        expect(dispatchGeoLeafEvent).toHaveBeenCalledWith("geoleaf:filters:applied", {
            reason: "data",
        });
    });

    it("fait passer la sélection par expandActiveFilter — la moitié VIVANTE de taxonomy-options.ts", () => {
        // Ticking a category must filter on it. (The parent → children
        // expansion requires the taxonomy capability mounted; without it, the
        // selection passes as-is — enough to prove the pipeline does cross
        // `expandActiveFilter`.)
        readActiveFilter.mockReturnValue([
            {
                descriptor: { id: "cat", kind: "taxonomy", field: "categorie" },
                values: ["hebergement"],
            },
        ]);
        applyFilterFromPanel(null, {
            fields: [{ id: "cat", kind: "taxonomy", field: "categorie" }],
        } as FilterConfig);
        const predicate = at(filterFeatures.mock.calls, 0)[0];
        expect(predicate({ type: "Feature", properties: { categorie: "hebergement" } }, "l")).toBe(
            true
        );
        expect(predicate({ type: "Feature", properties: { categorie: "autre" } }, "l")).toBe(false);
    });
});

describe("capabilities/filter/apply — le panneau dit quand le filtre ne garde rien", () => {
    // A filter that keeps nothing hides every feature: without a word, an empty map cannot be
    // told from a failure. The kernel counts what it judged and kept; the panel says it.
    let panel: HTMLElement;
    const status = () => panel.querySelector(".gl-filter-panel__status") as Element;

    beforeEach(() => {
        filterFeatures.mockReset();
        dispatchGeoLeafEvent.mockClear();
        // One active field: the panel reports what a filter does, and a filter must be active.
        readActiveFilter.mockReset().mockReturnValue([
            {
                descriptor: { id: "cat", kind: "taxonomy", field: "categorie" },
                values: ["hebergement"],
            },
        ]);
        panel = renderFilterPanel({ fields: [] as FilterFieldDescriptor[] } as FilterConfig);
    });

    // Decided 02/12/2026: after « Réinitialiser » the panel said « 7 302 entités sur 7 302
    // correspondent aux filtres » while it says nothing on opening. No active filter, no count.
    it("se tait quand aucun filtre n'est actif — après réinitialisation comme à l'ouverture", () => {
        filterFeatures.mockReturnValueOnce({ filtered: 2, total: 5, visible: 3 });
        applyFilterFromPanel(panel, { fields: [] as FilterFieldDescriptor[] } as FilterConfig);
        expect(status().textContent).not.toBe("");

        readActiveFilter.mockReturnValue([]);
        filterFeatures.mockReturnValueOnce({ filtered: 0, total: 7302, visible: 7302 });
        applyFilterFromPanel(panel, { fields: [] as FilterFieldDescriptor[] } as FilterConfig);
        expect(status().textContent).toBe("");
        // Still applied: the reset must show every feature again.
        expect(filterFeatures).toHaveBeenCalledTimes(2);
    });

    it("pose le message quand des entités ont été jugées et qu'aucune n'est gardée", () => {
        filterFeatures.mockReturnValueOnce({ filtered: 5, total: 5, visible: 0 });
        applyFilterFromPanel(panel, { fields: [] as FilterFieldDescriptor[] } as FilterConfig);
        expect(status().textContent).toBe(NO_MATCH);
        // A live region: the text change is what a screen reader announces.
        expect(status().getAttribute("role")).toBe("status");
    });

    // 🛑 Decided 02/12/2026: the panel says how many features remain, not only when none does —
    // a filter that acts (≈ 10 800 → ≈ 2 500 rendered) said nothing at all.
    it("dit combien d'entités restent quand au moins une est gardée", () => {
        filterFeatures.mockReturnValueOnce({ filtered: 2, total: 5, visible: 3 });
        applyFilterFromPanel(panel, { fields: [] as FilterFieldDescriptor[] } as FilterConfig);
        expect(status().textContent).toBe("3 entités sur 5 correspondent aux filtres");
    });

    it("se tait quand rien n'a été jugé — rien de chargé, ou des tuiles seulement", () => {
        // Zero judged is not the filter's doing: a vector-tile layer keeps no feature in memory
        // and stays whole under the filter, and an app with nothing loaded has nothing to hide.
        filterFeatures.mockReturnValueOnce({ filtered: 0, total: 0, visible: 0 });
        applyFilterFromPanel(panel, { fields: [] as FilterFieldDescriptor[] } as FilterConfig);
        expect(status().textContent).toBe("");
    });

    it("remplace le message par le décompte à l'application suivante qui garde des entités", () => {
        filterFeatures.mockReturnValueOnce({ filtered: 5, total: 5, visible: 0 });
        applyFilterFromPanel(panel, { fields: [] as FilterFieldDescriptor[] } as FilterConfig);
        expect(status().textContent).toBe(NO_MATCH);

        filterFeatures.mockReturnValueOnce({ filtered: 0, total: 12000, visible: 2500 });
        applyFilterFromPanel(panel, { fields: [] as FilterFieldDescriptor[] } as FilterConfig);
        expect(status().textContent).toMatch(
            /^2\s500 entités sur 12\s000 correspondent aux filtres$/
        );
    });

    it("n'écrit rien sans comptes, et n'empêche ni l'application ni le signal", () => {
        filterFeatures.mockReturnValueOnce(undefined);
        expect(() =>
            applyFilterFromPanel(panel, { fields: [] as FilterFieldDescriptor[] } as FilterConfig)
        ).not.toThrow();
        expect(status().textContent).toBe("");
        expect(dispatchGeoLeafEvent).toHaveBeenCalledWith("geoleaf:filters:applied", {
            reason: "filter",
        });
    });

    it("n'échoue pas sans panneau monté", () => {
        filterFeatures.mockReturnValueOnce({ filtered: 5, total: 5, visible: 0 });
        expect(() =>
            applyFilterFromPanel(null, { fields: [] as FilterFieldDescriptor[] } as FilterConfig)
        ).not.toThrow();
        expect(dispatchGeoLeafEvent).toHaveBeenCalledWith("geoleaf:filters:applied", {
            reason: "filter",
        });
    });
});

describe("capabilities/filter/apply — resolveOptionsWithData", () => {
    beforeEach(() => {
        getFeatures.mockReset().mockReturnValue([]);
    });

    it("dérive les options d'un champ tag `auto` depuis les features réelles", () => {
        getFeatures.mockReturnValue([
            { type: "Feature", properties: { tags: "plage" } },
            { type: "Feature", properties: { tags: "montagne" } },
            { type: "Feature", properties: { tags: "plage" } },
        ]);
        const options = resolveOptionsWithData({
            fields: [{ id: "t", kind: "tag", field: "tags", options: "auto" }],
        } as FilterConfig);
        expect(options.t?.values?.map((v) => v.value).sort()).toEqual(["montagne", "plage"]);
    });

    it("restreint la collecte aux couches visées par le champ", () => {
        resolveOptionsWithData({
            fields: [{ id: "t", kind: "tag", field: "tags", options: "auto", layers: ["lyr-a"] }],
        } as FilterConfig);
        expect(getFeatures).toHaveBeenCalledWith({ layerIds: ["lyr-a"] });
    });

    it("ne collecte rien pour un champ tag à options déclarées", () => {
        const options = resolveOptionsWithData({
            fields: [{ id: "t", kind: "tag", field: "tags", options: ["plage", "montagne"] }],
        } as FilterConfig);
        expect(getFeatures).not.toHaveBeenCalled();
        expect(options.t?.values?.map((v) => v.value)).toEqual(["plage", "montagne"]);
    });
});
