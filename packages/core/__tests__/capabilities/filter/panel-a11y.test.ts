/**
 * The filter panel names its controls and exposes their states.
 *
 * Before: the category arrow was a `span role="button"` with neither `aria-expanded` nor
 * `aria-controls`, its name stayed « Déplier » once open, and a collapsed sub-list (hidden by
 * `max-height: 0`) still held its checkboxes in the tab order; a tag toggled a class only; a
 * one-bound slider had no name; the search input was named by a placeholder that is often
 * empty; field groups had no name. A screen reader user could neither tell what a control set
 * nor whether it was on.
 */
import { describe, expect, it } from "vitest";
import { viewsOf } from "./views.js";
import { renderFilterPanel } from "../../../src/capabilities/filter/panel/render.js";

const CONFIG = {
    enabled: true,
    fields: [
        { id: "searchText", kind: "text", label: "Recherche" },
        { id: "categories", kind: "taxonomy", label: "Catégories", field: "fclass" },
        { id: "tags", kind: "tag", label: "Tags", field: "attributes.tags" },
        { id: "surface", kind: "range", label: "Surface", field: "surface", min: 0, max: 100 },
    ],
} as never;

const OPTIONS = {
    categories: {
        categories: {
            CULTURES: { label: "Culture", subcategories: { MUSEE: { label: "Musée" } } },
            NATURE: { label: "Nature" },
        },
    },
    tags: { values: [{ value: "free", label: "Gratuit" }] },
} as never;

function panel(): HTMLElement {
    const node = renderFilterPanel(viewsOf(CONFIG, OPTIONS));
    document.body.replaceChildren(node);
    return node;
}

function arrow(root: HTMLElement): HTMLElement {
    const node = root.querySelector<HTMLElement>(".gl-filter-tree__arrow");
    if (!node) throw new Error("no category arrow");
    return node;
}

describe("panneau de filtres — noms et états", () => {
    it("la flèche d'une catégorie est un bouton qui dit ce qu'il déplie, et son état", () => {
        const root = panel();
        const button = arrow(root);
        expect(button.tagName).toBe("BUTTON");
        expect(button.getAttribute("type")).toBe("button");
        expect(button.getAttribute("aria-expanded")).toBe("false");
        expect(button.getAttribute("aria-label")).toContain("Culture");
        const controlled = button.getAttribute("aria-controls");
        expect(controlled).toBeTruthy();
        const subList = document.getElementById(controlled as string);
        expect(subList?.classList.contains("gl-filter-tree--subcategories")).toBe(true);
    });

    it("🛑 seule de son arbre, une catégorie montre d'emblée ses sous-catégories", () => {
        const only = {
            categories: {
                categories: { LUM: { label: "Éclairage", subcategories: { A: {}, B: {} } } },
            },
        } as never;
        const root = renderFilterPanel(viewsOf(CONFIG, only));
        expect(arrow(root).getAttribute("aria-expanded")).toBe("true");
        const subList = root.querySelector(".gl-filter-tree--subcategories");
        expect(subList?.hasAttribute("inert")).toBe(false);
    });

    it("une sous-liste repliée sort de l'ordre de tabulation, et y revient dépliée", () => {
        const root = panel();
        const button = arrow(root);
        const subList = document.getElementById(button.getAttribute("aria-controls") as string);
        expect(subList?.hasAttribute("inert")).toBe(true);
        button.click();
        expect(button.getAttribute("aria-expanded")).toBe("true");
        expect(subList?.hasAttribute("inert")).toBe(false);
        button.click();
        expect(button.getAttribute("aria-expanded")).toBe("false");
        expect(subList?.hasAttribute("inert")).toBe(true);
    });

    it("Entrée sur la flèche déplie une fois, pas deux (bouton natif, aucun doublon clavier)", () => {
        const root = panel();
        const button = arrow(root);
        button.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        // A native button turns Enter into a click; a key handler of its own would toggle twice.
        button.click();
        expect(button.getAttribute("aria-expanded")).toBe("true");
    });

    it("un tag expose son état pressé", () => {
        const root = panel();
        const tag = root.querySelector<HTMLElement>(".gl-filter-panel__tag-badge");
        expect(tag?.getAttribute("aria-pressed")).toBe("false");
        tag?.click();
        expect(tag?.getAttribute("aria-pressed")).toBe("true");
        tag?.click();
        expect(tag?.getAttribute("aria-pressed")).toBe("false");
    });

    it("le curseur d'une plage à une borne porte le nom du champ", () => {
        const root = panel();
        const slider = root.querySelector<HTMLInputElement>(
            '[data-gl-filter-id="surface"] input[type="range"]'
        );
        expect(slider?.getAttribute("aria-label")).toBe("Surface");
    });

    it("le champ de recherche a un nom même sans placeholder", () => {
        const root = panel();
        const input = root.querySelector<HTMLInputElement>(
            '[data-gl-filter-id="searchText"] input'
        );
        expect(input?.getAttribute("aria-label")).toBeTruthy();
    });

    it("chaque groupe de champ est un groupe nommé par son titre", () => {
        const root = panel();
        const group = root.querySelector<HTMLElement>('[data-gl-filter-id="categories"]');
        expect(group?.getAttribute("role")).toBe("group");
        const title = document.getElementById(group?.getAttribute("aria-labelledby") as string);
        expect(title?.textContent).toBe("Catégories");
    });
});
