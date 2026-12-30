/**
 * Unit tests — capabilities/filter/panel (S5, F2).
 *
 * Mapping-driven renderer + state reader round-trip: build the panel from the
 * config, drive the controls, read back the engine's ActiveField[].
 */
import { describe, expect, it } from "vitest";
import { viewsOf } from "./views.js";
import type { FilterConfig, TaxonomySubValue } from "../../../src/capabilities/filter/types.js";
import type { ActiveField } from "../../../src/capabilities/filter/engine/types.js";
import type { OptionsByField } from "../../../src/capabilities/filter/panel/render.js";

const { renderFilterPanel } = await import("../../../src/capabilities/filter/panel/render.ts");
const { readActiveFilter } = await import("../../../src/capabilities/filter/panel/state.ts");

const CONFIG: FilterConfig = {
    enabled: true,
    fields: [
        { id: "searchText", kind: "text", label: "Recherche", placeholder: "Rechercher…" },
        {
            id: "categories",
            kind: "taxonomy",
            label: "Catégories",
            field: "fclass",
            taxonomyRef: "poi",
        },
        { id: "tags", kind: "tag", label: "Tags", field: "attributes.tags" },
        { id: "surface", kind: "range", label: "Surface", field: "surface", min: 0, max: 100 },
        { id: "pmr", kind: "boolean", label: "PMR", field: "accessible" },
    ],
};

const OPTIONS: OptionsByField = {
    categories: {
        categories: {
            CULTURES: { label: "Culture", subcategories: { MUSEE: { label: "Musée" } } },
        },
    },
    tags: { values: [{ value: "free", label: "Gratuit" }, { value: "paid" }] },
};

describe("renderFilterPanel", () => {
    it("builds the panel shell with a group per field", () => {
        const panel = renderFilterPanel(viewsOf(CONFIG, OPTIONS));
        expect(panel.id).toBe("gl-filter-panel");
        expect(panel.querySelector(".gl-filter-panel__bar")).toBeTruthy();
        expect(panel.querySelectorAll(".gl-filter-panel__group")).toHaveLength(5);
        expect(
            panel
                .querySelector('[data-gl-filter-id="categories"]')
                ?.getAttribute("data-gl-filter-kind")
        ).toBe("taxonomy");
    });
    it("renders the taxonomy tree + tag badges from options", () => {
        const panel = renderFilterPanel(viewsOf(CONFIG, OPTIONS));
        expect(panel.querySelectorAll(".gl-filter-tree__checkbox--category")).toHaveLength(1);
        expect(panel.querySelectorAll(".gl-filter-tree__checkbox--subcategory")).toHaveLength(1);
        expect(panel.querySelectorAll(".gl-filter-panel__tag-badge")).toHaveLength(2);
    });
    it("has nothing to press to apply: only a way to clear, out of sight at first", () => {
        const panel = renderFilterPanel(viewsOf(CONFIG, OPTIONS));
        const actions = [...panel.querySelectorAll<HTMLElement>("[data-gl-action]")];
        expect(actions.map((a) => a.dataset["glAction"])).toEqual(["filter-clear"]);
        expect(actions[0]!.hidden).toBe(true);
    });
});

describe("readActiveFilter — round-trip", () => {
    it("returns [] for an untouched panel", () => {
        const panel = renderFilterPanel(viewsOf(CONFIG, OPTIONS));
        expect(readActiveFilter(panel, CONFIG)).toEqual([]);
    });
    it("reads each kind back into ActiveField[]", () => {
        const panel = renderFilterPanel(viewsOf(CONFIG, OPTIONS));

        (
            panel.querySelector(
                '[data-gl-filter-id="searchText"] input[type="text"]'
            ) as HTMLInputElement
        ).value = "Mus";
        (panel.querySelector(".gl-filter-tree__checkbox--category") as HTMLInputElement).checked =
            true;
        (
            panel.querySelector(".gl-filter-tree__checkbox--subcategory") as HTMLInputElement
        ).checked = true;
        (
            panel.querySelector('.gl-filter-panel__tag-badge[data-tag-value="free"]') as Element
        ).classList.add("gl-is-selected");
        const range = panel.querySelector(
            '[data-gl-filter-id="surface"] input[type="range"]'
        ) as HTMLInputElement;
        range.value = "30";
        (
            panel.querySelector(
                '[data-gl-filter-id="pmr"] input[type="checkbox"]'
            ) as HTMLInputElement
        ).checked = true;

        const active = readActiveFilter(panel, CONFIG);
        const byId = Object.fromEntries(active.map((a) => [a.descriptor.id, a]));

        expect(byId.searchText?.text).toBe("mus");
        expect(byId.categories?.values).toEqual(["CULTURES", "MUSEE"]);
        expect(byId.tags?.values).toEqual(["free"]);
        expect(byId.surface?.range).toEqual({ min: 30 });
        expect(byId.pmr?.bool).toBe(true);
    });
    it("omits a range left at its minimum", () => {
        const panel = renderFilterPanel(viewsOf(CONFIG, OPTIONS));
        // range value stays at min (0) → not active
        const active = readActiveFilter(panel, CONFIG);
        expect(active.find((a) => a.descriptor.id === "surface")).toBeUndefined();
    });
});

