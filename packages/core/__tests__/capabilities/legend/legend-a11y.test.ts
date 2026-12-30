/**
 * The legend says what it shows, and only that.
 *
 * - A symbol (SVG swatch, line, circle) sits beside its own label: read out, it was noise —
 *   or worse, an unnamed graphic.
 * - The accordion header carried `aria-expanded` but not `aria-controls`: the state had no
 *   object.
 * - While loading, the whole legend became an `aria-live` region and a spinner with no text
 *   was shown: either nothing was said, or the rebuilt legend was read in full. The loading
 *   is now said once, by the shared polite region, and the spinner is hidden from the tree.
 */
import { afterEach, describe, expect, it } from "vitest";
import { LegendRenderer } from "../../../src/capabilities/legend/legend-renderer.js";
import { _UIWidgets } from "../../../src/kernel/ui/widgets.js";
import {
    showLoadingOverlay,
    resetOverlay,
} from "../../../src/capabilities/legend/legend-overlay.js";

afterEach(() => {
    resetOverlay();
    document.body.replaceChildren();
});

describe("légende — accessibilité", () => {
    it("le symbole d'un élément est décoratif : son libellé le nomme", () => {
        const container = document.createElement("div");
        LegendRenderer.renderItem(container, {
            label: "Musées",
            type: "circle",
            color: "#ff0000",
        } as never);
        const symbol = container.querySelector(".gl-legend__symbol");
        expect(symbol?.getAttribute("aria-hidden")).toBe("true");
        expect(container.querySelector(".gl-legend__label")?.textContent).toBe("Musées");
    });

    it("🛑 les classes d'une section sont une liste : lues bout à bout, elles se mélangent", () => {
        const container = document.createElement("div");
        const items = [{ label: "24,80 – 30,60" }, { label: "30,60 – 35,00" }];
        LegendRenderer.renderSection(container, { title: "T", items } as never);
        const list = container.querySelector('[role="list"]');
        expect([...(list?.children ?? [])].map((c) => c.getAttribute("role"))).toEqual([
            "listitem",
            "listitem",
        ]);
        LegendRenderer.renderSection(container, { title: "Vide", items: [] } as never);
        // A list without an item is refused by the rules, and says nothing.
        expect(container.querySelectorAll('[role="list"]')).toHaveLength(1);
    });

    it("l'en-tête de l'accordéon désigne le corps qu'il déplie", () => {
        const container = document.createElement("div");
        document.body.appendChild(container);
        const { headerEl, bodyEl } = _UIWidgets.createAccordion(container, {
            layerId: "lyr1",
            label: "Musées",
            collapsed: false,
            visible: true,
        } as never);
        expect(bodyEl.id).toBeTruthy();
        expect(headerEl.getAttribute("aria-controls")).toBe(bodyEl.id);
        expect(document.getElementById(bodyEl.id)).toBe(bodyEl);
    });

    it("un corps replié sort de l'arbre d'accessibilité, et y revient déplié", () => {
        // Folded, the body is only clipped by the grid (height 0): without `inert`, a screen
        // reader still read the entries of a section it was told was closed.
        const container = document.createElement("div");
        document.body.appendChild(container);
        const { headerEl, bodyEl } = _UIWidgets.createAccordion(container, {
            layerId: "lyr1",
            label: "Musées",
            collapsed: true,
            visible: true,
        } as never);
        expect(bodyEl.inert).toBe(true);
        headerEl.click();
        expect(headerEl.getAttribute("aria-expanded")).toBe("true");
        expect(bodyEl.inert).toBe(false);
        headerEl.click();
        expect(bodyEl.inert).toBe(true);
    });

    it("un corps créé déplié n'est pas inerte", () => {
        const container = document.createElement("div");
        const { bodyEl } = _UIWidgets.createAccordion(container, {
            layerId: "lyr2",
            label: "Parcs",
            collapsed: false,
            visible: true,
        } as never);
        expect(bodyEl.inert).toBe(false);
    });

    it("le chargement se dit une fois, sans faire de la légende une région live", () => {
        const container = document.createElement("div");
        document.body.appendChild(container);
        showLoadingOverlay(() => container);
        expect(container.hasAttribute("aria-live")).toBe(false);
        expect(container.getAttribute("aria-busy")).toBe("true");
        const overlay = container.querySelector(".gl-map-legend__loading-overlay");
        expect(overlay?.getAttribute("aria-hidden")).toBe("true");
        // The region fills its node after a short delay (so a screen reader notices the
        // change); the message is already on the node's `data-gl-text`.
        const said = document.querySelector<HTMLElement>(
            "#gl-live-polite [data-gl-key='legend:loading']"
        );
        expect(said?.dataset["glText"]).toContain("gende");
    });
});
