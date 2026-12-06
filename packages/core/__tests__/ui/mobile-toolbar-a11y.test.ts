/**
 * The mobile toolbar is ONE tab stop, and its two on/off buttons say whether they are on.
 *
 * The roving tabindex was installed while the bar was still detached: it keeps only the
 * buttons with an `offsetParent`, and a detached button has none, so it found no button,
 * set no `tabindex`, and every button stayed a tab stop until the first one got focus.
 * Fullscreen and geolocation toggled a class only; geolocation even carried an
 * `aria-expanded`, as if it opened a sheet.
 *
 * jsdom lays nothing out, so `offsetParent` is always `null` there: it is stubbed to the
 * parent of a CONNECTED element, which is what a browser answers for a displayed one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/utils/i18n/i18n.js", () => ({
    getLabel: (k: string) => k,
}));

import {
    initMobileToolbar,
    destroyMobileToolbar,
} from "../../src/kernel/ui/mobile/mobile-toolbar.js";

const offsetParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetParent");

beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, "offsetParent", {
        configurable: true,
        get(this: HTMLElement) {
            return this.isConnected ? this.parentElement : null;
        },
    });
    (globalThis as Record<string, unknown>).GeoLeaf = {
        registry: { getAll: () => [] },
        plugins: { getLazyUISlots: () => [] },
    };
});

afterEach(() => {
    destroyMobileToolbar();
    if (offsetParent) Object.defineProperty(HTMLElement.prototype, "offsetParent", offsetParent);
    delete (globalThis as Record<string, unknown>).GeoLeaf;
    document.body.replaceChildren();
});

/** The map container: the geolocation state event is dispatched on it. */
let mapEl: HTMLElement;

function mount(): HTMLElement {
    const glMain = document.createElement("div");
    mapEl = document.createElement("div");
    glMain.appendChild(mapEl);
    document.body.appendChild(glMain);
    initMobileToolbar({
        glMain,
        showGeolocation: true,
        map: { zoomIn() {}, zoomOut() {}, getContainer: () => mapEl, getZoom: () => 5 },
    });
    return glMain;
}

describe("barre mobile — un seul arrêt de tabulation, des états dits", () => {
    it("une fois dans la page, un seul bouton est dans l'ordre de tabulation", () => {
        const glMain = mount();
        const buttons = Array.from(
            glMain.querySelectorAll<HTMLElement>(".gl-map-toolbar__btn, .gl-map-toolbar__reset")
        );
        expect(buttons.length).toBeGreaterThan(1);
        const stops = buttons.filter((b) => b.getAttribute("tabindex") !== "-1");
        expect(stops).toHaveLength(1);
        expect(stops[0]?.getAttribute("tabindex")).toBe("0");
    });

    it("un bouton injecté après l'installation n'ajoute pas d'arrêt", async () => {
        // Capabilities (language, palette, theme toggle) and plugins append their button to the
        // bar after it is installed: each one stayed a tab stop of its own.
        const glMain = mount();
        const scroll = glMain.querySelector(".gl-map-toolbar__scroll") ?? glMain;
        const late = document.createElement("button");
        late.className = "gl-map-toolbar__btn";
        scroll.appendChild(late);
        await Promise.resolve(); // MutationObserver callbacks run as microtasks
        const stops = Array.from(
            glMain.querySelectorAll<HTMLElement>(".gl-map-toolbar__btn, .gl-map-toolbar__reset")
        ).filter((b) => b.getAttribute("tabindex") !== "-1");
        expect(stops).toHaveLength(1);
    });

    it("la géolocalisation est une bascule, pas un menu", () => {
        const glMain = mount();
        const geoloc = glMain.querySelector('[data-gl-sheet="geoloc"]');
        expect(geoloc).not.toBeNull();
        expect(geoloc?.getAttribute("aria-pressed")).toBe("false");
        expect(geoloc?.hasAttribute("aria-expanded")).toBe(false);
        mapEl.dispatchEvent(
            new CustomEvent("geoleaf:geolocation:statechange", { detail: { active: true } })
        );
        expect(geoloc?.getAttribute("aria-pressed")).toBe("true");
    });

    it("le plein écran dit s'il est actif", () => {
        const glMain = mount();
        const fullscreen = glMain.querySelector('[data-gl-toolbar-action="fullscreen"]');
        expect(fullscreen?.getAttribute("aria-pressed")).toBe("false");
    });
});
