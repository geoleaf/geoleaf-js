/**
 * The editable numeric scale can be used from the keyboard.
 *
 * The denominator was a clickable `<span>`: no tab stop, no role, no name. Its input had only
 * a placeholder for a label; Escape did nothing and blur then applied whatever was typed; the
 * focus fell on `<body>` once the input was hidden; « Zoom: » was hard-coded in English.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/utils/i18n/i18n.js", () => ({
    getLabel: (k: string, ...args: unknown[]) => [k, ...args].join("|"),
    getActiveLang: () => "fr",
}));

const { ScaleControl } = await import("../../../src/capabilities/scale/scale-control.js");

type Scale = typeof ScaleControl & {
    _numericElement: HTMLElement;
    _inputElement: HTMLInputElement;
    _zoomElement: HTMLElement;
};

let map: Record<string, unknown>;
let parent: HTMLElement;

beforeEach(() => {
    parent = document.createElement("div");
    document.body.appendChild(parent);
    map = {
        getZoom: () => 10,
        getCenter: () => ({ lat: 48.8, lng: 2.3 }),
        on: vi.fn(),
        off: vi.fn(),
        setView: vi.fn(),
    };
});

afterEach(() => {
    document.body.replaceChildren();
});

function editable(): Scale {
    const s = ScaleControl as Scale;
    s._map = map as never;
    s._config = { scaleNumeric: true, scaleNumericEditable: true, scaleNivel: true } as never;
    s._eventHandlers = {} as never;
    s._createCustomScaleBlock(parent);
    return s;
}

function key(target: HTMLElement, k: string): void {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
}

describe("échelle éditable — clavier et noms", () => {
    it("le dénominateur est un bouton dont le nom dit l'échelle courante", () => {
        const s = editable();
        expect(s._numericElement.tagName).toBe("BUTTON");
        expect(s._numericElement.getAttribute("type")).toBe("button");
        const name = s._numericElement.getAttribute("aria-label") ?? "";
        expect(name).toContain("aria.scale.edit");
        expect(name).toContain(s._numericElement.textContent ?? "∅");
    });

    // RGAA 11.1.3: a name given by `aria-label` alone is invisible; the `title` shows it.
    it("le champ a une étiquette, visible au survol", () => {
        const s = editable();
        expect(s._inputElement.getAttribute("aria-label")).toBe("aria.scale.input");
        expect(s._inputElement.title).toBe("aria.scale.input");
    });

    it("Échap annule sans appliquer, et rend le focus au bouton", () => {
        const s = editable();
        s._numericElement.click();
        expect(document.activeElement).toBe(s._inputElement);
        s._inputElement.value = "5000";
        key(s._inputElement, "Escape");
        expect(map.setView).not.toHaveBeenCalled();
        expect(s._inputElement.style.display).toBe("none");
        expect(document.activeElement).toBe(s._numericElement);
    });

    it("Entrée applique une fois, et rend le focus au bouton", () => {
        const s = editable();
        s._numericElement.click();
        s._inputElement.value = "5000";
        key(s._inputElement, "Enter");
        expect(map.setView).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(s._numericElement);
    });

    it("le niveau de zoom passe par les dictionnaires", () => {
        const s = editable();
        expect(s._zoomElement.textContent).toBe("ui.scale.zoom|10,00");
    });
});
