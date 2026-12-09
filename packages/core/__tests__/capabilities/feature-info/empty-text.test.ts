/**
 * `display.emptyText` — a field whose absence is information says so, on the three surfaces.
 *
 * A joined field is `null` on a feature without a table row, and the map engine drops a `null`
 * property before the surface reads it: without this option the line simply vanished, and an
 * absent value could not be told from a field the profile never declared. Omitted, the old
 * behaviour stands — no existing profile changes.
 */
import { describe, expect, it } from "vitest";

import {
    buildPopupContent,
    buildTooltipText,
} from "../../../src/capabilities/feature-info/render/popup-content.js";
import { buildSidePanelBody } from "../../../src/capabilities/feature-info/render/sidepanel-content.js";
import { fieldsForSurface } from "../../../src/capabilities/feature-info/attributes-binding.js";
import type { RenderField } from "../../../src/capabilities/feature-info/render/dom.js";

const CTX = { layerId: "l1", featureId: "f1", lngLat: { lat: 1, lng: 2 } } as never;

const rate = (extra: Partial<RenderField> = {}): RenderField => ({
    field: "rate",
    type: "number",
    emptyText: "Sans donnée",
    ...extra,
});

function surfaces(field: RenderField, properties: Record<string, unknown>) {
    return {
        popup: buildPopupContent([field], properties, CTX, { hasSidepanel: false }).textContent,
        sidepanel: buildSidePanelBody([field], properties, CTX).textContent,
        tooltip: buildTooltipText([field], properties),
    };
}

describe("display.emptyText", () => {
    it("🛑 shows the text on the three surfaces when the value is absent or null", () => {
        for (const properties of [{}, { rate: null }, { rate: "" }]) {
            const out = surfaces(rate(), properties);
            expect(out.popup).toContain("Sans donnée");
            expect(out.sidepanel).toContain("Sans donnée");
            expect(out.tooltip).toBe("Sans donnée");
        }
    });

    it("shows the value, not the text, when there is one — zero included", () => {
        const out = surfaces(rate(), { rate: 0 });
        expect(out.popup).toContain("0");
        expect(out.popup).not.toContain("Sans donnée");
        expect(out.tooltip).toBe("0");
    });

    it("leaves an empty field out, as before, when the option is omitted", () => {
        const { emptyText: _omit, ...plain } = rate();
        const out = surfaces(plain, {});
        expect(out.sidepanel).toBe("");
        expect(out.tooltip).toBe("");
    });

    it("renders plain text whatever the widget — never a link built from « no data »", () => {
        const popup = buildPopupContent([rate({ type: "link" })], {}, CTX, { hasSidepanel: false });
        expect(popup.querySelector("a")).toBeNull();
        expect(popup.textContent).toContain("Sans donnée");
    });

    it("is never applied to the title", () => {
        const out = surfaces(rate({ type: "text", style: "title" }), {});
        expect(out.popup).not.toContain("Sans donnée");
    });

    it("writes a hostile text as text, never as markup", () => {
        const hostile = rate({ emptyText: '<img src=x onerror="alert(1)">' });
        const popup = buildPopupContent([hostile], {}, CTX, { hasSidepanel: false });
        expect(popup.querySelector("img")).toBeNull();
        expect(buildTooltipText([hostile], {})).toBe(
            "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"
        );
    });

    it("is carried from the declaration to the render descriptor", () => {
        const [field] = fieldsForSurface(
            {
                fields: [
                    {
                        field: "rate",
                        widget: "number",
                        display: { surfaces: ["popup"], emptyText: "Sans donnée" },
                    },
                ],
            } as never,
            "popup"
        );
        expect(field?.["emptyText"]).toBe("Sans donnée");
    });
});
