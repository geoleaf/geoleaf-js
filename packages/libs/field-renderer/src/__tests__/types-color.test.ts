/**
 * `types/color.ts` — the colour component: the value as written, a picker that follows it.
 */
import { afterEach, describe, expect, it } from "vitest";

import { registerBuiltinComponents, builtinComponentIds } from "../builtins.js";
import type { FieldConfig, RenderCtx } from "../contract.js";
import { colorComponent } from "../types/color.js";

const CTX: RenderCtx = { lang: "fr" };

function field(overrides: Partial<FieldConfig> = {}): FieldConfig {
    return { id: "fill", type: "color", label: "Remplissage", ...overrides };
}

function render(value: string, ctx: RenderCtx = CTX, config = field()) {
    const changes: string[] = [];
    const el = colorComponent.formRender(value, config, (v) => changes.push(v), ctx);
    document.body.append(el);
    const text = el.querySelector<HTMLInputElement>('input[type="text"]')!;
    const picker = el.querySelector<HTMLInputElement>('input[type="color"]')!;
    return { el, text, picker, changes };
}

afterEach(() => {
    document.body.replaceChildren();
});

describe("color.formRender", () => {
    it("labels the text field and names the picker after the field", () => {
        const { el, text, picker } = render("#3366cc");
        expect(el.querySelector("label")?.htmlFor).toBe(text.id);
        expect(text.id).toBe("gl-field-fill");
        expect(picker.getAttribute("aria-label")).toContain("Remplissage");
    });

    it("keeps a value the picker cannot show, as written", () => {
        const { text, picker } = render("rgba(51, 102, 204, 0.5)");
        expect(text.value).toBe("rgba(51, 102, 204, 0.5)");
        const untouched = document.createElement("input");
        untouched.type = "color";
        expect(picker.value).toBe(untouched.value);
    });

    it.each([
        ["#36c", "#3366cc"],
        ["#3366CC80", "#3366cc"],
    ])("shows %s in the picker as %s", (value, shown) => {
        expect(render(value).picker.value).toBe(shown);
    });

    it("follows the text as it is typed, and reports it", () => {
        const { text, picker, changes } = render("");
        text.value = "#ff0000";
        text.dispatchEvent(new Event("input"));
        expect(picker.value).toBe("#ff0000");
        expect(changes).toEqual(["#ff0000"]);
    });

    it("writes the picked colour into the text, reported once", () => {
        const { text, picker, changes } = render("red");
        picker.value = "#00ff00";
        picker.dispatchEvent(new Event("input"));
        expect(text.value).toBe("#00ff00");
        expect(changes).toEqual(["#00ff00"]);
    });

    it("disables both inputs when read-only", () => {
        const { text, picker } = render("#000", { lang: "fr", readOnly: true });
        expect(text.disabled).toBe(true);
        expect(picker.disabled).toBe(true);
    });
});

describe("color.validator", () => {
    it.each([
        "#fff",
        "#ffff",
        "#ffffff",
        "#ffffff80",
        "rgb(1, 2, 3)",
        "rgba(1,2,3,.5)",
        "hsl(120 50% 50%)",
        "steelblue",
        "",
    ])("accepts %j", (value) => {
        expect(colorComponent.validator?.(value, field())).toBeNull();
    });

    it.each(["#ggg", "#12345", "url(x)", "red;background:url(x)", "expression(alert(1))"])(
        "refuses %j",
        (value) => {
            expect(colorComponent.validator?.(value, field())).toBe("form.error.color");
        }
    );

    it("refuses an empty value when required", () => {
        expect(colorComponent.validator?.("", field({ required: true }))).toBe(
            "form.error.required"
        );
    });
});

describe("registration", () => {
    it("is a built-in component", () => {
        registerBuiltinComponents();
        expect(builtinComponentIds()).toContain("color");
    });
});
