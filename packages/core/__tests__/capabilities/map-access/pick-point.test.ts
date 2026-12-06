/**
 * The keyboard pointer, against a fake adapter: arrows pan by the configured step (four times
 * with Shift), `+` and `-` zoom, the main button takes the centre, Escape cancels and gives the
 * focus back, a map click takes the clicked point, typed coordinates move the centre without
 * validating, Backspace undoes the last point of a session — and the map leaves exclusive mode
 * whatever ends the pointer.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const announce = vi.fn();
vi.mock("../../../src/kernel/shared/index.js", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    announce: (...args: unknown[]) => announce(...args),
}));

const { pickPoint, pickExtent, startPointSession } =
    await import("../../../src/capabilities/map-access/pointer/pick-point.js");
const { setMapAdapter } = await import("../../../src/capabilities/map-access/map-ref.js");

const handlers = new Map<string, (e: unknown) => void>();

function makeAdapter() {
    const container = document.createElement("div");
    document.body.appendChild(container);
    let center = { lng: 55.4, lat: -21.1 };
    let zoom = 10;
    return {
        container,
        getContainer: () => container,
        on: vi.fn((ev: string, h: (e: unknown) => void) => handlers.set(ev, h)),
        off: vi.fn((ev: string) => handlers.delete(ev)),
        getCenter: () => center,
        getZoom: () => zoom,
        setZoom: vi.fn((z: number) => {
            zoom = z;
        }),
        panTo: vi.fn((c: { lng: number; lat: number }) => {
            center = c;
        }),
        panBy: vi.fn(),
        getBounds: () => ({ north: 1, south: -1, east: 2, west: -2 }),
        latLngToPoint: () => ({ x: 0, y: 0 }),
        pointToLatLng: () => center,
        enterExclusiveMode: vi.fn(),
        exitExclusiveMode: vi.fn(),
    };
}

let adapter: ReturnType<typeof makeAdapter>;
let opener: HTMLButtonElement;

/** Dispatches a key on the element holding the focus, as a keyboard would. */
function press(key: string, init: KeyboardEventInit = {}): void {
    const target = document.activeElement ?? document.body;
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...init }));
}

const panel = () => adapter.container.querySelector<HTMLElement>(".gl-map-pointer");
const button = (cls: string) => adapter.container.querySelector<HTMLButtonElement>(cls)!;

beforeEach(() => {
    handlers.clear();
    announce.mockClear();
    adapter = makeAdapter();
    setMapAdapter(adapter as never);
    opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    (globalThis as Record<string, unknown>).GeoLeaf = {};
});

afterEach(() => {
    document.body.replaceChildren();
    setMapAdapter(null);
    delete (globalThis as Record<string, unknown>).GeoLeaf;
});

