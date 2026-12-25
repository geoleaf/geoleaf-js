import { describe, it, expect } from "vitest";
import { buildPublicApi } from "../../../src/capabilities/feature-info/public-api.js";
describe("@geoleaf-plugins/feature-info public API", () => {
    it("builds an object with the documented 7-method surface", () => {
        const api = buildPublicApi();
        expect(typeof api).toBe("object");
        expect(typeof api.isEnabled).toBe("function");
        expect(typeof api.close).toBe("function");
        expect(typeof api.openPopup).toBe("function");
        expect(typeof api.openSidePanel).toBe("function");
        expect(typeof api.getConfig).toBe("function");
        expect(typeof api.getOpenFeature).toBe("function");
        expect(typeof api.canOpen).toBe("function");
    });
    it("getOpenFeature names nothing while no surface is open", () => {
        expect(buildPublicApi().getOpenFeature()).toBeNull();
    });
    it("isEnabled returns boolean (defaults to true when no core config)", () => {
        const api = buildPublicApi();
        expect(typeof api.isEnabled()).toBe("boolean");
    });
});
