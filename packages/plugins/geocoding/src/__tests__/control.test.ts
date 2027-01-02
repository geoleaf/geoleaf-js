/**
 * The address search: what is typed, what is asked, what the results panel shows, and what a
 * screen reader is told.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountGeocodingControl, type GeocodingControlHandle } from "../control.js";
import type { IGeocodingProvider } from "../provider.js";
import type { GeocodingConfig, GeocodingResult } from "../types.js";

const CONFIG: GeocodingConfig = {
    debounceMs: 0,
    minChars: 3,
    resultLimit: 5,
    placeholder: "Search…",
};
const ROSARIO: GeocodingResult[] = [
    { label: "Rosario, Santa Fe", lat: -32.9, lng: -60.6 },
    { label: "Rosario, Uruguay", lat: -34.3, lng: -57.3, detail: "city" },
    { label: "Rosario, Mexico", lat: 23, lng: -105.8 },
];

const ask = vi.fn<IGeocodingProvider["search"]>();
const onSelect = vi.fn();
const ui = { registerPanelPane: vi.fn(), openPane: vi.fn(() => true), closePane: vi.fn() };
const page = globalThis as { GeoLeaf?: unknown };
const before = page.GeoLeaf;
let search: GeocodingControlHandle;

function one<T extends Element>(selector: string): T {
    const el = document.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
}
const input = () => one<HTMLInputElement>(".gl-geocoding-field input");
const clear = () => one<HTMLButtonElement>(".gl-geocoding-field button");
const list = () => one<HTMLElement>(".gl-geocoding-results");
const options = () => [...list().children];
const status = () => one<HTMLElement>(".gl-geocoding-panel .gl-geocoding-status");
/** What the page's polite region holds: what a screen reader was told, in order. */
const said = () =>
    [...document.querySelectorAll('[aria-live="polite"]')].map((r) => r.textContent).join("|");
const press = (key: string): KeyboardEvent => {
    const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    input().dispatchEvent(e);
    return e;
};
const settle = () => new Promise((r) => setTimeout(r, 5));
async function type(text: string): Promise<void> {
    input().value = text;
    input().dispatchEvent(new Event("input"));
    await settle();
}

beforeEach(() => {
    vi.clearAllMocks();
    // What an earlier test said, and the pause it puts between two announcements.
    for (const region of document.querySelectorAll("[aria-live]")) region.replaceChildren();
    ask.mockResolvedValue([]);
    page.GeoLeaf = { UI: ui };
    search = mountGeocodingControl({ search: ask }, CONFIG, onSelect);
});

afterEach(() => {
    search.destroy();
    page.GeoLeaf = before;
});

describe("typing", () => {
    it("asks nothing under the minimum, and says how much to type", async () => {
        await type("ab");
        expect(ask).not.toHaveBeenCalled();
        expect(status().textContent).toBe("Saisissez au moins 3 caractères.");
        expect(ui.openPane).not.toHaveBeenCalled();
    });

    it("shows the results in the panel, their number and their detail", async () => {
        ask.mockResolvedValueOnce(ROSARIO);
        await type("Rosario");
        expect(ask).toHaveBeenCalledWith("Rosario", 5, expect.any(AbortSignal));
        expect(ui.openPane).toHaveBeenCalledWith("geocoding");
        expect(options()).toHaveLength(3);
        expect(options()[1]?.querySelector("span")?.textContent).toBe("city");
        expect(status().textContent).toContain("3");
    });

    it("says so when nothing is found — an empty list reads as a bug", async () => {
        await type("PT-999999");
        expect(ui.openPane).toHaveBeenCalledWith("geocoding");
        expect(status().textContent).toBe("Aucun résultat");
        expect(list().hidden).toBe(true);
    });

    it("drops an answer that comes after the text has changed", async () => {
        let answer: (r: GeocodingResult[]) => void = () => undefined;
        ask.mockImplementationOnce(() => new Promise((r) => (answer = r)));
        await type("Ros");
        input().value = "Lyon";
        answer(ROSARIO);
        await settle();
        expect(options()).toHaveLength(0);
    });

    it("writes a result as text, never as markup", async () => {
        ask.mockResolvedValueOnce([{ label: "<img src=x>", lat: 0, lng: 0, detail: "<b>x</b>" }]);
        await type("xss");
        expect(options()[0]?.textContent).toBe("<img src=x><b>x</b>");
        expect(list().querySelector("img, b")).toBeNull();
    });
});

