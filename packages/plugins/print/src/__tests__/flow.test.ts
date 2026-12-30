/**
 * Tests for flow.ts — the print panel, the choice of the area on the map, and what ends them.
 *
 * The interface is the shared double, the selector and the frame are the real ones; the panel is a
 * stub whose hooks the test calls, for its own suite judges it.
 */
import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    getNativeMap: vi.fn<() => unknown>(() => null),
    createPrintPanel: vi.fn(),
    setArea: vi.fn(),
    destroy: vi.fn(),
    preloadOverlays: vi.fn<() => void>(),
    preloadPdfWriter: vi.fn<() => void>(),
    pickExtent: vi.fn(),
}));

vi.mock("../internal.js", () => ({ _getNativeMap: mocks.getNativeMap }));
vi.mock("../print-panel.js", () => ({ createPrintPanel: mocks.createPrintPanel }));
vi.mock("../layout-composer.js", () => ({ preloadOverlays: mocks.preloadOverlays }));
vi.mock("../exporters/pdf-exporter.js", () => ({ preloadPdfWriter: mocks.preloadPdfWriter }));

import { closePrintFlows, openPrintFlow, registerPrint } from "../flow.js";

const host = globalThis as { GeoLeaf?: object };
const EXTENT = { minLng: 2, maxLng: 3, minLat: 48, maxLat: 49 };

let container: HTMLElement;
let page: ReturnType<typeof createFakeInterface>;
let mapHandlers: Set<() => void>;

/** The hooks the flow gave to the panel now open. */
const hooks = () => mocks.createPrintPanel.mock.calls.at(-1)![2];
const overlay = () => container.querySelector<HTMLElement>(".gl-emprise-overlay");
const frame = () => container.querySelector<HTMLElement>(".gl-print-frame");
const isDrawing = () => overlay() !== null && overlay()!.style.display !== "none";
const tick = () => new Promise((r) => setTimeout(r, 0));

function mouse(type: string, target: EventTarget, clientX: number, clientY: number): void {
    target.dispatchEvent(new MouseEvent(type, { clientX, clientY, button: 0, bubbles: true }));
}

function install(extra: object = {}): void {
    page = createFakeInterface();
    host.GeoLeaf = { UI: page.UI, I18n: { getLabel: (k: string) => k }, ...extra };
    registerPrint();
}

const mapAccess = () => ({
    MapAccess: {
        isEnabled: () => true,
        openFeature: vi.fn(),
        pickPoint: vi.fn(),
        startPointSession: vi.fn(),
        pickExtent: mocks.pickExtent,
    },
});

beforeEach(() => {
    vi.clearAllMocks();
    mapHandlers = new Set();
    container = document.createElement("div");
    container.getBoundingClientRect = () =>
        ({ left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300 }) as DOMRect;
    document.body.append(container);
    mocks.getNativeMap.mockReturnValue({
        getContainer: () => container,
        project: ([lng, lat]: [number, number]) => ({ x: lng * 100, y: 5000 - lat * 100 }),
        unproject: ([x, y]: [number, number]) => ({ lng: x / 100, lat: (5000 - y) / 100 }),
        getBounds: () => ({
            getNorth: () => 50,
            getSouth: () => 47,
            getEast: () => 4,
            getWest: () => 0,
        }),
        on: (_: string, handler: () => void) => mapHandlers.add(handler),
        off: (_: string, handler: () => void) => mapHandlers.delete(handler),
    });
    mocks.createPrintPanel.mockImplementation(() => {
        const element = document.createElement("div");
        element.className = "gl-print-panel";
        element.innerHTML = '<button type="button" class="gl-print-area">Zone</button>';
        mocks.destroy.mockImplementation(() => element.remove());
        return { element, setArea: mocks.setArea, destroy: mocks.destroy };
    });
    install();
});

afterEach(() => {
    closePrintFlows();
    delete host.GeoLeaf;
    document.body.replaceChildren();
});

describe("openPrintFlow", () => {
    it("shows the panel, on the current view", () => {
        void openPrintFlow({ title: "Guyane" });
        expect(page.UI.getOpenPanel()).toBe("print.panel");
        expect(page.holder.querySelector(".gl-print-panel")).not.toBeNull();
        const [area, opts] = mocks.createPrintPanel.mock.calls[0]!;
        expect(area.bbox).toEqual({ minLng: 0, maxLng: 4, minLat: 47, maxLat: 50 });
        expect(opts).toEqual({ title: "Guyane" });
    });

    it("🛑 the menu opens the same panel, without the function being called", () => {
        page.UI.openPane("print.panel");
        expect(mocks.createPrintPanel).toHaveBeenCalledTimes(1);
        expect(mocks.createPrintPanel.mock.calls[0]![1]).toEqual({});
    });

    it("resolves null, and says so, without a map or without an interface", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        mocks.getNativeMap.mockReturnValue(null);
        expect(await openPrintFlow()).toBeNull();
        host.GeoLeaf = {};
        expect(await openPrintFlow()).toBeNull();
        expect(warn).toHaveBeenCalledTimes(2);
        warn.mockRestore();
    });

    it("resolves with the page exported, and closes the panel", async () => {
        const done = openPrintFlow();
        const blob = new Blob(["x"]);
        hooks().onEnd(blob);
        expect(await done).toBe(blob);
        expect(page.UI.getOpenPanel()).toBeNull();
    });

    it("🛑 a panel closed resolves null and leaves NOTHING on the map", async () => {
        const done = openPrintFlow();
        page.UI.closePane();
        expect(await done).toBeNull();
        expect(mocks.destroy).toHaveBeenCalledTimes(1);
        expect(overlay()).toBeNull();
        expect(frame()).toBeNull();
        expect(mapHandlers.size).toBe(0);
    });

    it("opened again, ends the first one", async () => {
        const first = openPrintFlow();
        void openPrintFlow();
        expect(await first).toBeNull();
        expect(mocks.createPrintPanel).toHaveBeenCalledTimes(2);
        expect(container.querySelectorAll(".gl-emprise-overlay")).toHaveLength(1);
    });

    it("asks for the code of the legend, of the annotations and of the PDF as it opens", () => {
        void openPrintFlow();
        expect(mocks.preloadOverlays).toHaveBeenCalledTimes(1);
        expect(mocks.preloadPdfWriter).toHaveBeenCalledTimes(1);
    });
});

