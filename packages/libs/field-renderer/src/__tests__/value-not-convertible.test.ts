/**
 * A record whose value is `{"toString": 1, "valueOf": 1}` — ordinary JSON — opened no form at all:
 * the input it was assigned to threw. The form opens, and the record is not changed by opening it.
 */
import { describe, expect, it } from "vitest";
import type { FieldConfig, RenderCtx } from "../contract.js";
import { convertible } from "../convertible.js";
import { createFieldRendererBridge } from "../field-renderer-bridge.js";
import { registerBuiltinComponents } from "../builtins.js";
import { escapeHtml } from "../sanitize.js";
import { email, maxLength, range } from "../validators.js";

const HOSTILE: unknown = JSON.parse('{"toString":1,"valueOf":1}');
const TEXT = '{"toString":1,"valueOf":1}';
const TYPES = ["text", "longtext", "email", "phone", "url", "color", "date", "number"];

registerBuiltinComponents();

function formOf(type: string, value: unknown) {
    const schema = [{ id: "a", type, label: "A" } as FieldConfig];
    return createFieldRendererBridge(schema, { a: value }, { lang: "en" } as unknown as RenderCtx);
}

describe("a value that cannot be converted", () => {
    it.each(TYPES)("opens a %s field, and can be validated", (type) => {
        const form = formOf(type, HOSTILE);
        expect(form.el.querySelector("input, textarea")).not.toBeNull();
        expect(() => form.validate()).not.toThrow();
        expect(form.getValues()["a"]).toBe(HOSTILE);
    });

    it("is one item of a list, and the others stay", () => {
        const inputs = formOf("list", ["a", HOSTILE]).el.querySelectorAll("input");
        expect([...inputs].map((input) => input.value)).toEqual(["a", TEXT]);
    });

    it("is replaced where it is, and nothing else is copied", () => {
        const sound = { a: [1, { b: null }], d: new Date(0) };
        expect(convertible(sound)).toBe(sound);
        expect(convertible({ a: [HOSTILE], b: 2 })).toEqual({ a: [TEXT], b: 2 });
    });

    it("is escaped and judged as the text it stands for", () => {
        expect(escapeHtml(HOSTILE as string)).toContain("toString");
        expect(maxLength(HOSTILE, 3)).toBe("form.error.maxLength");
        expect(range(HOSTILE, 0, 1)).toBeNull();
    });
});

describe("the shape of an e-mail address", () => {
    it("keeps what it accepted, and refuses an address longer than mail allows", () => {
        for (const text of ["a@b.c", "user+tag@sub.example.com"]) expect(email(text)).toBeNull();
        for (const text of ["a", "a@b", "a@.b", "a b@c.d"]) expect(email(text)).not.toBeNull();
        expect(email(`${"a".repeat(248)}@b.com`)).toBeNull();
        expect(email(`${"a".repeat(249)}@b.com`)).toBe("form.error.email");
    });

    it("judges a long run of dots as fast as a long word", () => {
        const start = performance.now();
        expect(email(`a@${".".repeat(80_000)} `)).toBe("form.error.email");
        expect(performance.now() - start).toBeLessThan(200);
    });
});
