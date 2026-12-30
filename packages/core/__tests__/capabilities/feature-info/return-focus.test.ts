/**
 * Focus return of the entity surfaces: a keyboard user who opened an entity's panel from
 * a list must land back on that list entry when the panel closes, not on `<body>`.
 *
 * Before this guard, `closeSidePanel()` blurred the focused close button and left the
 * focus on `<body>` — the user had to walk the whole page again to reach the list.
 */
import { describe, it, expect, afterEach } from "vitest";
import {
    openSidePanel,
    closeSidePanel,
    destroySidePanel,
} from "../../../src/capabilities/feature-info/surfaces/sidepanel.js";
import { setReturnFocus } from "../../../src/capabilities/feature-info/surfaces/return-focus.js";
import {
    handleClick,
    closePopup,
    destroyPopup,
} from "../../../src/capabilities/feature-info/surfaces/popup.js";

/** Minimal stand-in for `maplibregl.Popup`: mounts its node in the body. */
class FakePopup {
    node: HTMLElement | null = null;
    private _onClose: (() => void) | null = null;
    setLngLat(): this {
        return this;
    }
    setDOMContent(n: HTMLElement): this {
        this.node = n;
        return this;
    }
    addTo(): this {
        if (this.node) document.body.appendChild(this.node);
        return this;
    }
    remove(): this {
        this.node?.remove();
        this._onClose?.();
        return this;
    }
    on(type: string, cb: () => void): this {
        if (type === "close") this._onClose = cb;
        return this;
    }
}

const DETAIL = {
    layerId: "l1",
    featureId: "f1",
    properties: { name: "Lac des Cygnes" },
    geometry: null,
    lngLat: { lat: 48.8, lng: 2.3 },
    point: { x: 0, y: 0 },
};

function stubGeoLeaf(): void {
    (globalThis as Record<string, unknown>).GeoLeaf = {
        GeoJSON: {
            getLayerConfig: (id: string) =>
                id === "l1"
                    ? { capabilities: { "feature-info": { sidepanel: [{ field: "name" }] } } }
                    : null,
        },
    };
}

function trigger(): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.textContent = "Lac des Cygnes";
    document.body.appendChild(btn);
    return btn;
}

afterEach(() => {
    setReturnFocus(null);
    destroyPopup();
    destroySidePanel();
    delete (globalThis as Record<string, unknown>).maplibregl;
    document.body.replaceChildren();
    delete (globalThis as Record<string, unknown>).GeoLeaf;
});

describe("side panel — focus return to the trigger", () => {
    it("gives the focus back to the trigger on close", () => {
        stubGeoLeaf();
        const btn = trigger();
        btn.focus();
        openSidePanel(DETAIL, undefined, { returnFocusTo: btn });
        expect(document.activeElement).not.toBe(btn);
        closeSidePanel();
        expect(document.activeElement).toBe(btn);
    });

    it("does not steal the focus when the user already moved it elsewhere", () => {
        stubGeoLeaf();
        const btn = trigger();
        const other = trigger();
        openSidePanel(DETAIL, undefined, { returnFocusTo: btn });
        other.focus();
        closeSidePanel();
        expect(document.activeElement).toBe(other);
    });

    it("skips a trigger that left the DOM (the list was rebuilt)", () => {
        stubGeoLeaf();
        const btn = trigger();
        openSidePanel(DETAIL, undefined, { returnFocusTo: btn });
        btn.remove();
        closeSidePanel();
        expect(document.activeElement).not.toBe(btn);
    });

    it("an opening without a trigger, and no map, does not invent a target", () => {
        stubGeoLeaf();
        const btn = trigger();
        btn.focus();
        openSidePanel(DETAIL);
        closeSidePanel();
        expect(document.activeElement).not.toBe(btn);
    });
});

describe("popup — focus return to the trigger", () => {
    function stubPopupHost(): void {
        (globalThis as Record<string, unknown>).maplibregl = { Popup: FakePopup };
        (globalThis as Record<string, unknown>).GeoLeaf = {
            GeoJSON: {
                getLayerConfig: () => ({
                    capabilities: { "feature-info": { popup: [{ field: "name" }] } },
                }),
            },
            Core: { getMap: () => ({ getNativeMap: () => ({}) }) },
            I18n: { t: (_k: string, fb: string) => fb },
        };
    }

    it("a keyboard opening puts the focus inside the popup", () => {
        stubPopupHost();
        const btn = trigger();
        btn.focus();
        handleClick(DETAIL, undefined, { returnFocusTo: btn });
        const popup = document.querySelector(".gl-poi-popup");
        expect(popup).not.toBeNull();
        expect(popup!.contains(document.activeElement)).toBe(true);
    });

    it("closing the popup gives the focus back to the trigger", () => {
        stubPopupHost();
        const btn = trigger();
        btn.focus();
        handleClick(DETAIL, undefined, { returnFocusTo: btn });
        closePopup();
        expect(document.activeElement).toBe(btn);
    });
});

