/**
 * An open card follows its feature when the layer is written again: live measurements, an edit.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { Layers } from "../../../src/api/geoleaf.layers.js";
import { patchContent } from "../../../src/capabilities/feature-info/surfaces/live-content.js";
import {
    destroySidePanel,
    openSidePanel,
    refreshSidePanel,
} from "../../../src/capabilities/feature-info/surfaces/sidepanel.js";

type Detail = Parameters<typeof openSidePanel>[0];
const G = globalThis as Record<string, unknown>;
const opened = (): Detail => ({
    layerId: "buoys",
    featureId: "b1",
    properties: { name: "Buoy 1", level: "12", gone: "x" },
    geometry: null,
    lngLat: { lat: 1, lng: 2 },
    point: { x: 0, y: 0 },
});

function declare(fields: readonly Record<string, unknown>[]): void {
    G.GeoLeaf = {
        GeoJSON: {
            getLayerConfig: () => ({ capabilities: { "feature-info": { sidepanel: fields } } }),
        },
    };
}
function measured(properties: Record<string, unknown> | null): void {
    vi.spyOn(Layers, "getFeatureById").mockReturnValue(
        properties && {
            type: "Feature",
            id: "b1",
            properties,
            geometry: { type: "Point", coordinates: [5, 6] },
        }
    );
}
const text = (): string => document.querySelector(".gl-poi-sidepanel__body")?.textContent ?? "";
const FIELDS = [
    { field: "name", widget: "text" },
    { field: "level", widget: "text" },
];

afterEach(() => {
    destroySidePanel();
    vi.restoreAllMocks();
    delete G.GeoLeaf;
});

describe("the open panel", () => {
    it("🛑 says the new value, and leaves alone what did not change", () => {
        declare(FIELDS);
        const detail = opened();
        openSidePanel(detail);
        const body = document.querySelector(".gl-poi-sidepanel__body");
        const first = body?.firstElementChild;
        measured({ name: "Buoy 1", level: "15" });
        refreshSidePanel("buoys");
        expect(text()).toContain("15");
        expect(text()).not.toContain("12");
        expect(document.querySelector(".gl-poi-sidepanel__body")).toBe(body);
        expect(body?.firstElementChild).toBe(first);
        // The event belongs to whoever sent it.
        expect(detail.properties["level"]).toBe("12");
        // Back to what was drawn at the opening: the comparison is with the LAST drawing.
        measured({ name: "Buoy 1", level: "12" });
        refreshSidePanel("buoys");
        expect(text()).toContain("12");
    });

    it("keeps what it said when the feature left, and ignores another layer", () => {
        declare(FIELDS);
        openSidePanel(opened());
        measured(null);
        refreshSidePanel("buoys");
        expect(text()).toContain("12");
        measured({ name: "Buoy 1", level: "15" });
        refreshSidePanel("other");
        expect(text()).toContain("12");
    });

    it("a field that appears, or goes, is drawn again", () => {
        declare(FIELDS);
        openSidePanel(opened());
        measured({ name: "Buoy 1" });
        refreshSidePanel("buoys");
        expect(text()).not.toContain("12");
        measured({ name: "Buoy 1", level: "20" });
        refreshSidePanel("buoys");
        expect(text()).toContain("20");
    });
});

describe("patchContent", () => {
    it("🛑 does not undo what the user did to a part that did not change", () => {
        const draw = (level: string): HTMLElement => {
            const el = document.createElement("div");
            el.innerHTML = `<ul data-shown="1"><li>photo</li></ul><p>${level}</p>`;
            return el;
        };
        const live = draw("12");
        document.body.append(live);
        const drawn = live.cloneNode(true);
        live.querySelector("ul")?.setAttribute("data-shown", "3");
        patchContent(live, drawn, draw("15"));
        expect(live.querySelector("ul")?.getAttribute("data-shown")).toBe("3");
        expect(live.querySelector("p")?.textContent).toBe("15");
        live.remove();
    });
});
