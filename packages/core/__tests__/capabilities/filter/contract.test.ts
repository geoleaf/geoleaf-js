/**
 * Unit tests — capabilities/filter/public-api.ts serialisation contract (S13).
 *
 * The `GeoLeaf.Filter` facade delegates to the capability modules: getActiveFilter
 * reads the mounted panel, applyFilter writes it + applies + notifies, reset/applyNow
 * drive the apply pipeline, proximity delegates. The apply pipeline and proximity
 * module are mocked (unit isolation from GeoJSONCore / the map).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { viewsOf } from "./views.js";
import type { FilterConfig } from "../../../src/capabilities/filter/types.js";
import type { OptionsByField } from "../../../src/capabilities/filter/panel/render.js";

const { configGet } = vi.hoisted(() => ({ configGet: vi.fn() }));
const { applyToSources, applyFromPanel } = vi.hoisted(() => ({
    applyToSources: vi.fn(),
    applyFromPanel: vi.fn(),
}));
const { setRadius, toggleToolbar, resetProximity } = vi.hoisted(() => ({
    setRadius: vi.fn(),
    toggleToolbar: vi.fn((..._a: unknown[]) => true),
    resetProximity: vi.fn(),
}));

const sayActive = vi.fn();
vi.mock("../../../src/kernel/config/config-primitives.js", () => ({
    Config: { get: (...a: unknown[]) => configGet(...a) },
}));
vi.mock("../../../src/capabilities/filter/apply.js", () => ({
    applyActiveFilterToSources: (...a: unknown[]) => applyToSources(...a),
    applyFilterFromPanel: (...a: unknown[]) => applyFromPanel(...a),
    sayActiveFilters: (n: number) => sayActive(n),
}));
vi.mock("../../../src/capabilities/filter/panel/proximity/proximity.js", () => ({
    FilterPanelProximity: {
        setProximityRadius: (...a: unknown[]) => setRadius(...a),
        toggleProximityToolbar: (...a: unknown[]) => toggleToolbar(...a),
        resetProximity: (...a: unknown[]) => resetProximity(...a),
        placeProximity: vi.fn(),
    },
}));

const { renderFilterPanel } = await import("../../../src/capabilities/filter/panel/render.ts");
const { forgetPending } = await import("../../../src/capabilities/filter/pending-state.ts");
const { buildPublicApi } = await import("../../../src/capabilities/filter/public-api.ts");

const CONFIG: FilterConfig = {
    enabled: true,
    fields: [
        { id: "searchText", kind: "text" },
        { id: "tags", kind: "tag", field: "attributes.tags" },
        { id: "surface", kind: "range", field: "surface", min: 0, max: 100 },
    ],
};
const OPTIONS: OptionsByField = { tags: { values: [{ value: "free" }] } };

function mountPanel() {
    const p = renderFilterPanel(viewsOf(CONFIG, OPTIONS));
    document.body.appendChild(p);
    return p;
}

afterEach(() => {
    forgetPending();
    document.body.innerHTML = "";
    vi.clearAllMocks();
});

describe("GeoLeaf.Filter — serialisation contract", () => {
    it("getActiveFilter() reads the mounted panel as a serialisable state", () => {
        configGet.mockReturnValue(CONFIG);
        const p = mountPanel();
        (
            p.querySelector(
                '[data-gl-filter-id="searchText"] input[type="text"]'
            ) as HTMLInputElement
        ).value = "abc";
        (
            p.querySelector('.gl-filter-panel__tag-badge[data-tag-value="free"]') as Element
        ).classList.add("gl-is-selected");
        expect(buildPublicApi().getActiveFilter().fields).toEqual([
            { id: "searchText", kind: "text", text: "abc" },
            { id: "tags", kind: "tag", values: ["free"] },
        ]);
    });

    it("getActiveFilter() returns an empty state when no panel is mounted", () => {
        configGet.mockReturnValue(CONFIG);
        expect(buildPublicApi().getActiveFilter()).toEqual({ fields: [] });
    });

    it("applyFilter() writes the panel, applies to sources and notifies", () => {
        configGet.mockReturnValue(CONFIG);
        const p = mountPanel();
        let notified: unknown = null;
        document.addEventListener(
            "geoleaf:filters:applied",
            (e) => (notified = (e as CustomEvent).detail),
            {
                once: true,
            }
        );
        buildPublicApi().applyFilter({ fields: [{ id: "searchText", kind: "text", text: "xyz" }] });
        expect(
            (
                p.querySelector(
                    '[data-gl-filter-id="searchText"] input[type="text"]'
                ) as HTMLInputElement
            ).value
        ).toBe("xyz");
        expect(applyToSources).toHaveBeenCalledTimes(1);
        // A shared link opens with the panel closed: its button alone says the map is filtered.
        expect(sayActive).toHaveBeenLastCalledWith(1);
        // An application asked through the API is a pass on the FILTER, never on the data.
        expect(notified).toEqual({ reason: "filter" });
    });

    it("applyFilter() says in the panel when the restored state keeps no feature", () => {
        // A permalink restore goes through here, not through the panel pipeline: a link whose
        // filter matches nothing must open on the same message the panel would have shown.
        configGet.mockReturnValue(CONFIG);
        const p = mountPanel();
        applyToSources.mockReturnValueOnce({ filtered: 4, total: 4, visible: 0 });
        buildPublicApi().applyFilter({ fields: [{ id: "searchText", kind: "text", text: "xyz" }] });
        expect((p.querySelector(".gl-filter-panel__status") as Element).textContent).toBe(
            "Aucune entité ne correspond aux filtres"
        );

        // Decided 02/12/2026: the count is said whenever something remains — singular here.
        applyToSources.mockReturnValueOnce({ filtered: 3, total: 4, visible: 1 });
        buildPublicApi().applyFilter({ fields: [{ id: "searchText", kind: "text", text: "x" }] });
        expect((p.querySelector(".gl-filter-panel__status") as Element).textContent).toBe(
            "1 entité sur 4 correspond aux filtres"
        );
    });

    it("hasActiveFilters() reflects the panel", () => {
        configGet.mockReturnValue(CONFIG);
        const p = mountPanel();
        const api = buildPublicApi();
        expect(api.hasActiveFilters()).toBe(false);
        (
            p.querySelector(
                '[data-gl-filter-id="searchText"] input[type="text"]'
            ) as HTMLInputElement
        ).value = "q";
        expect(api.hasActiveFilters()).toBe(true);
    });
});

describe("GeoLeaf.Filter — taxonomy sub-categories (subValues)", () => {
    const SUB_CONFIG: FilterConfig = {
        enabled: true,
        fields: [{ id: "cats", kind: "taxonomy", field: "cat", subField: "sub" }],
    };
    // LAC is listed under two categories: a sub-category id is unique only within its category.
    const SUB_OPTIONS: OptionsByField = {
        cats: {
            categories: {
                NATURE: { subcategories: { PARC: {}, LAC: {} } },
                SPORT: { subcategories: { LAC: {}, STADE: {} } },
                MUSEE: {},
                PLAGE: {},
            },
        },
    };
    function mountSubPanel() {
        const p = renderFilterPanel(viewsOf(SUB_CONFIG, SUB_OPTIONS));
        document.body.appendChild(p);
        return p;
    }
    const cat = (p: HTMLElement, id: string) =>
        [...p.querySelectorAll<HTMLInputElement>(".gl-filter-tree__checkbox--category")].find(
            (el) => el.value === id
        ) as HTMLInputElement;
    const sub = (p: HTMLElement, c: string, s: string) =>
        p.querySelector<HTMLInputElement>(
            `.gl-filter-tree__checkbox--subcategory[data-gl-filter-category-id="${c}"][data-gl-filter-subcategory-id="${s}"]`
        ) as HTMLInputElement;
    const tick = (el: HTMLInputElement) => {
        el.checked = true;
        el.dispatchEvent(new Event("change", { bubbles: true }));
    };
    /** Every tree box as [category, sub-category, checked, indeterminate]. */
    const boxes = (p: HTMLElement) =>
        [...p.querySelectorAll<HTMLInputElement>(".gl-filter-tree__checkbox")].map((el) => [
            el.getAttribute("data-gl-filter-category-id") ?? el.value,
            el.getAttribute("data-gl-filter-subcategory-id") ?? "",
            el.checked,
            el.indeterminate,
        ]);

    it("getActiveFilter() names the category of a sub-category checked alone", () => {
        configGet.mockReturnValue(SUB_CONFIG);
        tick(sub(mountSubPanel(), "NATURE", "PARC"));
        expect(buildPublicApi().getActiveFilter().fields).toEqual([
            {
                id: "cats",
                kind: "taxonomy",
                values: ["PARC"],
                subValues: [{ value: "PARC", category: "NATURE" }],
            },
        ]);
    });

    it("getActiveFilter() lists every sub-category a checked category cascades to", () => {
        configGet.mockReturnValue(SUB_CONFIG);
        tick(cat(mountSubPanel(), "NATURE"));
        expect(buildPublicApi().getActiveFilter().fields).toEqual([
            {
                id: "cats",
                kind: "taxonomy",
                values: ["NATURE", "PARC", "LAC"],
                subValues: [
                    { value: "PARC", category: "NATURE" },
                    { value: "LAC", category: "NATURE" },
                ],
            },
        ]);
    });

    it("getActiveFilter() adds no subValues key when only leaf categories are checked", () => {
        configGet.mockReturnValue(SUB_CONFIG);
        const p = mountSubPanel();
        tick(cat(p, "MUSEE"));
        tick(cat(p, "PLAGE"));
        const [field] = buildPublicApi().getActiveFilter().fields;
        expect(field).toEqual({ id: "cats", kind: "taxonomy", values: ["MUSEE", "PLAGE"] });
        expect(field).not.toHaveProperty("subValues");
    });

    it("getActiveFilter() pairs a shared sub-category id with the category it was checked under", () => {
        configGet.mockReturnValue(SUB_CONFIG);
        tick(sub(mountSubPanel(), "SPORT", "LAC"));
        expect(buildPublicApi().getActiveFilter().fields).toEqual([
            {
                id: "cats",
                kind: "taxonomy",
                values: ["LAC"],
                subValues: [{ value: "LAC", category: "SPORT" }],
            },
        ]);
    });

    it.each([
        ["a sub-category alone", (p: HTMLElement) => tick(sub(p, "NATURE", "PARC"))],
        ["a cascaded category", (p: HTMLElement) => tick(cat(p, "NATURE"))],
        ["a shared id under one category", (p: HTMLElement) => tick(sub(p, "SPORT", "LAC"))],
        [
            "a shared id under both categories",
            (p: HTMLElement) => {
                tick(sub(p, "NATURE", "LAC"));
                tick(sub(p, "SPORT", "LAC"));
            },
        ],
        [
            "leaf categories and a sub-category",
            (p: HTMLElement) => {
                tick(cat(p, "MUSEE"));
                tick(sub(p, "SPORT", "STADE"));
            },
        ],
    ])("applyFilter(getActiveFilter()) checks the same boxes on a fresh panel — %s", (_, act) => {
        configGet.mockReturnValue(SUB_CONFIG);
        const api = buildPublicApi();
        const a = mountSubPanel();
        act(a);
        const before = boxes(a);
        const state = JSON.parse(JSON.stringify(api.getActiveFilter()));

        document.body.innerHTML = "";
        const b = mountSubPanel();
        api.applyFilter(state);
        expect(boxes(b)).toEqual(before);
        // The engine still filters on the flat `values` (the taxonomy expansion runs them
        // through a Set; no taxonomy is registered here, so it adds nothing).
        expect(applyToSources.mock.calls[0]?.[0][0].values).toEqual([
            ...new Set(state.fields[0].values),
        ]);
    });

    it("applyFilter() restores a state without subValues exactly as before", () => {
        configGet.mockReturnValue(SUB_CONFIG);
        const p = mountSubPanel();
        buildPublicApi().applyFilter({
            fields: [{ id: "cats", kind: "taxonomy", values: ["LAC"] }],
        });
        // A flat state cannot tell the two LAC apart: both are checked, as they always were.
        expect(sub(p, "NATURE", "LAC").checked).toBe(true);
        expect(sub(p, "SPORT", "LAC").checked).toBe(true);
        expect(cat(p, "NATURE").indeterminate).toBe(true);
        expect(cat(p, "SPORT").indeterminate).toBe(true);
    });
});