describe("the frame of the page on the map", () => {
    it("stands where the page does, and follows the map", () => {
        void openPrintFlow();
        expect(frame()!.hidden).toBe(true);
        hooks().onPage(EXTENT);
        expect(frame()!.hidden).toBe(false);
        expect(frame()!.style.left).toBe("200px");
        expect(frame()!.style.width).toBe("100px");
        frame()!.style.left = "";
        for (const moved of mapHandlers) moved();
        expect(frame()!.style.left).toBe("200px");
    });

    it("gives way to the rectangle being drawn", () => {
        void openPrintFlow();
        hooks().onPage(EXTENT);
        hooks().onChooseArea();
        expect(frame()!.hidden).toBe(true);
        hooks().onPage(EXTENT);
        expect(frame()!.hidden).toBe(true);
    });
});

describe("the area, chosen on the map", () => {
    it("is a tool: the panel follows each rectangle, and « finish » leaves the tool", () => {
        void openPrintFlow();
        hooks().onChooseArea();
        expect(page.UI.getOpenMapTool()).toBe("print.area");
        expect(isDrawing()).toBe(true);
        mouse("mousedown", overlay()!, 50, 50);
        mouse("mousemove", document, 250, 200);
        mouse("mouseup", document, 250, 200);
        expect(mocks.setArea.mock.calls[0]![0].bbox).toEqual({
            minLng: 0.5,
            maxLng: 2.5,
            minLat: 48,
            maxLat: 49.5,
        });
        page.press("print.emprise.done");
        expect(isDrawing()).toBe(false);
        expect(page.UI.getOpenPanel()).toBe("print.panel");
    });

    it("🛑 a phone closes the panel for the map: the print goes on, and the panel comes back", () => {
        void openPrintFlow();
        hooks().onChooseArea();
        page.UI.closePane();
        expect(mocks.destroy).not.toHaveBeenCalled();
        page.press("print.emprise.done");
        expect(page.UI.getOpenPanel()).toBe("print.panel");
        expect(mocks.createPrintPanel).toHaveBeenCalledTimes(1);
        // On the button that asked for the area: the keyboard goes on from there.
        expect(document.activeElement?.className).toBe("gl-print-area");
    });

    it("can be given without a pointer, when the core offers it", async () => {
        install(mapAccess());
        mocks.pickExtent.mockResolvedValue({ north: 49, south: 48, east: 4, west: 2 });
        void openPrintFlow();
        hooks().onChooseArea();
        page.press("print.emprise.keyboard");
        expect(isDrawing()).toBe(false);
        expect(mocks.pickExtent).toHaveBeenCalledWith({ prompt: "print.emprise.prompt" });
        await tick();
        expect(mocks.setArea.mock.calls[0]![0].bbox).toEqual({ ...EXTENT, maxLng: 4 });
        expect(page.UI.getOpenMapTool()).toBeNull();
    });

    it("keeps the area it had when that choice is cancelled, or fails", async () => {
        install(mapAccess());
        void openPrintFlow();
        for (const answer of [
            () => Promise.resolve(null),
            () => Promise.reject(new Error("left")),
        ]) {
            mocks.pickExtent.mockImplementationOnce(answer);
            hooks().onChooseArea();
            page.press("print.emprise.keyboard");
            await tick();
            expect(page.UI.getOpenMapTool()).toBeNull();
        }
        expect(mocks.setArea).not.toHaveBeenCalled();
    });

    it("offers the pointer alone without that capability", () => {
        void openPrintFlow();
        hooks().onChooseArea();
        expect(page.options().map((o) => o.label ?? o.text)).toEqual([
            "print.emprise.hint",
            "print.emprise.done",
        ]);
    });
});

describe("closePrintFlows — the application is unmounted", () => {
    it("🛑 ends the print while the area is being drawn: the tool, the overlay and the panel", async () => {
        const done = openPrintFlow();
        hooks().onChooseArea();
        closePrintFlows();
        expect(await done).toBeNull();
        expect(page.UI.getOpenMapTool()).toBeNull();
        expect(page.UI.getOpenPanel()).toBeNull();
        expect(overlay()).toBeNull();
    });

    it("does nothing without a print, and the next one opens normally", () => {
        expect(() => closePrintFlows()).not.toThrow();
        void openPrintFlow();
        closePrintFlows();
        void openPrintFlow();
        expect(page.UI.getOpenPanel()).toBe("print.panel");
    });
});
