/**
 * The form's fields, read and driven as an assistive technology and a keyboard do.
 *
 * ## The defects this pins
 *
 * - A required field said so with a CSS asterisk only: no `aria-required`, no word.
 * - The rating was a row of buttons named « 3 stars » in every language, REBUILT on each click
 *   and each hover — the focus fell to `<body>` at the first press.
 * - The gallery's « + » was a clickable `div` around an input hidden by `display: none`: no
 *   photo could be added from the keyboard. Its photos could only be reordered by dragging.
 * - The hours had a bare `span` for a label, a checkbox id shared by every hours field of the
 *   page, « Mon open » / « Mon close » in English whatever the language, and « copy to all
 *   days » rebuilt the field, dropping the focus.
 * - A tag's cross was « Remove x » in English, and the focus fell to `<body>` once it was used.
 * - The review form's stars were « 3 stars » buttons, in English.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

import type { FieldConfig, RenderCtx } from "../contract.js";
import { createFieldRendererBridge } from "../field-renderer-bridge.js";
import { ComponentRegistry } from "../registry.js";
import { textComponent } from "../types/text.js";
import { ratingComponent } from "../types/rating.js";
import { galleryComponent } from "../types/gallery.js";
import { hoursComponent } from "../types/hours.js";
import { tagsComponent } from "../types/tags.js";
import { reviewsComponent } from "../types/reviews.js";

const CTX: RenderCtx = { lang: "fr" };

function mount(el: HTMLElement): HTMLElement {
    document.body.appendChild(el);
    return el;
}

beforeEach(() => {
    document.body.innerHTML = "";
});
afterEach(() => vi.restoreAllMocks());

describe("required fields", () => {
    it("say it to assistive technology, and in words", () => {
        ComponentRegistry.register(textComponent);
        ComponentRegistry.register(ratingComponent);
        const bridge = createFieldRendererBridge(
            [
                { id: "name", type: "text", label: "Nom", required: true },
                { id: "score", type: "rating", label: "Note", required: true },
                { id: "memo", type: "text", label: "Mémo" },
            ],
            {},
            CTX
        );
        mount(bridge.el);
        const name = bridge.el.querySelector<HTMLElement>('[data-gl-field="name"] input')!;
        expect(name.getAttribute("aria-required")).toBe("true");
        const group = bridge.el.querySelector<HTMLElement>('[data-gl-field="score"] fieldset')!;
        expect(group.querySelector("legend")?.textContent).toContain("obligatoire");
        const label = bridge.el.querySelector('[data-gl-field="name"] .gl-form-label')!;
        expect(label.textContent).toContain("obligatoire");
        const memo = bridge.el.querySelector<HTMLElement>('[data-gl-field="memo"] input')!;
        expect(memo.hasAttribute("aria-required")).toBe(false);
        expect(bridge.el.querySelector('[data-gl-field="memo"]')!.textContent).not.toContain(
            "obligatoire"
        );
    });
});

describe("rating — real radios", () => {
    const field: FieldConfig = { id: "score", type: "rating", label: "Note" };

    it("a group of radios under a legend, named in the active language", () => {
        const el = mount(ratingComponent.formRender(3, field, () => undefined, CTX));
        const group = el.querySelector("fieldset")!;
        expect(group.querySelector("legend")?.textContent).toBe("Note");
        const radios = [...el.querySelectorAll<HTMLInputElement>("input[type=radio]")];
        expect(radios).toHaveLength(5);
        expect(new Set(radios.map((r) => r.name)).size).toBe(1);
        expect(radios.filter((r) => r.checked).map((r) => r.value)).toEqual(["3"]);
        const name = el.querySelector(`label[for="${radios[0]!.id}"]`)?.textContent;
        expect(name).toContain("1 sur 5");
    });

    it("a choice keeps the focused radio in place — nothing is rebuilt, not even on hover", () => {
        const onChange = vi.fn();
        const el = mount(ratingComponent.formRender(2, field, onChange, CTX));
        const radios = [...el.querySelectorAll<HTMLInputElement>("input[type=radio]")];
        const fourth = radios[3]!;
        fourth.focus();
        fourth.checked = true;
        fourth.dispatchEvent(new Event("change", { bubbles: true }));
        expect(onChange).toHaveBeenCalledWith(4);
        expect(document.activeElement).toBe(fourth);
        el.querySelector("label")!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
        expect(el.querySelectorAll("input[type=radio]")[3]).toBe(fourth);
    });

    it("half stars give a radio per half step", () => {
        const el = mount(
            ratingComponent.formRender(1.5, { ...field, halfStars: true }, () => undefined, CTX)
        );
        const radios = [...el.querySelectorAll<HTMLInputElement>("input[type=radio]")];
        expect(radios).toHaveLength(10);
        expect(radios.find((r) => r.checked)?.value).toBe("1.5");
    });
});

describe("gallery — from the keyboard", () => {
    const field: FieldConfig = { id: "photos", type: "gallery", label: "Photos" };

    beforeEach(() => {
        vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:local/preview");
    });

    it("adds with a real button that opens the file picker", () => {
        const el = mount(galleryComponent.formRender([], field, () => undefined, CTX));
        const add = el.querySelector<HTMLButtonElement>("button.gl-form-gallery__add-slot")!;
        expect(add).not.toBeNull();
        expect(add.textContent).toContain("Ajouter des photos");
        const input = el.querySelector<HTMLInputElement>("input[type=file]")!;
        const pick = vi.spyOn(input, "click").mockImplementation(() => undefined);
        add.click();
        expect(pick).toHaveBeenCalledTimes(1);
    });

    it("is a group under a legend, so that its error describes a control that stays", () => {
        ComponentRegistry.register(galleryComponent);
        const bridge = createFieldRendererBridge(
            [{ ...field, required: true }],
            { photos: ["a.png"] },
            CTX
        );
        mount(bridge.el);
        const group = bridge.el.querySelector<HTMLElement>("fieldset.gl-form-gallery")!;
        expect(group.querySelector("legend")?.textContent).toContain("Photos");
        expect(group.getAttribute("aria-describedby")).toBe("gl-field-photos-error");
    });

    it("moves a photo with buttons, the focus following it", () => {
        const onChange = vi.fn();
        const el = mount(galleryComponent.formRender(["a.png", "b.png"], field, onChange, CTX));
        const down = el.querySelector<HTMLButtonElement>(".gl-form-gallery__move--down")!;
        expect(down.getAttribute("aria-label")).toContain("photo 1");
        down.focus();
        down.click();
        expect(onChange).toHaveBeenLastCalledWith(["b.png", "a.png"]);
        const items = [...el.querySelectorAll(".gl-form-gallery__item")];
        expect(items[1]!.contains(document.activeElement)).toBe(true);
    });
});

describe("hours — a group with its own ids, in the active language", () => {
    const field: FieldConfig = { id: "open", type: "hours", label: "Horaires" };

    it("a legend, ids unique to the field, and the times named in French", () => {
        const a = mount(hoursComponent.formRender({} as never, field, () => undefined, CTX));
        const b = mount(
            hoursComponent.formRender({} as never, { ...field, id: "season" }, () => undefined, CTX)
        );
        expect(a.querySelector("fieldset legend")?.textContent).toBe("Horaires");
        const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(b.querySelector("input[type=checkbox]")!.id).toContain("season");
        const time = a.querySelector<HTMLInputElement>("input[type=time]")!;
        expect(time.getAttribute("aria-label")).toBe("Lun, ouverture");
    });

    it("each « closed » box says which day it closes, as the time fields do", () => {
        const el = mount(hoursComponent.formRender({} as never, field, () => undefined, CTX));
        // The name a screen reader reads: aria-labelledby wins over the <label>.
        const names = [...el.querySelectorAll<HTMLInputElement>("input[type=checkbox]")].map(
            (box) => {
                const ids = box.getAttribute("aria-labelledby");
                if (!ids) return box.labels?.[0]?.textContent ?? "";
                return ids
                    .split(/\s+/)
                    .map((id) => document.getElementById(id)?.textContent ?? "")
                    .join(" ");
            }
        );
        expect(names).toHaveLength(7);
        expect(names[0]).toBe("Lun Fermé");
        expect(new Set(names).size).toBe(7);
    });

    it("« copy to all days » keeps the focus on itself", () => {
        const el = mount(hoursComponent.formRender({} as never, field, () => undefined, CTX));
        const copy = el.querySelector<HTMLButtonElement>(".gl-form-hours__copy-all")!;
        copy.focus();
        copy.click();
        expect(document.activeElement).toBe(copy);
        expect(copy.isConnected).toBe(true);
    });
});

describe("tags and reviews — named in the active language", () => {
    it("a tag's cross says what it removes, and the focus goes back to the input", () => {
        const el = mount(
            tagsComponent.formRender(
                ["rouge", "bleu"],
                { id: "t", type: "tags", label: "Étiquettes" },
                () => undefined,
                CTX
            )
        );
        const cross = el.querySelector<HTMLButtonElement>(".gl-form-tag__remove")!;
        expect(cross.getAttribute("aria-label")).toBe("Retirer rouge");
        cross.focus();
        cross.click();
        expect(document.activeElement).toBe(el.querySelector("input"));
    });

    it("the review form's stars are radios named in the active language", () => {
        const el = mount(
            reviewsComponent.formRender(
                [],
                { id: "r", type: "reviews", label: "Avis" },
                () => undefined,
                CTX
            )
        );
        el.querySelector<HTMLButtonElement>(".gl-form-reviews__add")!.click();
        const radios = [...el.querySelectorAll<HTMLInputElement>("input[type=radio]")];
        expect(radios).toHaveLength(5);
        expect(el.querySelector(`label[for="${radios[2]!.id}"]`)?.textContent).toContain("3 sur 5");
        expect(el.textContent).not.toContain("stars");
    });
});
