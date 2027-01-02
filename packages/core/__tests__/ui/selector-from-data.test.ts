/**
 * An identifier of the profile — a layer, a filter, a symbol — may hold any character. Written raw
 * in a selector, a quote makes `querySelector` throw, and a closing bracket selects another element.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { _LegendSymbols } from "../../src/kernel/ui/legend-symbols.js";
import { StyleSelector } from "../../src/kernel/layer-manager/style-selector.js";
import { LabelButtonManager } from "../../src/capabilities/labels/label-button-manager.js";
import { renderFilterPanel } from "../../src/capabilities/filter/panel/render.js";
import { readActiveFilter } from "../../src/capabilities/filter/panel/state.js";
import { writePanelControls } from "../../src/capabilities/filter/panel/write.js";
import { viewsOf } from "../capabilities/filter/views.js";

// The characters are those whose escape the test DOM reads; a browser reads them all.
const ID = "parcs\\nord";

afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

describe("an identifier that is not a CSS name", () => {
    it("finds its own row of the layer list", () => {
        const row = document.createElement("div");
        row.setAttribute("data-layer-id", ID);
        const controls = document.createElement("div");
        controls.className = "gl-layer-manager__item-controls";
        row.append(controls);
        document.body.append(row);

        LabelButtonManager._doSync(ID);
        expect(controls.querySelector(".gl-layer-manager__label-toggle")).not.toBeNull();
    });

    it("does not stop the symbol of a legend", () => {
        const sprite = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        sprite.setAttribute("data-geoleaf-sprite", "profile");
        const symbol = document.createElementNS("http://www.w3.org/2000/svg", "symbol");
        symbol.id = "1-pin";
        sprite.append(symbol);
        document.body.append(sprite);

        const host = document.createElement("div");
        _LegendSymbols.renderCircleSymbol(host, { icon: "#1-pin", size: 20 } as never);
        expect(host.querySelector("use")?.getAttribute("href")).toBe("#1-pin");
    });

    it("binds the style list of its layer", () => {
        const item = { id: "parcs:nord", styles: { available: [{ id: "a" }, { id: "b" }] } };
        const host = document.createElement("div");
        const select = document.createElement("select");
        select.id = `style-selector-parcs:nord`;
        host.append(select);
        const listen = vi.spyOn(select, "addEventListener");
        StyleSelector.bindEvents(host, item as never);
        expect(listen).toHaveBeenCalledWith("change", expect.any(Function));
    });

    it("writes and reads back its filter", () => {
        const config = {
            enabled: true,
            fields: [{ id: ID, kind: "text" as const, label: "Name" }],
        };
        const panel = renderFilterPanel(viewsOf(config, {}));
        document.body.append(panel);
        writePanelControls(
            panel,
            {
                fields: [{ id: ID, kind: "text", text: "oak" }],
            },
            config
        );
        expect(readActiveFilter(panel, config)).toMatchObject([{ text: "oak" }]);
    });
});
