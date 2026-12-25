/**
 * A component is handed what the feature holds for its field — and a feature may hold nothing.
 *
 * The contract typed `value` as always present, which made every guard a component wrote
 * against `null` look dead to the compiler: removing them on its word would have made the
 * form throw on a new feature. The contract now says `TValue | null | undefined`, and this
 * suite holds every built-in component to it, on both of its surfaces.
 */
import { describe, expect, it } from "vitest";

import { builtinComponentIds, registerBuiltinComponents } from "../builtins.js";
import type { FieldConfig, RenderCtx } from "../contract.js";
import { ComponentRegistry } from "../registry.js";

registerBuiltinComponents();

const CTX: RenderCtx = { lang: "fr" };
const ABSENT = [null, undefined] as const;

function fieldOf(type: string, extra: Partial<FieldConfig> = {}): FieldConfig {
    return { id: `f-${type}`, type, label: type, ...extra };
}

describe("every built-in component, handed an absent value", () => {
    const ids = builtinComponentIds();

    it("covers the whole catalogue", () => {
        expect(ids.length).toBeGreaterThanOrEqual(24);
    });

    describe.each(ids)("%s", (id) => {
        const component = ComponentRegistry.get(id);

        it.each(ABSENT)("renders its form for %s", (value) => {
            const el = component?.formRender(value, fieldOf(id), () => {}, CTX);
            expect(el).toBeInstanceOf(HTMLElement);
        });

        it.each(ABSENT)("renders its multiple form for %s", (value) => {
            const field = fieldOf(id, { multiple: true, options: [{ value: "a", label: "A" }] });
            expect(component?.formRender(value, field, () => {}, CTX)).toBeInstanceOf(HTMLElement);
        });

        it.each(ABSENT)("validates %s as missing when required, without throwing", (value) => {
            if (!component?.validator) return;
            const verdict = component.validator(value, fieldOf(id, { required: true }));
            expect(typeof verdict).toBe("string");
        });

        it.each(ABSENT)("accepts %s when the field is optional", (value) => {
            if (!component?.validator) return;
            expect(component.validator(value, fieldOf(id))).toBeNull();
        });
    });
});
