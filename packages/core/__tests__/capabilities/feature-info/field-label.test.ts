/**
 * `display.presentation.label` and the number text — a measure reads with its label, in the
 * active language, on the three reading surfaces.
 *
 * « 16.8 » alone said neither what nor in which unit, and wrote a decimal point on a French page
 * whose legend and attribute table write « 16,8 ». The label is opt-in: a field that does not
 * declare it renders as before.
 */
import { afterEach, describe, expect, it } from "vitest";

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
    label: "Taux de pauvreté (%)",
    ...extra,
});

function surfaces(field: RenderField, properties: Record<string, unknown>) {
    return {
        popup: buildPopupContent([field], properties, CTX, { hasSidepanel: false }),
        sidepanel: buildSidePanelBody([field], properties, CTX),
        tooltip: buildTooltipText([field], properties),
    };
}

afterEach(() => localStorage.removeItem("gl-lang"));

describe("number text", () => {
    it("🛑 writes a number in the active language — French by default", () => {
        const out = surfaces(rate(), { rate: 16.8 });
        expect(out.popup.textContent).toContain("16,8");
        expect(out.sidepanel.textContent).toContain("16,8");
        expect(out.tooltip).toBe("16,8");
    });

    it("follows the active language", () => {
        localStorage.setItem("gl-lang", "en");
        expect(surfaces(rate(), { rate: 1234.5 }).tooltip).toBe("1,234.5");
    });

    it("leaves a string value as declared", () => {
        expect(surfaces(rate(), { rate: "16.8" }).tooltip).toBe("16.8");
    });
});

describe("display.presentation.label", () => {
    it("🛑 shows the label beside the value on the three surfaces", () => {
        const out = surfaces(rate({ showLabel: true }), { rate: 16.8 });
        for (const root of [out.popup, out.sidepanel]) {
            const label = root.querySelector(".gl-poi-field__label");
            expect(label?.textContent).toBe("Taux de pauvreté (%)");
            expect(root.querySelector(".gl-poi-field--labelled")?.textContent).toContain("16,8");
        }
        expect(out.tooltip).toBe("Taux de pauvreté (%) : 16,8");
    });

    it("labels the empty text too", () => {
        const out = surfaces(rate({ showLabel: true, emptyText: "Pas de donnée" }), {});
        expect(out.sidepanel.querySelector(".gl-poi-field__label")).not.toBeNull();
        expect(out.tooltip).toBe("Taux de pauvreté (%) : Pas de donnée");
    });

    it("escapes the label on the HTML text surface", () => {
        const out = surfaces(rate({ showLabel: true, label: "<b>x</b>" }), { rate: 1 });
        expect(out.tooltip).toBe("&lt;b&gt;x&lt;/b&gt; : 1");
    });

    it("renders as before when the option is omitted", () => {
        const out = surfaces(rate(), { rate: 16.8 });
        expect(out.sidepanel.querySelector(".gl-poi-field__label")).toBeNull();
        expect(out.tooltip).toBe("16,8");
    });

    it("is projected from the declared presentation block", () => {
        const [field] = fieldsForSurface(
            {
                fields: [
                    {
                        field: "rate",
                        label: "Taux",
                        widget: "number",
                        primitive: "number",
                        display: { surfaces: ["popup"], presentation: { label: true } },
                    },
                ],
            } as never,
            "popup"
        );
        expect(field?.showLabel).toBe(true);
    });
});
