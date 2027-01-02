/** The shape of an address is judged in one reading, and an address has a length. */
import { describe, expect, it } from "vitest";
import { GeoJSONCore } from "../../src/kernel/geojson/core.js";
import { validateEmail } from "../../src/utils/validators/general-validators.js";
import { isEmailShape } from "../../src/utils/validators/email-shape.js";

describe("the shape of an e-mail address", () => {
    it.each(["a@b.c", "user+tag@sub.example.com", "a@b.c.", "a@b..c"])("accepts %s", (text) => {
        expect(isEmailShape(text)).toBe(true);
    });

    it.each(["a", "a@b", "a@.b", "a@b.", "a b@c.d", "a@b@c.d", "@b.c"])("refuses %s", (text) => {
        expect(isEmailShape(text)).toBe(false);
    });

    it("refuses an address longer than mail allows", () => {
        expect(validateEmail(`${"a".repeat(248)}@b.com`).valid).toBe(true);
        expect(validateEmail(`${"a".repeat(249)}@b.com`).valid).toBe(false);
    });

    it("judges a long run of dots as fast as a long word", () => {
        const email = `a@${".".repeat(80_000)} `;
        const start = performance.now();
        GeoJSONCore.validateFeatureCollection({
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    id: 1,
                    geometry: { type: "Point", coordinates: [1, 1] },
                    properties: { email },
                },
            ],
        } as never);
        expect(performance.now() - start).toBeLessThan(200);
    });
});