describe("readActiveFilter — proximity", () => {
    const PROX_CONFIG: FilterConfig = {
        enabled: true,
        fields: [{ id: "proximity", kind: "proximity", label: "Proximité" }],
    };
    it("reads an active proximity from the toolbar wrapper (driven by the toolbar, not the panel — S5)", () => {
        const wrapper = document.createElement("div");
        wrapper.id = "gl-proximity-toolbar-wrapper";
        wrapper.setAttribute("data-proximity-active", "true");
        wrapper.setAttribute("data-proximity-lat", "48.85");
        wrapper.setAttribute("data-proximity-lng", "2.35");
        wrapper.setAttribute("data-proximity-radius", "5");
        document.body.appendChild(wrapper);
        // Panel not required: proximity is read straight from the toolbar wrapper.
        const active = readActiveFilter(null, PROX_CONFIG);
        expect(active).toHaveLength(1);
        // Radius is converted km → metres (engine compares against haversine metres).
        expect(active[0]?.proximity).toEqual({ center: { lat: 48.85, lng: 2.35 }, radius: 5000 });
        wrapper.remove();
    });
    it("omits proximity when no active toolbar wrapper is present", () => {
        expect(readActiveFilter(null, PROX_CONFIG)).toEqual([]);
    });
});

describe("taxonomy tree — cascade, tri-state & expand", () => {
    const TREE_CONFIG: FilterConfig = {
        enabled: true,
        fields: [{ id: "categories", kind: "taxonomy", label: "Catégories", field: "cat" }],
    };
    const TREE_OPTIONS: OptionsByField = {
        categories: {
            categories: {
                NATURE: {
                    label: "Nature",
                    subcategories: { PARC: { label: "Parc" }, LAC: { label: "Lac" } },
                },
                EAU: { label: "Eau" },
            },
        },
    };

    it("nests sub-categories under their category (real tree, not a flat list)", () => {
        const panel = renderFilterPanel(viewsOf(TREE_CONFIG, TREE_OPTIONS));
        const item = panel.querySelector(".gl-filter-tree__item--category") as Element;
        expect(item.querySelector(".gl-filter-tree--subcategories")).toBeTruthy();
        expect(item.querySelectorAll(".gl-filter-tree__checkbox--subcategory")).toHaveLength(2);
        expect(item.querySelector(".gl-filter-tree__arrow")).toBeTruthy();
    });
    it("checking a category checks all its sub-categories", () => {
        const panel = renderFilterPanel(viewsOf(TREE_CONFIG, TREE_OPTIONS));
        const cat = panel.querySelector(".gl-filter-tree__checkbox--category") as HTMLInputElement;
        cat.checked = true;
        cat.dispatchEvent(new Event("change", { bubbles: true }));
        const subs = [
            ...panel.querySelectorAll<HTMLInputElement>(".gl-filter-tree__checkbox--subcategory"),
        ];
        expect(subs.every((s) => s.checked)).toBe(true);
        expect(cat.indeterminate).toBe(false);
    });
    it("a partial sub-category selection makes the parent indeterminate", () => {
        const panel = renderFilterPanel(viewsOf(TREE_CONFIG, TREE_OPTIONS));
        const [sub1] = panel.querySelectorAll<HTMLInputElement>(
            ".gl-filter-tree__checkbox--subcategory"
        );
        (sub1 as HTMLInputElement).checked = true;
        (sub1 as HTMLInputElement).dispatchEvent(new Event("change", { bubbles: true }));
        const cat = panel.querySelector(".gl-filter-tree__checkbox--category") as HTMLInputElement;
        expect(cat.indeterminate).toBe(true);
        expect(cat.checked).toBe(false);
    });
    it("expands the category via the arrow", () => {
        const panel = renderFilterPanel(viewsOf(TREE_CONFIG, TREE_OPTIONS));
        const item = panel.querySelector(".gl-filter-tree__item--category") as Element;
        expect(item.classList.contains("is-expanded")).toBe(false);
        (panel.querySelector(".gl-filter-tree__arrow") as Element).dispatchEvent(
            new MouseEvent("click", { bubbles: true })
        );
        expect(item.classList.contains("is-expanded")).toBe(true);
    });
    it("keeps the parent-category link on sub-category checkboxes (permalink)", () => {
        const panel = renderFilterPanel(viewsOf(TREE_CONFIG, TREE_OPTIONS));
        const sub = panel.querySelector(".gl-filter-tree__checkbox--subcategory") as Element;
        expect(sub.getAttribute("data-gl-filter-category-id")).toBe("NATURE");
        expect(sub.getAttribute("data-gl-filter-subcategory-id")).toBe("PARC");
    });
});