describe("pointer opening — the map takes the trigger's role", () => {
    /** A host whose layer sends nothing to the popup: a click opens the side panel directly. */
    function stubPanelOnlyHost(canvas: HTMLElement): void {
        (globalThis as Record<string, unknown>).maplibregl = { Popup: FakePopup };
        (globalThis as Record<string, unknown>).GeoLeaf = {
            GeoJSON: {
                getLayerConfig: () => ({
                    capabilities: {
                        "feature-info": { popup: [], sidepanel: [{ field: "name" }] },
                    },
                }),
            },
            Core: { getMap: () => ({ getNativeMap: () => ({ getCanvas: () => canvas }) }) },
            I18n: { t: (_k: string, fb: string) => fb },
        };
    }

    function mapCanvas(): HTMLElement {
        const canvas = document.createElement("canvas");
        canvas.tabIndex = 0;
        document.body.appendChild(canvas);
        return canvas;
    }

    it("closing a panel opened by a map click gives the focus to the map, not to <body>", () => {
        const canvas = mapCanvas();
        stubPanelOnlyHost(canvas);
        handleClick(DETAIL);
        expect(document.querySelector(".gl-poi-sidepanel.open")).not.toBeNull();
        closeSidePanel();
        expect(document.activeElement).toBe(canvas);
    });

    it("a pointer opening replaces an older trigger instead of reviving it", () => {
        const canvas = mapCanvas();
        stubPanelOnlyHost(canvas);
        const stale = trigger();
        setReturnFocus(stale);
        handleClick(DETAIL);
        closeSidePanel();
        expect(document.activeElement).not.toBe(stale);
        expect(document.activeElement).toBe(canvas);
    });

    it("a mouse click on the map does not pull the focus into the popup", () => {
        const canvas = mapCanvas();
        (globalThis as Record<string, unknown>).maplibregl = { Popup: FakePopup };
        (globalThis as Record<string, unknown>).GeoLeaf = {
            GeoJSON: {
                getLayerConfig: () => ({
                    capabilities: { "feature-info": { popup: [{ field: "name" }] } },
                }),
            },
            Core: { getMap: () => ({ getNativeMap: () => ({ getCanvas: () => canvas }) }) },
            I18n: { t: (_k: string, fb: string) => fb },
        };
        const elsewhere = trigger();
        elsewhere.focus();
        handleClick(DETAIL);
        expect(document.querySelector(".gl-poi-popup")).not.toBeNull();
        expect(document.activeElement).toBe(elsewhere);
    });
});

describe("opening through the API, with no trigger — the map is the way back", () => {
    it("closing the panel gives the focus to the map's canvas, not to <body>", () => {
        const canvas = document.createElement("canvas");
        canvas.tabIndex = 0;
        document.body.appendChild(canvas);
        (globalThis as Record<string, unknown>).GeoLeaf = {
            GeoJSON: {
                getLayerConfig: () => ({
                    capabilities: { "feature-info": { sidepanel: [{ field: "name" }] } },
                }),
            },
            // The adapter's own `getCanvas` (IMapAdapter), not the native map's.
            Core: { getMap: () => ({ getCanvas: () => canvas }) },
        };
        openSidePanel(DETAIL);
        expect(document.querySelector(".gl-poi-sidepanel")!.contains(document.activeElement)).toBe(
            true
        );
        closeSidePanel();
        expect(document.activeElement).toBe(canvas);
    });

    it("🛑 gives it back from the close button of the pane that shows the card, outside of it", () => {
        stubGeoLeaf();
        const pane = document.createElement("section");
        pane.className = "gl-shell__pane";
        const [row, close] = [document.createElement("button"), document.createElement("button")];
        document.body.append(row, pane);
        openSidePanel(DETAIL, undefined, { returnFocusTo: row });
        pane.append(close, document.querySelector(".gl-poi-sidepanel")!);
        close.focus();
        closeSidePanel();
        expect(document.activeElement).toBe(row);
    });

    it("with no map either, the focus is still taken out of the hidden panel", () => {
        stubGeoLeaf();
        openSidePanel(DETAIL);
        closeSidePanel();
        expect(document.querySelector(".gl-poi-sidepanel")!.contains(document.activeElement)).toBe(
            false
        );
    });
});
