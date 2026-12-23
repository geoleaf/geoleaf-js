/**
 * Phase 60 — Step 3.3: src/kernel/layer-manager/basemap-selector.ts (0% → 60%)
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../../src/utils/log/index.ts", () => ({
    Log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

const mockGetActiveKey = vi.hoisted(() => vi.fn<() => string | null>(() => null));
const mockSetBaseLayer = vi.hoisted(() => vi.fn());
vi.mock("../../src/api/geoleaf.baselayers.ts", () => ({
    Baselayers: {
        getActiveKey: mockGetActiveKey,
        setBaseLayer: mockSetBaseLayer,
    },
}));

import { BasemapSelector } from "../../src/kernel/layer-manager/basemap-selector.js";
import { _setActiveKey } from "../../src/kernel/basemaps/basemaps-state.js";

describe("layer-manager/basemap-selector (step 3.3)", () => {
    let sectionEl: HTMLElement;

    beforeEach(() => {
        sectionEl = document.createElement("div");
        mockGetActiveKey.mockReturnValue(null);
        mockSetBaseLayer.mockClear();
    });

    it("exporte BasemapSelector avec render et destroy", () => {
        expect(BasemapSelector).toBeDefined();
        expect(typeof BasemapSelector.render).toBe("function");
        expect(typeof BasemapSelector.destroy).toBe("function");
    });

    it("render ne fait rien si section ou sectionEl manquant", () => {
        BasemapSelector.render(null as never, sectionEl);
        BasemapSelector.render({}, null as never);
        expect(sectionEl.children.length).toBe(0);
    });

    it("render creates select et options quand section.items fourni", () => {
        const section = { items: [{ id: "osm", label: "OSM" }, { id: "sat" }] };
        BasemapSelector.render(section, sectionEl);
        const select = sectionEl.querySelector("select") as HTMLSelectElement;
        expect(select).toBeTruthy();
        expect(select.options.length).toBe(2);
        expect((select.options[0] as HTMLOptionElement).value).toBe("osm");
        expect((select.options[0] as HTMLOptionElement).textContent).toBe("OSM");
        expect((select.options[1] as HTMLOptionElement).value).toBe("sat");
        expect((select.options[1] as HTMLOptionElement).textContent).toBe("sat");
    });

    // RGAA 11.1.3: a name given by `aria-label` alone is invisible; the `title` shows it.
    it("le select porte son nom en title autant qu'en aria-label", () => {
        BasemapSelector.render({ items: [{ id: "osm", label: "OSM" }] }, sectionEl);
        const select = sectionEl.querySelector("select") as HTMLSelectElement;
        expect(select.title).not.toBe("");
        expect(select.title).toBe(select.getAttribute("aria-label"));
    });

    it("render uses getActiveKey to preselect", () => {
        mockGetActiveKey.mockReturnValue("osm");
        const section = { items: [{ id: "osm" }, { id: "sat" }] };
        BasemapSelector.render(section, sectionEl);
        const select = sectionEl.querySelector("select") as HTMLSelectElement;
        expect(select.value).toBe("osm");
    });

    it("la liste suit le fond activé APRÈS son rendu, même sans événement public", () => {
        // At boot the activation is deferred until the style has loaded, and passes `silent`:
        // no `geoleaf:basemap:change` is sent. The list, rendered before, kept showing its
        // first option while another basemap was on (WCAG 4.1.2, value).
        const section = { items: [{ id: "osm" }, { id: "sat" }] };
        BasemapSelector.render(section, sectionEl);
        const select = sectionEl.querySelector("select") as HTMLSelectElement;
        expect(select.value).toBe("osm");
        _setActiveKey("sat");
        expect(select.value).toBe("sat");
        BasemapSelector.destroy();
        _setActiveKey("osm");
        expect(select.value, "destroy() lets go of the subscription").toBe("sat");
        _setActiveKey(null);
    });

    it("change sur select appelle setBaseLayer", () => {
        const section = { items: [{ id: "osm" }, { id: "sat" }] };
        BasemapSelector.render(section, sectionEl);
        const select = sectionEl.querySelector("select") as HTMLSelectElement;
        // Source now uses select.addEventListener("change", handler)
        select.value = "sat";
        select.dispatchEvent(new Event("change", { bubbles: true }));
        expect(mockSetBaseLayer).toHaveBeenCalledWith("sat", {});
    });

    it("destroy retire le listener geoleaf:basemap:change", () => {
        const removeSpy = vi.spyOn(document, "removeEventListener");
        BasemapSelector.render({ items: [{ id: "x" }] }, sectionEl);
        BasemapSelector.destroy();
        expect(removeSpy).toHaveBeenCalledWith("geoleaf:basemap:change", expect.any(Function));
        removeSpy.mockRestore();
    });
});