describe("readActiveFilter — taxonomy sub-categories keep their category (subValues)", () => {
    const SUB_CONFIG: FilterConfig = {
        enabled: true,
        fields: [
            { id: "cats", kind: "taxonomy", label: "Catégories", field: "cat", subField: "sub" },
        ],
    };
    // LAC is listed under two categories: a sub-category id is unique only within its category.
    const SUB_OPTIONS: OptionsByField = {
        cats: {
            categories: {
                NATURE: {
                    label: "Nature",
                    subcategories: { PARC: { label: "Parc" }, LAC: { label: "Lac" } },
                },
                SPORT: {
                    label: "Sport",
                    subcategories: { LAC: { label: "Lac" }, STADE: { label: "Stade" } },
                },
                MUSEE: { label: "Musée" },
                PLAGE: { label: "Plage" },
            },
        },
    };
    const cat = (p: HTMLElement, id: string) =>
        [...p.querySelectorAll<HTMLInputElement>(".gl-filter-tree__checkbox--category")].find(
            (el) => el.value === id
        ) as HTMLInputElement;
    const sub = (p: HTMLElement, c: string, s: string) =>
        p.querySelector<HTMLInputElement>(
            `.gl-filter-tree__checkbox--subcategory[data-gl-filter-category-id="${c}"][data-gl-filter-subcategory-id="${s}"]`
        ) as HTMLInputElement;
    // Checks a box the way a click does, so the tree's cascade / tri-state runs.
    const tick = (el: HTMLInputElement) => {
        el.checked = true;
        el.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const read = (p: HTMLElement) => readActiveFilter(p, SUB_CONFIG)[0] as ActiveField;

    it("a sub-category checked alone names its category", () => {
        const p = renderFilterPanel(viewsOf(SUB_CONFIG, SUB_OPTIONS));
        tick(sub(p, "NATURE", "PARC"));
        const af = read(p);
        expect(af.values).toEqual(["PARC"]);
        expect(af.subValues).toEqual([{ value: "PARC", category: "NATURE" }]);
        expect(cat(p, "NATURE").indeterminate).toBe(true);
    });

    it("a checked category cascades: one entry per sub-category, the category first in values", () => {
        const p = renderFilterPanel(viewsOf(SUB_CONFIG, SUB_OPTIONS));
        tick(cat(p, "NATURE"));
        const af = read(p);
        expect(af.values).toEqual(["NATURE", "PARC", "LAC"]);
        expect(af.subValues).toEqual([
            { value: "PARC", category: "NATURE" },
            { value: "LAC", category: "NATURE" },
        ]);
        expect(
            (af.values as string[]).slice(
                0,
                (af.values as string[]).length - (af.subValues as TaxonomySubValue[]).length
            )
        ).toEqual(["NATURE"]);
    });

    it("categories without sub-categories leave no subValues key", () => {
        const p = renderFilterPanel(viewsOf(SUB_CONFIG, SUB_OPTIONS));
        tick(cat(p, "MUSEE"));
        tick(cat(p, "PLAGE"));
        const af = read(p);
        expect(af.values).toEqual(["MUSEE", "PLAGE"]);
        expect(af).not.toHaveProperty("subValues");
    });

    it("a sub-category id shared by two categories yields one entry, under the one checked", () => {
        const p = renderFilterPanel(viewsOf(SUB_CONFIG, SUB_OPTIONS));
        tick(sub(p, "SPORT", "LAC"));
        const af = read(p);
        expect(af.values).toEqual(["LAC"]);
        expect(af.subValues).toEqual([{ value: "LAC", category: "SPORT" }]);
        expect(sub(p, "NATURE", "LAC").checked).toBe(false);
    });

    it("entries follow the panel order, not the click order", () => {
        const p = renderFilterPanel(viewsOf(SUB_CONFIG, SUB_OPTIONS));
        tick(sub(p, "SPORT", "STADE"));
        tick(sub(p, "NATURE", "PARC"));
        const af = read(p);
        expect(af.values).toEqual(["PARC", "STADE"]);
        expect(af.subValues).toEqual([
            { value: "PARC", category: "NATURE" },
            { value: "STADE", category: "SPORT" },
        ]);
    });

    it("never deduplicates: one entry per checked sub-category box", () => {
        const p = renderFilterPanel(viewsOf(SUB_CONFIG, SUB_OPTIONS));
        tick(sub(p, "NATURE", "LAC"));
        tick(sub(p, "SPORT", "LAC"));
        const af = read(p);
        expect(af.values).toEqual(["LAC", "LAC"]);
        expect(af.subValues).toEqual([
            { value: "LAC", category: "NATURE" },
            { value: "LAC", category: "SPORT" },
        ]);
        expect((af.values as string[]).length - (af.subValues as TaxonomySubValue[]).length).toBe(
            0
        );
    });

    it("leaves values flat and unchanged: checked categories, then checked sub-categories", () => {
        const single = renderFilterPanel(viewsOf(SUB_CONFIG, SUB_OPTIONS));
        tick(sub(single, "NATURE", "PARC"));
        expect(read(single).values).toEqual(["PARC"]);

        const cascade = renderFilterPanel(viewsOf(SUB_CONFIG, SUB_OPTIONS));
        tick(cat(cascade, "NATURE"));
        expect(read(cascade).values).toEqual(["NATURE", "PARC", "LAC"]);

        const mixed = renderFilterPanel(viewsOf(SUB_CONFIG, SUB_OPTIONS));
        tick(sub(mixed, "SPORT", "STADE"));
        tick(cat(mixed, "MUSEE"));
        expect(read(mixed).values).toEqual(["MUSEE", "STADE"]);
    });
});

describe("tag badges — auto-apply", () => {
    it("toggles the badge and bubbles a change (auto-apply parity)", () => {
        const panel = renderFilterPanel(viewsOf(CONFIG, OPTIONS));
        const badge = panel.querySelector(
            '.gl-filter-panel__tag-badge[data-tag-value="free"]'
        ) as Element;
        let changed = false;
        panel.addEventListener("change", () => {
            changed = true;
        });
        badge.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(badge.classList.contains("gl-is-selected")).toBe(true);
        expect(changed).toBe(true);
    });
});

describe("text search — pill widget", () => {
    it("renders the shared pill (magnifier + clear) with the state/indicator hooks", () => {
        const panel = renderFilterPanel(viewsOf(CONFIG, OPTIONS));
        const group = panel.querySelector('[data-gl-filter-id="searchText"]') as Element;
        expect(group.querySelector(".gl-pill-search")).toBeTruthy();
        const input = group.querySelector<HTMLInputElement>("input.gl-pill-search__input");
        expect(input).toBeTruthy();
        expect((input as HTMLInputElement).type).toBe("text");
        expect(group.querySelector(".gl-pill-search__submit")).toBeTruthy();
        expect(group.querySelector(".gl-pill-search__clear")).toBeTruthy();
    });
});
