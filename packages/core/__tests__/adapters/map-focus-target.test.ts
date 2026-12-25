/**
 * A skip link names the map's container, the one element the host page knows; the arrow keys are
 * read by the engine's CANVAS. The focus goes from one to the other.
 */
import { afterEach, describe, expect, it } from "vitest";
import { handFocusToCanvas } from "../../src/adapters/maplibre/maplibre-canvas-focus.js";

function fakeMap() {
    const container = document.createElement("div");
    container.tabIndex = -1;
    const canvas = document.createElement("canvas");
    canvas.tabIndex = 0;
    const button = document.createElement("button");
    container.append(canvas, button);
    document.body.append(container);
    let onRemove: () => void = () => {};
    handFocusToCanvas({
        getContainer: () => container,
        getCanvas: () => canvas,
        once: (_type: "remove", listener: () => void) => (onRemove = listener),
    });
    return { container, canvas, button, remove: () => onRemove() };
}

afterEach(() => document.body.replaceChildren());

describe("the focus given to the map's container", () => {
    it("goes to the canvas, which reads the arrow keys", () => {
        const { container, canvas } = fakeMap();
        container.focus();
        expect(document.activeElement).toBe(canvas);
    });

    it("leaves alone a control the user focused inside the map", () => {
        const { button } = fakeMap();
        button.focus();
        expect(document.activeElement).toBe(button);
    });

    it("stops with the map: the container is the host's, and may hold another one", () => {
        const { container, remove } = fakeMap();
        remove();
        container.focus();
        expect(document.activeElement).toBe(container);
    });
});
