/**
 * The address search, read as an assistive technology reads it.
 *
 * ## The defects this pins
 *
 * - Two nested `role="search"` landmarks — the control and its pill — for one search.
 * - The combobox pointed at its list by `aria-owns`, ARIA 1.1's pattern: axe reported the
 *   combobox missing a required attribute on every scan of the results.
 * - The arrows marked an option `aria-selected` and never said so: the focus stays in the
 *   input, and without `aria-activedescendant` a screen reader heard nothing move.
 * - The list's id was fixed: two controls on one page shared it.
 * - How many results came back was said to the eye only.
 * - The icons of the clear and submit buttons were read as images, unnamed.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { mountGeocodingControl, type GeocodingControlHandle } from "../control.js";
import type { IGeocodingProvider } from "../provider.js";
import type { GeocodingConfig } from "../types.js";

const CONFIG = {
    debounceMs: 0,
    minChars: 3,
    resultLimit: 5,
    placeholder: "Rechercher…",
    position: "top-right",
} as GeocodingConfig;

const RESULTS = [
    { label: "Rosario, Santa Fe", lat: -32.9, lng: -60.6 },
    { label: "Rosario, Uruguay", lat: -34.3, lng: -57.3 },
];

let container: HTMLElement;
const handles: GeocodingControlHandle[] = [];

function mount(): HTMLElement {
    const provider = { search: vi.fn(async () => RESULTS) } as unknown as IGeocodingProvider;
    handles.push(mountGeocodingControl(container, provider, CONFIG, vi.fn()));
    return container.querySelectorAll<HTMLElement>(".gl-geocoding-ctrl")[handles.length - 1]!;
}

async function search(ctrl: HTMLElement): Promise<HTMLInputElement> {
    const input = ctrl.querySelector<HTMLInputElement>("input")!;
    input.value = "Rosario";
    input.dispatchEvent(new Event("input"));
    await new Promise((r) => setTimeout(r, 5));
    return input;
}

beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
});

afterEach(() => {
    handles.splice(0).forEach((h) => h.destroy());
    container.remove();
});

describe("address search — landmarks and names", () => {
    it("one search landmark, and icons hidden from assistive technology", () => {
        const ctrl = mount();
        expect(
            ctrl.querySelectorAll('[role="search"]').length +
                (ctrl.matches('[role="search"]') ? 1 : 0)
        ).toBe(1);
        const icons = [...ctrl.querySelectorAll("svg")];
        expect(icons.length).toBeGreaterThan(0);
        expect(icons.every((svg) => svg.getAttribute("aria-hidden") === "true")).toBe(true);
    });
});

describe("address search — an ARIA 1.2 combobox", () => {
    it("controls its list, whose id is its own", () => {
        const first = mount();
        const second = mount();
        const a = first.querySelector("input")!;
        const b = second.querySelector("input")!;
        expect(a.hasAttribute("aria-owns")).toBe(false);
        const list = document.getElementById(a.getAttribute("aria-controls")!);
        expect(list?.getAttribute("role")).toBe("listbox");
        expect(b.getAttribute("aria-controls")).not.toBe(a.getAttribute("aria-controls"));
    });

    it("names its list, as ARIA requires of a listbox: by the field that controls it", () => {
        const input = mount().querySelector("input")!;
        const list = document.getElementById(input.getAttribute("aria-controls")!)!;
        expect(list.getAttribute("aria-label")).toBeTruthy();
        expect(list.getAttribute("aria-label")).toBe(input.getAttribute("aria-label"));
    });

    it("the arrows move the active option, and the input says which one", async () => {
        const input = await search(mount());
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
        const active = document.getElementById(input.getAttribute("aria-activedescendant")!);
        expect(active?.textContent).toContain("Rosario, Santa Fe");
        expect(active?.getAttribute("aria-selected")).toBe("true");
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
        expect(
            document.getElementById(input.getAttribute("aria-activedescendant")!)?.textContent
        ).toContain("Uruguay");
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        expect(input.hasAttribute("aria-activedescendant")).toBe(false);
    });

    it("says how many results came back, in its status line", async () => {
        const ctrl = mount();
        await search(ctrl);
        const status = ctrl.querySelector<HTMLElement>('[role="status"]')!;
        expect(status.hidden).toBe(false);
        expect(status.textContent).toContain("2");
        // Out of sight: the list shows the results.
        expect(status.classList.contains("gl-geocoding-sr-only")).toBe(true);
    });
});
