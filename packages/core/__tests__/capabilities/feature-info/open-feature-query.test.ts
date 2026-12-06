/**
 * `GeoLeaf.FeatureInfo.getOpenFeature()` — the entity on screen, whichever surface shows it.
 *
 * The two surfaces are stood in for: the façade only chooses between them — the side panel
 * first, since « see more » opens it over a popup that may linger.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const surfaces = vi.hoisted(() => ({
    popup: null as { layerId: string; featureId: string | number } | null,
    panel: null as { layerId: string; featureId: string | number } | null,
}));

vi.mock("../../../src/capabilities/feature-info/surfaces/popup.js", () => ({
    closePopup: vi.fn(),
    handleClick: vi.fn(),
    getPopupFeature: () => surfaces.popup,
}));
vi.mock("../../../src/capabilities/feature-info/surfaces/sidepanel.js", () => ({
    openSidePanel: vi.fn(),
    closeSidePanel: vi.fn(),
    getSidePanelFeature: () => surfaces.panel,
}));

import { buildPublicApi } from "../../../src/capabilities/feature-info/public-api.js";

afterEach(() => {
    surfaces.popup = null;
    surfaces.panel = null;
});

describe("getOpenFeature", () => {
    it("names the popup's entity when only the popup is open", () => {
        surfaces.popup = { layerId: "parcels", featureId: 7 };
        expect(buildPublicApi().getOpenFeature()).toEqual({ layerId: "parcels", featureId: 7 });
    });

    it("names the side panel's entity first", () => {
        surfaces.popup = { layerId: "parcels", featureId: 7 };
        surfaces.panel = { layerId: "trees", featureId: "a1" };
        expect(buildPublicApi().getOpenFeature()).toEqual({ layerId: "trees", featureId: "a1" });
    });

    it("names nothing when neither is open", () => {
        expect(buildPublicApi().getOpenFeature()).toBeNull();
    });
});