describe("pickPoint", () => {
    it("opens a named dialog, the focus on its main button, the map in exclusive mode", () => {
        void pickPoint({ prompt: "Point de départ" });
        const root = panel()!;
        expect(root.getAttribute("role")).toBe("dialog");
        const titleId = root.getAttribute("aria-labelledby")!;
        expect(document.getElementById(titleId)?.textContent).toBe("Point de départ");
        expect(document.activeElement).toBe(button(".gl-map-pointer__validate"));
        expect(adapter.enterExclusiveMode).toHaveBeenCalledWith("crosshair");
    });

    it("arrows pan by the step, four times with Shift; + and - zoom", () => {
        void pickPoint();
        press("ArrowUp");
        press("ArrowRight", { shiftKey: true });
        expect(adapter.panBy).toHaveBeenNthCalledWith(1, 0, -100);
        expect(adapter.panBy).toHaveBeenNthCalledWith(2, 400, 0);
        press("+");
        press("-");
        expect(adapter.setZoom.mock.calls.map((c) => c[0])).toEqual([11, 10]);
    });

    it("🛑 the main button resolves the centre, and the pointer leaves no trace", async () => {
        const p = pickPoint();
        button(".gl-map-pointer__validate").click();
        await expect(p).resolves.toEqual({ lng: 55.4, lat: -21.1 });
        expect(panel()).toBeNull();
        expect(adapter.container.querySelector(".gl-map-pointer__crosshair")).toBeNull();
        expect(adapter.exitExclusiveMode).toHaveBeenCalled();
        expect(handlers.size).toBe(0);
        expect(document.activeElement).toBe(opener);
    });

    it("🛑 Escape resolves null and gives the focus back", async () => {
        const p = pickPoint();
        press("Escape");
        await expect(p).resolves.toBeNull();
        expect(document.activeElement).toBe(opener);
        expect(adapter.exitExclusiveMode).toHaveBeenCalled();
    });

    it("a click on the map takes the clicked point", async () => {
        const p = pickPoint();
        handlers.get("click")!({ latlng: { lng: 1, lat: 2 } });
        await expect(p).resolves.toEqual({ lng: 1, lat: 2 });
    });

    it("🛑 typed coordinates move the centre and do NOT validate", async () => {
        const p = pickPoint();
        const input = adapter.container.querySelector<HTMLInputElement>("input")!;
        input.value = "-21.2, 55.5";
        input.closest("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
        await Promise.resolve();
        expect(adapter.panTo).toHaveBeenCalledWith({ lng: 55.5, lat: -21.2 });
        expect(panel()).not.toBeNull();
        expect(document.activeElement).toBe(button(".gl-map-pointer__validate"));
        button(".gl-map-pointer__validate").click();
        await expect(p).resolves.toEqual({ lng: 55.5, lat: -21.2 });
    });

    it("an address without a geocoder says to type coordinates", async () => {
        void pickPoint();
        const input = adapter.container.querySelector<HTMLInputElement>("input")!;
        input.value = "Saint-Denis";
        input.closest("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
        await Promise.resolve();
        const status = adapter.container.querySelector(".gl-map-pointer__search-status")!;
        expect(status.textContent).toMatch(/latitude, longitude/);
        expect(adapter.panTo).not.toHaveBeenCalled();
    });

    it("arrows typed in the field stay in the field", () => {
        void pickPoint();
        const input = adapter.container.querySelector<HTMLInputElement>("input")!;
        input.focus();
        press("ArrowLeft");
        expect(adapter.panBy).not.toHaveBeenCalled();
    });

    it("the moved centre is said once a move ends", () => {
        void pickPoint();
        handlers.get("moveend")!(undefined);
        expect(announce).toHaveBeenCalledWith(expect.stringMatching(/-21\.10000, 55\.40000/), {
            key: "map-access:position",
        });
    });

    it("a second pointer cancels the first", async () => {
        const first = pickPoint();
        void pickPoint();
        await expect(first).resolves.toBeNull();
        expect(adapter.container.querySelectorAll(".gl-map-pointer")).toHaveLength(1);
    });

    it("without a map, resolves null", async () => {
        setMapAdapter(null);
        (globalThis as Record<string, unknown>).GeoLeaf = {};
        await expect(pickPoint()).resolves.toBeNull();
    });
});

describe("pickExtent", () => {
    it("offers the current view FIRST, and returns it", async () => {
        const p = pickExtent();
        const first = document.activeElement as HTMLButtonElement;
        expect(first.textContent).toMatch(/vue courante|current view/i);
        first.click();
        await expect(p).resolves.toEqual({ north: 1, south: -1, east: 2, west: -2 });
        expect(document.activeElement).toBe(opener);
    });

    it("Escape in the chooser resolves null", async () => {
        const p = pickExtent();
        press("Escape");
        await expect(p).resolves.toBeNull();
    });
});

describe("startPointSession", () => {
    it("🛑 adds, undoes with Backspace, and finishes with the points left", () => {
        const onPoint = vi.fn();
        const onUndo = vi.fn();
        const onFinish = vi.fn();
        startPointSession({ onPoint, onUndo, onFinish });
        button(".gl-map-pointer__validate").click();
        handlers.get("click")!({ latlng: { lng: 1, lat: 2 } });
        expect(onPoint).toHaveBeenCalledTimes(2);
        expect(onPoint).toHaveBeenLastCalledWith({ lng: 1, lat: 2 }, 1);

        button(".gl-map-pointer__validate").focus();
        press("Backspace");
        expect(onUndo).toHaveBeenCalledWith({ lng: 1, lat: 2 });
        expect(adapter.container.querySelector(".gl-map-pointer__count")!.textContent).toMatch(
            /^1 /
        );

        button(".gl-map-pointer__finish").click();
        expect(onFinish).toHaveBeenCalledWith([{ lng: 55.4, lat: -21.1 }]);
        expect(panel()).toBeNull();
    });

    it("Backspace with no point says so and calls nothing", () => {
        const onUndo = vi.fn();
        startPointSession({ onPoint: vi.fn(), onUndo });
        press("Backspace");
        expect(onUndo).not.toHaveBeenCalled();
        expect(announce).toHaveBeenCalledWith(expect.any(String), { key: "map-access:pointer" });
    });

    it("Escape cancels with the points so far; stop() calls nothing", () => {
        const onCancel = vi.fn();
        startPointSession({ onPoint: vi.fn(), onCancel });
        button(".gl-map-pointer__validate").click();
        press("Escape");
        expect(onCancel).toHaveBeenCalledWith([{ lng: 55.4, lat: -21.1 }]);

        const onFinish = vi.fn();
        const s = startPointSession({ onPoint: vi.fn(), onFinish, onCancel });
        onCancel.mockClear();
        s.stop();
        expect(onFinish).not.toHaveBeenCalled();
        expect(onCancel).not.toHaveBeenCalled();
        expect(panel()).toBeNull();
    });
});
