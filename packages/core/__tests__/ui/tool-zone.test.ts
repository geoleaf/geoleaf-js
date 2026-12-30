/**
 * The options of a running tool: a button outlives the option it shows, so that neither a press nor
 * the focus is lost when a value changes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createToolZone } from "../../src/kernel/ui/shell/tool-zone.ts";

const none = (): void => undefined;
let zone: ReturnType<typeof createToolZone>;

/** The buttons, by their text. */
const button = (name: string): HTMLButtonElement => {
    const found = [...zone.el.querySelectorAll("button")].find((b) => b.textContent === name);
    if (!found) throw new Error(`no button: ${name}`);
    return found;
};

beforeEach(() => {
    zone = createToolZone();
    document.body.append(zone.el);
});
afterEach(() => zone.el.remove());

describe("the options of a tool", () => {
    it("draws the tool's own icon, its full name and its state", () => {
        zone.show([
            {
                label: "Aire",
                iconPath: "M0 0h24",
                description: "Mesurer une aire",
                isPressed: true,
                run: none,
            },
            { label: "Rétablir", isDisabled: true, run: none },
        ]);
        expect(button("Aire").querySelector("path")?.getAttribute("d")).toBe("M0 0h24");
        expect(button("Aire").getAttribute("aria-label")).toBe("Mesurer une aire");
        expect(button("Aire").title).toBe("Mesurer une aire");
        expect(button("Aire").getAttribute("aria-pressed")).toBe("true");
        expect(button("Rétablir").disabled).toBe(true);
    });

    it("tells the tool when no pointer pressed the option", () => {
        const run = vi.fn();
        zone.show([{ label: "Aire", run }]);
        button("Aire").dispatchEvent(new MouseEvent("click", { detail: 1 }));
        button("Aire").dispatchEvent(new MouseEvent("click", { detail: 0 }));
        expect(run.mock.calls).toEqual([[false], [true]]);
    });

    it("🛑 keeps the tool's own element in place when the titles and texts around it change", () => {
        const element = document.createElement("input");
        zone.show([{ heading: "Zones" }, { text: "aucune" }, { element }]);
        element.focus();
        zone.show([{ heading: "Zones (2)" }, { text: "deux" }, { element }]);
        expect(document.activeElement).toBe(element);
        expect(zone.el.textContent).toBe("Zones (2)deux");
    });

    it("🛑 keeps its buttons from one drawing to the next, with what the new option runs", () => {
        const first = vi.fn();
        const second = vi.fn();
        zone.show([{ label: "Placer", description: "Placer le point", run: first }]);
        const kept = button("Placer");
        kept.focus();
        zone.show([{ label: "Annuler", run: second }, { text: "calcul" }]);
        expect(button("Annuler")).toBe(kept);
        expect(document.activeElement).toBe(kept);
        expect(kept.hasAttribute("aria-label")).toBe(false);
        kept.click();
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
    });

    it("🛑 hands the focus on when its button goes, or is no longer of use", () => {
        zone.show([
            { label: "Aire", run: none },
            { label: "Rétablir", run: none },
        ]);
        button("Rétablir").focus();
        zone.show([
            { label: "Aire", run: none },
            { label: "Rétablir", isDisabled: true, run: none },
        ]);
        expect(document.activeElement).toBe(button("Aire"));
        zone.show([{ text: "12 m²" }, { label: "Effacer", run: none }]);
        expect(document.activeElement).toBe(button("Effacer"));
    });

    it("titles a group of choices", () => {
        zone.show([{ heading: "Durée" }, { label: "5 min", run: none }]);
        expect(zone.el.querySelector("h3")?.textContent).toBe("Durée");
    });

    it("leaves the focus alone when it is elsewhere", () => {
        zone.show([{ label: "Aire", run: none }]);
        zone.show([{ label: "Aire", isDisabled: true, run: none }]);
        expect(document.activeElement).toBe(document.body);
    });
});
