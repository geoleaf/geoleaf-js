import { describe, expect, it } from "vitest";
import { hasButtons, hasDetails, hasPhotos, isCircuit } from "../parts/card-fields.js";
import type { LayerConfig } from "../tour/host-view.js";

const layer = (...fields: unknown[]): LayerConfig => ({ id: "paths", attributes: { fields } });
const on = (...surfaces: string[]) => ({ display: { surfaces } });

describe("what the cards of a layer carry", () => {
    it("has details only when the panel says more than the small card", () => {
        expect(hasDetails(layer(on("popup", "sidepanel")))).toBe(false);
        expect(hasDetails(layer(on("popup"), on("sidepanel")))).toBe(true);
    });

    it("has buttons when one is on the small card", () => {
        const button = { options: { actionId: "routing.gpx" } };
        expect(hasButtons(layer({ ...button, ...on("popup") }))).toBe(true);
        expect(hasButtons(layer({ ...button, ...on("sidepanel") }))).toBe(false);
    });

    it("tells a circuit and photos", () => {
        expect(isCircuit(layer({ options: { actionId: "routing.circuit" } }))).toBe(true);
        expect(isCircuit(layer({ options: { actionId: "routing.gpx" } }))).toBe(false);
        expect(hasPhotos(layer({ widget: "gallery" }))).toBe(true);
    });

    it("reads a layer without fields, or with something else there", () => {
        expect(hasDetails({ id: "tiles" })).toBe(false);
        expect(hasDetails({ id: "tiles", attributes: { fields: "none" } })).toBe(false);
    });
});
