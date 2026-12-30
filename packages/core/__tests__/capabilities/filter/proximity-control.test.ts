/**
 * The proximity search in the filter panel: nothing waits on the map until the user asks for it,
 * the filter applies when a centre is placed, and the choices follow what was done.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { recent, manual, gps, keyboard, size } = vi.hoisted(() => ({
    recent: vi.fn(() => false),
    manual: vi.fn(),
    gps: vi.fn(),
    keyboard: vi.fn(() => true),
    size: vi.fn(() => true),
}));
vi.mock("../../../src/kernel/ui/index.js", () => ({ setShellPaneSize: size }));
vi.mock("../../../src/capabilities/filter/panel/proximity/proximity-gps-mode.js", () => ({
    hasRecentGPS: recent,
    activateGPSMode: gps,
}));
vi.mock("../../../src/capabilities/filter/panel/proximity/proximity-manual-mode.js", () => ({
    activateManualMode: manual,
}));
vi.mock("../../../src/capabilities/filter/panel/proximity/proximity-keyboard.js", () => ({
    canPickProximityWithKeyboard: keyboard,
    pickProximityPointWithKeyboard: vi.fn(() => Promise.resolve()),
}));

const { createProximityControl } =
    await import("../../../src/capabilities/filter/panel/proximity/proximity-control.js");
const { FilterPanelProximity } =
    await import("../../../src/capabilities/filter/panel/proximity/proximity.js");
const { ProximityState } =
    await import("../../../src/capabilities/filter/panel/proximity/proximity-state.js");

const container = document.createElement("div");
const map = {
    getContainer: () => container,
    removeLayer: vi.fn(),
    hasLayer: () => false,
    on: vi.fn(),
    off: vi.fn(),
};
const circle = { setRadius: vi.fn() };
const apply = vi.fn();

function mount(field: object = {}) {
    const control = createProximityControl({
        map: map as never,
        field: { id: "proximity", kind: "proximity", ...field } as never,
        apply,
    });
    document.body.append(control.element);
    return control;
}

const labels = () => [...document.querySelectorAll("button")].map((b) => b.textContent);
const press = (label: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent === label)!.click();
const slider = () => document.querySelector<HTMLInputElement>("input[type='range']")!;

/** The user places the centre: what the armed mode reports. */
function place(mode: typeof manual | typeof gps): void {
    ProximityState.circle = circle as never;
    (mode.mock.lastCall![3] as { onPointPlaced(): void }).onPointPlaced();
}

beforeEach(() => {
    vi.clearAllMocks();
    recent.mockReturnValue(false);
    keyboard.mockReturnValue(true);
    FilterPanelProximity.initProximityFilter(map as never);
    ProximityState.pendingRadius = null;
});

afterEach(() => {
    ProximityState.circle = null;
    FilterPanelProximity.destroy();
    document.body.innerHTML = "";
});

describe("the radius", () => {
    it("🛑 is said once: the slider says it, the value beside it stays silent", () => {
        mount();
        expect(slider().getAttribute("aria-valuetext")).not.toBe("");
        // An `output` is a live region of its own: NVDA read each step twice.
        expect(document.querySelector("output")?.getAttribute("aria-live")).toBe("off");
    });
});

describe("the proximity control", () => {
    it("waits for nothing until asked, and shows the radius of the profile", () => {
        mount({ radiusMin: 2, radiusMax: 30, radiusStep: 2, radiusDefault: 8 });
        expect(manual).not.toHaveBeenCalled();
        expect(labels()).toEqual(["Choisir sur la carte"]);
        const { min, max, step, value } = slider();
        expect([min, max, step, value]).toEqual(["2", "30", "2", "8"]);
    });

    it("falls back on usable bounds when the profile gives none, or absurd ones", () => {
        mount({ radiusMin: 0, radiusMax: -4, radiusDefault: 900 });
        const { min, max, value } = slider();
        expect([min, max, value]).toEqual(["1", "50", "50"]);
    });

    it("armed, it leaves the map its room, says what to do and lets the user give up", () => {
        mount();
        press("Choisir sur la carte");
        expect(manual).toHaveBeenCalledOnce();
        // At half and marked: the sheet of a phone takes the height of this control alone, which
        // stays in reach. Lowered to its title, it hid the way in for the keyboard and « Cancel ».
        expect(size).toHaveBeenLastCalledWith("half");
        const isOverMap = (): boolean => document.querySelector(".gl-is-over-map") !== null;
        expect(isOverMap()).toBe(true);
        expect(labels()).toEqual(["Désigner au clavier", "Annuler"]);
        press("Annuler");
        expect(isOverMap()).toBe(false);
        expect(ProximityState.mode).toBe(false);
        expect(labels()).toEqual(["Choisir sur la carte"]);
    });

    it("the map is asked even when the position is known; the position has its own button", () => {
        recent.mockReturnValue(true);
        mount();
        press("Choisir sur la carte");
        expect(manual).toHaveBeenCalledOnce();
        expect(gps).not.toHaveBeenCalled();
        press("Annuler");
        press("Autour de ma position");
        expect(gps).toHaveBeenCalledOnce();
    });

    it("applies the filter once the centre is placed, and offers to clear it", () => {
        mount();
        press("Choisir sur la carte");
        place(manual);
        expect(apply).toHaveBeenCalledOnce();
        expect(size).toHaveBeenLastCalledWith("half");
        expect(labels()).toEqual(["Effacer"]);
        press("Effacer");
        expect(apply).toHaveBeenCalledTimes(2);
        expect(ProximityState.circle).toBeNull();
        expect(labels()).toEqual(["Choisir sur la carte"]);
    });

    it("draws the circle while the slider moves", () => {
        mount();
        press("Choisir sur la carte");
        place(manual);
        slider().value = "20";
        slider().dispatchEvent(new Event("input"));
        expect(circle.setRadius).toHaveBeenLastCalledWith(20_000);
    });

    it("the radius set before placing is the one used", () => {
        mount();
        slider().value = "20";
        slider().dispatchEvent(new Event("input"));
        press("Choisir sur la carte");
        expect((manual.mock.lastCall![2] as () => number)()).toBe(20);
    });

    it("disarming lets the map go; an area already placed stays", () => {
        const control = mount();
        press("Choisir sur la carte");
        control.disarm();
        expect(ProximityState.mode).toBe(false);
        press("Choisir sur la carte");
        place(manual);
        control.disarm();
        expect(ProximityState.mode).toBe(true);
        expect(ProximityState.circle).toBe(circle);
    });

    it("follows an area cleared elsewhere", () => {
        const control = mount();
        press("Choisir sur la carte");
        place(manual);
        FilterPanelProximity.resetProximity();
        control.redraw();
        expect(labels()).toEqual(["Choisir sur la carte"]);
    });
});
