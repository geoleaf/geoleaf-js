/**
 * The layer manager's row of a raster layer carries an opacity slider — and only that row: the
 * slider goes through the manager's row seam, which knows nothing of raster layers.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    addOpacitySlider,
    opacityControlsListener,
} from "../../../src/capabilities/raster-layer/opacity-control.js";

function port(opacities: Record<string, number>) {
    return {
        getOpacity: (id: string) => opacities[id] ?? null,
        setOpacity: vi.fn((id: string, o: number) => {
            if (!(id in opacities)) return false;
            opacities[id] = o;
            return true;
        }),
    };
}

/** A row as the manager draws it: item, main row, controls container. */
function row(layerId: string): { item: HTMLElement; controls: HTMLElement } {
    const item = document.createElement("div");
    item.className = "gl-layer-manager__item";
    item.setAttribute("data-layer-id", layerId);
    const main = document.createElement("div");
    const controls = document.createElement("div");
    main.appendChild(controls);
    item.appendChild(main);
    document.body.appendChild(item);
    return { item, controls };
}

function emit(listener: (e: Event) => void, layerId: string, controls: HTMLElement): void {
    listener(
        new CustomEvent("geoleaf:layer-item:controls", {
            detail: { layerId, controlsContainer: controls, toggleable: true },
        })
    );
}

afterEach(() => {
    document.body.replaceChildren();
});

describe("the opacity slider", () => {
    it("is added under a raster layer's row, at the layer's opacity, named after it", () => {
        const { item, controls } = row("relief");
        emit(opacityControlsListener(port({ relief: 0.7 })), "relief", controls);
        const input = item.querySelector<HTMLInputElement>("input[type=range]");
        expect(input?.value).toBe("70");
        expect(input?.getAttribute("aria-label")).toMatch(/relief/);
        expect(input?.getAttribute("aria-valuetext")).toBe("70 %");
    });

    it("sets the layer's opacity as it moves", () => {
        const p = port({ relief: 0.7 });
        const { item, controls } = row("relief");
        emit(opacityControlsListener(p), "relief", controls);
        const input = item.querySelector<HTMLInputElement>("input[type=range]") as HTMLInputElement;
        input.value = "25";
        input.dispatchEvent(new Event("input"));
        expect(p.setOpacity).toHaveBeenCalledWith("relief", 0.25);
        expect(input.getAttribute("aria-valuetext")).toBe("25 %");
    });

    it("leaves the row of a layer that is not a raster layer as it was", () => {
        const { item, controls } = row("parcs");
        emit(opacityControlsListener(port({})), "parcs", controls);
        expect(item.querySelector(".gl-layer-manager__opacity")).toBeNull();
    });

    it("is added once, however many times the row is announced", () => {
        const listener = opacityControlsListener(port({ relief: 1 }));
        const { item, controls } = row("relief");
        emit(listener, "relief", controls);
        emit(listener, "relief", controls);
        expect(item.querySelectorAll(".gl-layer-manager__opacity")).toHaveLength(1);
    });

    it("reaches a row drawn before the layer loaded", () => {
        const { item } = row("relief");
        expect(addOpacitySlider(port({ relief: 0.5 }), "relief")).not.toBeNull();
        expect(item.querySelector<HTMLInputElement>("input[type=range]")?.value).toBe("50");
    });
});