describe("GeoLeaf.Filter — imperative helpers", () => {
    it("applyNow() re-applies from the panel", () => {
        configGet.mockReturnValue(CONFIG);
        const p = mountPanel();
        buildPublicApi().applyNow();
        expect(applyFromPanel).toHaveBeenCalledWith(p, expect.objectContaining({ enabled: true }));
    });

    it("reset() clears controls and re-applies", () => {
        configGet.mockReturnValue(CONFIG);
        const p = mountPanel();
        (
            p.querySelector('.gl-filter-panel__tag-badge[data-tag-value="free"]') as Element
        ).classList.add("gl-is-selected");
        buildPublicApi().reset();
        expect(p.querySelector(".gl-filter-panel__tag-badge.gl-is-selected")).toBeNull();
        // The proximity placed from the toolbar lives outside the panel: reset clears it too.
        expect(resetProximity).toHaveBeenCalledTimes(1);
        expect(applyFromPanel).toHaveBeenCalledTimes(1);
    });

    it("proximity delegates to the proximity module", () => {
        configGet.mockReturnValue(CONFIG);
        const api = buildPublicApi();
        api.proximity.setRadius(7);
        expect(setRadius).toHaveBeenCalledWith(7);
        const map = {} as never;
        expect(api.proximity.toggle(map, 12)).toBe(true);
        expect(toggleToolbar).toHaveBeenCalledWith(map, 12, undefined);
    });

    it("proximity.toggle() is inert while the filter is switched off — no filter is set", () => {
        configGet.mockReturnValue({ ...CONFIG, enabled: false });
        expect(buildPublicApi().proximity.toggle({} as never, 12)).toBe(false);
        expect(toggleToolbar).not.toHaveBeenCalled();
    });
});
