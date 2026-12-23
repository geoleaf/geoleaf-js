import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
    handleClick,
    closePopup,
    destroyPopup,
    getPopupFeature,
} from "../../../src/capabilities/feature-info/surfaces/popup.js";
import {
    isSidePanelOpen,
    destroySidePanel,
} from "../../../src/capabilities/feature-info/surfaces/sidepanel.js";

type ClickDetail = Parameters<typeof handleClick>[0];
interface GeoLeafStub {
    GeoJSON: { getLayerConfig: (id: string) => unknown };
    Core: { getMap: () => unknown };
    I18n: { t: (key: string, fb: string) => string };
}
const g = globalThis as Record<string, unknown>;
const GL = () => g.GeoLeaf as GeoLeafStub;

class FakePopup {
    opts: Record<string, unknown>;
    declare getElement?: () => HTMLElement;
    constructor(opts: Record<string, unknown>) {
        this.opts = opts;
        FakePopup.instances.push(this);
    }
    static instances: FakePopup[] = [];
    lngLat: unknown = null;
    node: HTMLElement | null = null;
    _onClose: (() => void) | null = null;
    setLngLat(ll: unknown) {
        this.lngLat = ll;
        return this;
    }
    setDOMContent(n: HTMLElement) {
        this.node = n;
        return this;
    }
    addTo() {
        if (this.node) document.body.appendChild(this.node);
        return this;
    }
    remove() {
        this.node?.remove();
        this._onClose?.();
        return this;
    }
    on(type: string, cb: () => void) {
        if (type === "close") this._onClose = cb;
        return this;
    }
}
const DETAIL: ClickDetail = {
    layerId: "l1",
    featureId: "f1",
    properties: { name: "Col du Tourmalet", altitude: 2115 },
    geometry: null,
    lngLat: { lat: 42.9, lng: 0.1 },
    point: { x: 100, y: 200 },
};
/**
 * Default declaration for the suites testing the popup's MECHANICS —
 * mounting, anchoring, replacement — and not field resolution.
 *
 * ⚠️ These suites called `stubGeoLeaf()` with no argument and leaned on the
 * implicit fallback ("no binding ⟹ render all properties"). The decision
 * removes that fallback: they thus declare explicitly what they paint. The
 * tested behaviour is the same; what changes is that it is asked for.
 */
// ⚠️ The panel is declared too. The "See more" affordance used to be
// `!binding || binding.sidepanel !== false` — the implicit fallback again,
// leading to a panel nothing had described. It now requires a DECLARED destination.
const DEFAULT_POPUP = {
    popup: [{ field: "name" }, { field: "altitude" }],
    sidepanel: [{ field: "name" }, { field: "altitude" }],
};