describe("choosing", () => {
    beforeEach(async () => {
        ask.mockResolvedValueOnce(ROSARIO);
        await type("Rosario");
    });

    it("by a click: the field takes the name, the panel closes", () => {
        options()[1]?.querySelector("span")?.click();
        expect(onSelect).toHaveBeenCalledWith(ROSARIO[1]);
        expect(input().value).toBe("Rosario, Uruguay");
        expect(ui.closePane).toHaveBeenCalledWith("geocoding");
    });

    it("by the arrows, which stop at both ends, and Enter", () => {
        const active = () =>
            document.getElementById(input().getAttribute("aria-activedescendant")!);
        press("ArrowUp");
        expect(active()?.textContent).toBe("Rosario, Mexico");
        press("ArrowDown");
        expect(active()?.textContent).toBe("Rosario, Mexico");
        press("ArrowUp");
        press("ArrowUp");
        press("ArrowUp");
        expect(active()?.textContent).toBe("Rosario, Santa Fe");
        expect(active()?.getAttribute("aria-selected")).toBe("true");
        press("Enter");
        expect(onSelect).toHaveBeenCalledWith(ROSARIO[0]);
        expect(input().hasAttribute("aria-activedescendant")).toBe(false);
    });

    it("Escape gives up the results, then the text, then leaves the key to the interface", () => {
        expect(press("Escape").defaultPrevented).toBe(true);
        expect(options()).toHaveLength(0);
        expect(input().value).toBe("Rosario");
        expect(press("Escape").defaultPrevented).toBe(true);
        expect(input().value).toBe("");
        expect(document.activeElement).toBe(input());
        expect(press("Escape").defaultPrevented).toBe(false);
    });

    it("the clear button empties all and keeps the focus in the field", () => {
        expect(clear().hidden).toBe(false);
        clear().click();
        expect(input().value).toBe("");
        expect(options()).toHaveLength(0);
        expect(clear().hidden).toBe(true);
        expect(ui.closePane).toHaveBeenCalledWith("geocoding");
        expect(document.activeElement).toBe(input());
    });
});

describe("what a screen reader is told", () => {
    it("one search landmark, a combobox that controls a named list, silent icons", () => {
        expect(document.querySelectorAll('[role="search"]')).toHaveLength(1);
        expect(input().type).toBe("text");
        expect(input().getAttribute("role")).toBe("combobox");
        expect(document.getElementById(input().getAttribute("aria-controls")!)).toBe(list());
        expect(list().getAttribute("aria-label")).toBe(input().getAttribute("aria-label"));
        const icons = [...document.querySelectorAll(".gl-geocoding-field svg")];
        expect(icons).toHaveLength(2);
        expect(icons.every((svg) => svg.getAttribute("aria-hidden") === "true")).toBe(true);
    });

    it("🛑 the number of results is said, though its pane was closed when it was written", async () => {
        ask.mockResolvedValueOnce(ROSARIO.slice(0, 2));
        await type("Rosario");
        await vi.waitFor(() => expect(said()).toContain(status().textContent));
    });

    it("🛑 a choice does not ask for three characters", async () => {
        ask.mockResolvedValueOnce(ROSARIO);
        await type("Rosario");
        press("ArrowDown");
        press("Enter");
        await vi.waitFor(() => expect(said()).not.toBe(""));
        expect(status().closest("[aria-live], [role=status]")).toBeNull();
        expect(said()).not.toContain("caractères");
    });

    it("two searches on one page have two lists", () => {
        const first = list().id;
        const other = mountGeocodingControl({ search: ask }, {}, onSelect);
        const ids = [...document.querySelectorAll(".gl-geocoding-results")].map((l) => l.id);
        expect(new Set(ids).size).toBe(2);
        expect(ids).toContain(first);
        // No profile text: the label of the plugin.
        const all = document.querySelectorAll<HTMLInputElement>(".gl-geocoding-field input");
        expect(all[1]?.placeholder).toContain("adresse");
        other.destroy();
    });
});

describe("its place", () => {
    it("declares its panel, and waits out of sight until the interface takes it", () => {
        expect(ui.registerPanelPane).toHaveBeenCalledWith(
            expect.objectContaining({ id: "geocoding", selector: ".gl-geocoding-panel" })
        );
        expect(input().closest("[hidden]")).not.toBeNull();
    });

    it("leaves the page whole, even once the interface has taken it", () => {
        const pane = document.createElement("div");
        document.body.append(pane);
        pane.append(one(".gl-geocoding-field"), one(".gl-geocoding-panel"));
        search.destroy();
        expect(document.querySelector('[class^="gl-geocoding"]')).toBeNull();
        pane.remove();
    });
});
