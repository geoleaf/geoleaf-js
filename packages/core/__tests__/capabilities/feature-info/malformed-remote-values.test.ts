/**
 * A remote layer owes the render nothing: a property declared as a table, a list of reviews or
 * opening hours may hold `null`, a number or a mix of shapes. One such value used to throw from
 * the widget up to the surface builder, so the popup or the side panel of that feature never
 * opened. Each case below is a shape a third-party GeoJSON can really carry.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildPopupContent } from "../../../src/capabilities/feature-info/render/popup-content.js";
import { buildSidePanelBody } from "../../../src/capabilities/feature-info/render/sidepanel-content.js";
import { renderFieldNode } from "../../../src/capabilities/feature-info/render/widget-dispatch.js";
import type { RenderField } from "../../../src/capabilities/feature-info/render/dom.js";

const g = globalThis as Record<string, unknown>;
const CTX = { layerId: "l1", featureId: "f1", lngLat: { lat: 1, lng: 2 } };

const TABLE: RenderField = {
    field: "specs",
    type: "table",
    columns: [
        { key: "k", label: "Key" },
        { key: "v", label: "Value" },
    ],
};

function panel(field: RenderField, properties: Record<string, unknown>): HTMLElement {
    return buildSidePanelBody([field], properties, CTX);
}

afterEach(() => {
    delete g.GeoLeaf;
    vi.restoreAllMocks();
});

describe("a malformed element does not stop its widget", () => {
    it("table — a mixed list keeps its string rows and leaves the others empty", () => {
        const body = panel(TABLE, { specs: ["Height: 12 m", 42, null, "Width: 3 m"] });
        const cells = [...body.querySelectorAll("tbody tr")].map((tr) =>
            [...tr.querySelectorAll("td")].map((td) => td.textContent)
        );
        expect(cells).toEqual([
            ["Height", "12 m"],
            ["", ""],
            ["", ""],
            ["Width", "3 m"],
        ]);
    });

    it("table — a null row renders as an empty row", () => {
        const body = panel(TABLE, { specs: [{ k: "a", v: "1" }, null, { k: "b", v: "2" }] });
        const rows = [...body.querySelectorAll("tbody tr")].map((tr) => tr.textContent);
        expect(rows).toEqual(["a1", "", "b2"]);
    });

    it("reviews — a null review is left out, the others are rendered", () => {
        const field: RenderField = { field: "reviews", type: "reviews" };
        const body = panel(field, {
            reviews: [{ authorName: "Ana", rating: 4 }, null, "great", { authorName: "Bo" }],
        });
        const headers = [...body.querySelectorAll(".gl-poi-review")].map(
            (n) => n.querySelector("p")?.textContent
        );
        expect(headers).toEqual(["Ana - ⭐4/5", "Bo - ⭐0/5"]);
    });

    it("hours — a null slot is ignored, the day keeps its real slots", () => {
        const field: RenderField = { field: "hours", type: "hours" };
        const body = panel(field, {
            hours: { mon: [{ open: "09:00", close: "12:00" }, null], tue: [null] },
        });
        const slots = [...body.querySelectorAll(".gl-poi-hours__slots")].map((n) => n.textContent);
        expect(slots[0]).toBe("09:00–12:00");
        expect(slots[1]).toBe("—");
    });

    it("the popup opens on the same values", () => {
        expect(() =>
            buildPopupContent([TABLE], { specs: ["a: 1", null] }, CTX, { hasSidepanel: false })
        ).not.toThrow();
    });
});

describe("a widget that throws costs its own field, not the surface", () => {
    /** Opening hours whose first day throws when read — what no element guard can foresee. */
    function hostile(): unknown {
        return Object.defineProperty({}, "mon", {
            enumerable: true,
            get(): never {
                throw new Error("hostile value");
            },
        });
    }

    it("the other fields are rendered, and the failure is logged once with its field", () => {
        const warn = vi.fn<(message: string) => void>();
        g.GeoLeaf = { Log: { warn } };
        const fields: RenderField[] = [
            { field: "hours", type: "hours" },
            { field: "note", type: "text" },
        ];
        const properties = { hours: hostile(), note: "still here" };

        const body = buildSidePanelBody(fields, properties, CTX);
        buildSidePanelBody(fields, properties, CTX);

        expect(body.textContent).toContain("still here");
        expect(body.querySelector(".gl-poi-hours")).toBeNull();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0]?.[0]).toEqual(
            expect.stringMatching(/"hours".*"l1".*hostile value/)
        );
    });

    it("renderFieldNode returns null instead of throwing", () => {
        const field: RenderField = { field: "hours", type: "hours" };
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        expect(
            renderFieldNode(field, hostile(), { ...CTX, layerId: "l2" }, "sidepanel", {})
        ).toBeNull();
    });
});