function stubGeoLeaf(binding: unknown = DEFAULT_POPUP) {
    g.maplibregl = { Popup: FakePopup };
    g.GeoLeaf = {
        GeoJSON: {
            getLayerConfig: (id: string) =>
                id === "l1" && binding ? { capabilities: { "feature-info": binding } } : null,
        },
        Core: { getMap: () => ({ getNativeMap: () => ({ addSource: () => void 0 }) }) },
        I18n: { t: (_k: string, fb: string) => fb },
    };
}
function cleanup() {
    destroyPopup();
    destroySidePanel();
    delete g.GeoLeaf;
    delete g.maplibregl;
    FakePopup.instances = [];
}
function popup() {
    return document.querySelector(".gl-poi-popup") as HTMLElement;
}
describe("handleClick()", () => {
    beforeEach(() => stubGeoLeaf());
    afterEach(cleanup);
    it("names the entity it shows while open, and nothing once closed", () => {
        expect(getPopupFeature()).toBeNull();
        handleClick(DETAIL);
        expect(getPopupFeature()).toEqual({ layerId: DETAIL.layerId, featureId: DETAIL.featureId });
        closePopup();
        expect(getPopupFeature()).toBeNull();
    });
    it("mounts a .gl-poi-popup content node", () => {
        handleClick(DETAIL);
        expect(popup()).not.toBeNull();
    });
    it("anchors the popup at the feature lngLat", () => {
        handleClick(DETAIL);
        expect(FakePopup.instances.at(-1)?.lngLat).toEqual({ lng: 0.1, lat: 42.9 });
    });
    it("requests closeOnClick and no close button (native dismiss)", () => {
        handleClick(DETAIL);
        expect(FakePopup.instances.at(-1)?.opts?.closeOnClick).toBe(true);
        expect(FakePopup.instances.at(-1)?.opts?.closeButton).toBe(false);
    });
    it("shows the declared feature values", () => {
        handleClick(DETAIL);
        expect(popup().textContent).toContain("Col du Tourmalet");
    });
    // ⚠️ FLIPPED on 02/08/2026. This case asserted "no binding ⟹ dump of
    // all properties" — a complete bypass of the attribute contract,
    // reachable by declaring nothing. It now asserts the opposite, and the
    // same test guards the decision.
    it("n'ouvre RIEN quand la couche ne d\u00e9clare aucune lecture", () => {
        stubGeoLeaf(null);
        handleClick(DETAIL);
        expect(popup()).toBeNull();
    });
    it("is a no-op when maplibregl is unavailable", () => {
        delete g.maplibregl;
        handleClick(DETAIL);
        expect(popup()).toBeNull();
    });
    it("does not open when binding.popup is false", () => {
        stubGeoLeaf({ popup: false });
        handleClick(DETAIL);
        expect(popup()).toBeNull();
    });
    it("replaces the existing popup on a second click", () => {
        handleClick(DETAIL);
        handleClick({ ...DETAIL, featureId: "f2", properties: { name: "Autre" } });
        expect(document.querySelectorAll(".gl-poi-popup").length).toBe(1);
    });
    it("renders a link field as a real <a> (full mode)", () => {
        stubGeoLeaf({ popup: [{ field: "site", type: "link" }] });
        handleClick({ ...DETAIL, properties: { site: "https://example.com" } });
        expect(
            popup().querySelector("a.gl-poi-website-link[href='https://example.com']")
        ).not.toBeNull();
    });
    // The page has one h1 and its panels open at h2: the popup sits at the same level, so its
    // title is an h2 — an h3 skipped a level (RGAA 9.1), and the validator flags it.
    it("renders a title field as an <h2 class=gl-poi-popup__title>", () => {
        stubGeoLeaf({ popup: [{ field: "name", type: "text", variant: "title" }] });
        handleClick({ ...DETAIL, properties: { name: "Sommet" } });
        const t = popup().querySelector(".gl-poi-popup__title") as HTMLElement;
        expect(t.tagName).toBe("H2");
        expect(t.textContent).toBe("Sommet");
    });
    it("flushes a hero image outside the body", () => {
        stubGeoLeaf({
            popup: [
                { field: "photo", type: "image", variant: "hero" },
                { field: "name", type: "text" },
            ],
        });
        handleClick({ ...DETAIL, properties: { photo: "https://e.com/h.jpg", name: "X" } });
        const root = popup();
        const hero = root.querySelector("img.gl-poi-popup__hero");
        expect(hero).not.toBeNull();
        expect(root.querySelector(".gl-poi-popup__body")?.contains(hero)).toBe(false);
    });
    it("groups consecutive badges into a single container", () => {
        stubGeoLeaf({
            popup: [
                { field: "cat", type: "badge" },
                { field: "sub", type: "badge" },
            ],
        });
        handleClick({ ...DETAIL, properties: { cat: "A", sub: "B" } });
        const badges = popup().querySelectorAll(".gl-poi-popup__badges .gl-poi-badge");
        expect(badges.length).toBe(2);
    });
    it("applies prefix/suffix on text-family fields", () => {
        stubGeoLeaf({ popup: [{ field: "altitude", type: "metric", suffix: " m" }] });
        handleClick(DETAIL);
        // A metric is a number: written as the interface language writes one.
        expect(popup().textContent).toContain(`${(2115).toLocaleString("fr")} m`);
    });
    // ⚠️ This case PINNED the defect: it was called "skips action fields (no
    // button rendered)" and asserted `querySelector("button")` at `null`. It
    // faithfully described what the code did — discard `action` fields — but
    // that behaviour contradicted the event contract, the layer configuration
    // types and the capability's types, which all promised a button and an
    // emission. A test can be green and guard the wrong behaviour: this one
    // did for the `action` type's whole life.
    it("rend un bouton pour un champ `action`, et laisse passer les autres champs", () => {
        stubGeoLeaf({
            popup: [
                { field: "cta", type: "action", actionId: "x", label: "Ouvrir" },
                { field: "name", type: "text" },
            ],
        });
        handleClick({ ...DETAIL, properties: { cta: "y", name: "Lac" } });
        const root = popup();
        const btn = root.querySelector("button.gl-poi-popup__action") as HTMLElement;
        expect(btn).not.toBeNull();
        expect(btn.dataset.glActionId).toBe("x");
        expect(root.textContent).toContain("Lac");
    });
    it('"Voir plus" opens the side-panel and closes the popup', () => {
        handleClick(DETAIL);
        const more = document.querySelector(".gl-poi-popup__link") as HTMLElement;
        expect(more).not.toBeNull();
        more.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(isSidePanelOpen()).toBe(true);
        expect(popup()).toBeNull();
    });
    it('"Voir plus" is labelled in the interface language, not in French for everyone', () => {
        GL().I18n = {
            t: (key: string, fb: string) => (key === "feature-info.popup.more" ? "See more" : fb),
        };
        handleClick(DETAIL);
        expect((document.querySelector(".gl-poi-popup__link") as HTMLElement).textContent).toBe(
            "See more >>>"
        );
    });
    it('"Voir plus" is absent when binding.sidepanel is false', () => {
        stubGeoLeaf({ ...DEFAULT_POPUP, sidepanel: false });
        handleClick(DETAIL);
        expect(document.querySelector(".gl-poi-popup__link")).toBeNull();
    });
    // An EMPTY side-panel list is a declaration, not an absence — but it still leaves the
    // panel with nothing to show, so the link would open an empty drawer.
    it('"Voir plus" is absent when the attributes block sends no field to the side-panel', () => {
        stubGeoLeaf(null);
        GL().GeoJSON.getLayerConfig = (id: string) =>
            id === "l1"
                ? {
                      attributes: {
                          fields: [
                              { field: "name", widget: "text", display: { surfaces: ["popup"] } },
                              { field: "altitude", widget: "text" },
                          ],
                      },
                  }
                : null;
        handleClick(DETAIL);
        expect(popup()).not.toBeNull();
        expect(document.querySelector(".gl-poi-popup__link")).toBeNull();
    });
    it('"Voir plus" is present when the attributes block sends a field to the side-panel', () => {
        stubGeoLeaf(null);
        GL().GeoJSON.getLayerConfig = (id: string) =>
            id === "l1"
                ? {
                      attributes: {
                          fields: [
                              { field: "name", widget: "text", display: { surfaces: ["popup"] } },
                              {
                                  field: "altitude",
                                  widget: "text",
                                  display: { surfaces: ["sidepanel"] },
                              },
                          ],
                      },
                  }
                : null;
        handleClick(DETAIL);
        expect(document.querySelector(".gl-poi-popup__link")).not.toBeNull();
    });
    it('"Voir plus" is absent when binding.sidepanel is an empty list', () => {
        stubGeoLeaf({ ...DEFAULT_POPUP, sidepanel: [] });
        handleClick(DETAIL);
        expect(document.querySelector(".gl-poi-popup__link")).toBeNull();
    });
    it('"Voir plus" is absent when every binding.sidepanel field is hidden', () => {
        stubGeoLeaf({ ...DEFAULT_POPUP, sidepanel: [{ field: "altitude", hidden: true }] });
        handleClick(DETAIL);
        expect(document.querySelector(".gl-poi-popup__link")).toBeNull();
    });
    // 🛑 FE-21 is about the panel THIS entity would show: its only field empty here, the link
    // opened an empty drawer.
    it('"Voir plus" is absent when the panel\'s fields are all empty on this entity', () => {
        stubGeoLeaf({ ...DEFAULT_POPUP, sidepanel: [{ field: "missing" }] });
        handleClick(DETAIL);
        expect(popup()).not.toBeNull();
        expect(document.querySelector(".gl-poi-popup__link")).toBeNull();
    });
    // 🛑 No field for the popup, some for the panel: the click opened a popup holding nothing but
    // "See more". Decided 02/12/2026: the click opens the panel itself, and no popup.
    it("no popup field but a panel to show: the click opens the panel, no popup", () => {
        stubGeoLeaf({ popup: [], sidepanel: [{ field: "name" }] });
        handleClick(DETAIL);
        expect(popup()).toBeNull();
        expect(FakePopup.instances.length).toBe(0);
        expect(document.querySelector(".gl-poi-sidepanel")?.textContent).toContain(
            "Col du Tourmalet"
        );
    });
    it("no popup field and nothing for the panel on this entity: nothing opens", () => {
        stubGeoLeaf({ popup: [], sidepanel: [{ field: "missing" }] });
        handleClick(DETAIL);
        expect(popup()).toBeNull();
        expect(document.querySelector(".gl-poi-sidepanel.open")).toBeNull();
    });
    it('"Voir plus" is absent when a layout override carries no field', () => {
        handleClick(DETAIL, { fields: [] } as never);
        expect(document.querySelector(".gl-poi-popup__link")).toBeNull();
    });
    it("closes on the Escape key", () => {
        handleClick(DETAIL);
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        expect(popup()).toBeNull();
    });
});
describe("closePopup() / destroyPopup()", () => {
    beforeEach(() => stubGeoLeaf());
    afterEach(cleanup);
    it("closePopup() removes the popup from the DOM", () => {
        handleClick(DETAIL);
        closePopup();
        expect(popup()).toBeNull();
    });
    it("destroyPopup() removes the popup from the DOM", () => {
        handleClick(DETAIL);
        destroyPopup();
        expect(popup()).toBeNull();
    });
});

