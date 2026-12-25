/**
 * A number is written in the language of the INTERFACE, which the profile or the reader chose —
 * not in the browser's, nor with a point whatever the language.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const lang = vi.hoisted(() => ({ value: "fr" }));
vi.mock("../../../src/utils/i18n/i18n.js", async (load) => ({
    ...(await load<object>()),
    getActiveLang: () => lang.value,
}));

import { renderRating } from "../../../src/capabilities/feature-info/render/fields.js";
import { buildTooltipText } from "../../../src/capabilities/feature-info/render/popup-content.js";

const rating = () =>
    renderRating({ field: "n" }, 4)?.querySelector(".gl-rating__value")?.textContent;
const price = () =>
    String(
        buildTooltipText([{ field: "p", type: "price" }], {
            p: { amount: 1234.56, currency: "EUR" },
        })
    ).replace(/\s/g, " ");

describe("values written in the interface's language", () => {
    afterEach(() => {
        lang.value = "fr";
    });

    it("a rating keeps its decimal, with the language's own separator", () => {
        expect(rating()).toBe("4,0/5");
        lang.value = "en";
        expect(rating()).toBe("4.0/5");
    });

    it("a price follows the language too, not the browser's", () => {
        expect(price()).toBe("1 234,56 €");
        lang.value = "en";
        expect(price()).toBe("€1,234.56");
    });
});
