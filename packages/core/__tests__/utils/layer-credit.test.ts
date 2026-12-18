/**
 * Unit tests — the credit of a data layer: `data.attribution`, then `data.licence`, as the map's
 * attribution shows them while the layer is drawn.
 */
import { describe, expect, it } from "vitest";
import { layerCredit } from "../../src/utils/general/layer-credit.js";

describe("layerCredit", () => {
    it("joins the credit and the licence", () => {
        expect(layerCredit({ attribution: "© IGN France", licence: "Licence Ouverte 2.0" })).toBe(
            "© IGN France · Licence Ouverte 2.0"
        );
    });

    it("shows either part alone, trimmed, when the other is missing or blank", () => {
        expect(layerCredit({ licence: " ODbL " })).toBe("ODbL");
        expect(layerCredit({ attribution: "© USGS", licence: "  " })).toBe("© USGS");
    });

    it("lets the kind's own credit stand for data.attribution, the licence following it", () => {
        expect(layerCredit({ attribution: "© ignored", licence: "CC BY 4.0" }, "© WMS")).toBe(
            "© WMS · CC BY 4.0"
        );
        expect(layerCredit({ attribution: "© kept" }, "  ")).toBe("© kept");
    });

    it("gives nothing for a layer that declares neither, or no data block", () => {
        expect(layerCredit({})).toBe("");
        expect(layerCredit(undefined)).toBe("");
        expect(layerCredit("© text")).toBe("");
        expect(layerCredit({ attribution: 42, licence: null })).toBe("");
    });
});