/**
 * A popup taller than a short map was cut by it, with nothing to bring the rest back: measured
 * at 320 × 256 (a 400 % zoom), the address, the badge and « Voir plus » sat under the map's
 * lower edge. The popup is now bounded to half the map, the rest scrolled inside it.
 */
describe("handleClick() — the popup stays within a short map", () => {
    afterEach(cleanup);
    it("bounds the popup to half the map's height, and follows the map's resizes", () => {
        stubGeoLeaf();
        const box = document.createElement("div");
        Object.defineProperty(box, "clientHeight", { value: 256, configurable: true });
        const listeners: Record<string, () => void> = {};
        GL().Core.getMap = () => ({
            getNativeMap: () => ({
                addSource: () => void 0,
                getContainer: () => box,
                on: (type: string, cb: () => void) => (listeners[type] = cb),
                off: (type: string) => delete listeners[type],
            }),
        });
        const shell = document.createElement("div");
        FakePopup.prototype.getElement = () => shell;
        try {
            handleClick(DETAIL);
            expect(shell.style.getPropertyValue("--gl-fi-popup-max-height")).toBe("104px");
            Object.defineProperty(box, "clientHeight", { value: 720 });
            (listeners.resize as () => void)();
            expect(shell.style.getPropertyValue("--gl-fi-popup-max-height")).toBe("336px");
            closePopup();
            expect(listeners.resize).toBeUndefined();
        } finally {
            delete FakePopup.prototype.getElement;
        }
    });
});
