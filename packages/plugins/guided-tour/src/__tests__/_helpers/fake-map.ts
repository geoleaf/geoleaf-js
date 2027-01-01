/**
 * A page with an interface, a map and a few functions: what the tour reads and drives, reduced to
 * what it asks for. happy-dom lays nothing out, so every element is given a box unless hidden.
 */
import { vi } from "vitest";
import words from "../../tour/lang/lang-fr.js";

/** What the page was asked, in order. */
export interface FakePage {
    readonly calls: string[];
    readonly view: { lat: number; lng: number; zoom: number; bearing: number; pitch: number };
    theme: string;
    basemap: string;
    filter: unknown;
    readonly layers: Map<string, boolean>;
    /** Who decided for a layer; the theme when it is not there. */
    readonly sources: Map<string, string>;
    readonly panels: Set<string>;
    /** The functions drawn; take one away and its step leaves. */
    readonly functions: Set<string>;
    profile: string;
    readonly config: Record<string, unknown>;
    button(fn: string): HTMLElement;
}

const BOX = { x: 100, y: 100, width: 40, height: 20, top: 100, left: 100, right: 140, bottom: 120 };

/** Installs the page; `vi.unstubAllGlobals()` and an empty body take it away. */
export function installPage(
    functions: readonly string[] = ["a", "b", "c", "core.layers"]
): FakePage {
    vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
        return (this.closest("[hidden]") ? [] : [BOX]) as unknown as DOMRectList;
    });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(BOX as DOMRect);
    const page: FakePage = {
        calls: [],
        view: { lat: 45, lng: 6, zoom: 9, bearing: 0, pitch: 0 },
        theme: "one",
        basemap: "plan",
        filter: null,
        layers: new Map([
            ["roads", true],
            ["huts", false],
        ]),
        sources: new Map(),
        panels: new Set(),
        functions: new Set(functions),
        profile: "demo",
        config: {},
        button(fn) {
            const found = document.querySelector<HTMLElement>(`[data-fn="${fn}"]`);
            if (found) return found;
            const button = document.createElement("button");
            button.dataset["fn"] = fn;
            button.addEventListener("click", () => {
                page.calls.push(`click ${fn}`);
                if (fn === "core.layers") page.panels.add("layers");
            });
            document.body.append(button);
            return button;
        },
    };
    const container = document.createElement("div");
    document.body.append(container);
    const map = {
        getCenter: () => ({ lat: page.view.lat, lng: page.view.lng }),
        getZoom: () => page.view.zoom,
        getBearing: () => page.view.bearing,
        getPitch: () => page.view.pitch,
        setView: (center: object, zoom: number, angle: object) =>
            void Object.assign(page.view, center, { zoom }, angle),
        getContainer: () => container,
    };
    vi.stubGlobal("GeoLeaf", {
        Core: { getMap: () => map },
        I18n: {
            registerLang: () => Promise.resolve(),
            getLabel: (key: string) => (words as Record<string, string>)[key] ?? key,
        },
        Config: {
            getActiveProfileId: () => page.profile,
            get: (path: string, fallback: unknown) => page.config[path] ?? fallback,
        },
        ThemeSelector: {
            getCurrentTheme: () => page.theme,
            setTheme: (id: string) => Promise.resolve(void (page.theme = id)),
        },
        Baselayers: {
            getActiveKey: () => page.basemap,
            setActive: (key: string) => void (page.basemap = key),
        },
        Filter: {
            getActiveFilter: () => page.filter,
            applyFilter: (state: unknown) => void (page.filter = state),
        },
        Layers: {
            listLayerIds: () => [...page.layers.keys()],
            isEnabled: (id: string) => page.layers.get(id) ?? false,
            isVisible: (id: string) => page.layers.get(id) ?? false,
            // As the core: nothing but another choice of the user outranks theirs.
            setVisibility: (id: string, isOn: boolean, source: string) => {
                if (page.sources.get(id) === "user" && source !== "user") return;
                page.layers.set(id, isOn);
                page.sources.set(id, source);
            },
        },
        UI: {
            listFunctions: () =>
                [...page.functions].map((id) => ({ id, label: id, place: "ribbon" })),
            revealFunction: (fn: string) => {
                page.calls.push(`reveal ${fn}`);
                const element = page.functions.has(fn) ? page.button(fn) : null;
                const release = (): void => void page.calls.push(`release ${fn}`);
                return Promise.resolve(element && { element, release });
            },
            getOpenPanels: () => [...page.panels],
            openPanel: (id: string) => Boolean(page.panels.add(id)),
            closePanel: (id: string) => void page.panels.delete(id),
        },
    });
    return page;
}

/** The bubble on screen, as the user reads it. */
export const bubble = (): HTMLElement | null => document.querySelector(".gl-guided-tour__bubble");
export const title = (): string | undefined => bubble()?.querySelector("h2")?.textContent;
export const rank = (): string | undefined =>
    bubble()?.querySelector(".gl-guided-tour__rank")?.textContent;

/** Presses a button of the bubble, or of a window, by its look. */
export function press(selector: string): void {
    const button = document.querySelector<HTMLElement>(selector);
    if (!button) throw new Error(`nothing to press: ${selector}`);
    button.click();
}
export const NEXT = ".gl-guided-tour__bubble .is-main";
export const PREVIOUS = ".gl-guided-tour__bubble .is-plain";
export const QUIT = ".gl-guided-tour__bubble .is-quit";

/** Presses a key where the focus is. */
export function key(name: string, target: EventTarget = document.activeElement ?? document): Event {
    const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
}

/** Waits until something holds. */
export function until(read: () => unknown): Promise<void> {
    return vi.waitFor(() => {
        if (!read()) throw new Error("not yet");
    });
}
