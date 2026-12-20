// @vitest-environment happy-dom
/**
 * The line in what is left of the map: what hides it, the relief arriving after the move, and whose
 * hands the map is in. The camera itself is judged in `tilted-fit.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { frameLine } from "../frame-line.js";

const LINE = {
    positions: [
        [6, 45],
        [6.02, 45.02],
    ] as [number, number][],
    elevations: [1000, 1500],
};

const listeners = new Map<string, (event: object) => void>();
const fire = (event: string, data: object = {}): void => listeners.get(event)?.(data);
const easeTo = vi.fn();
let container: HTMLElement;
let terrain: { exaggeration: number } | null;
let ground: number | null;

/** A panel of the given height, at the bottom of an 800 px window. */
function panel(height: number): HTMLElement {
    const el = document.createElement("div");
    Object.defineProperty(el, "offsetHeight", { value: height });
    return el;
}
const camera = (call = 0): { center: [number, number]; zoom: number } =>
    easeTo.mock.calls[call]![0];

beforeEach(() => {
    listeners.clear();
    easeTo.mockReset();
    terrain = null;
    ground = null;
    container = document.createElement("div");
    container.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 800);
    document.body.append(container);
    vi.stubGlobal("innerHeight", 800);
    const map = {
        getContainer: () => container,
        easeTo,
        getBearing: () => 0,
        getPitch: () => 0,
        getVerticalFieldOfView: () => 36.87,
        getTerrain: () => terrain,
        queryTerrainElevation: () => ground,
        on: (event: string, listener: () => void) => void listeners.set(event, listener),
        off: (event: string) => void listeners.delete(event),
    };
    vi.stubGlobal("GeoLeaf", { Core: { getMap: () => ({ getNativeMap: () => map }) } });
});

afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
});

describe("frameLine", () => {
    it("makes room for the panel, and for the credits it pushes up", () => {
        frameLine(LINE, panel(0));
        frameLine(LINE, panel(320));
        const credits = document.createElement("div");
        credits.className = "maplibregl-ctrl-attrib";
        Object.defineProperty(credits, "offsetHeight", { value: 100 });
        container.append(credits);
        frameLine(LINE, panel(320));
        // Higher on the screen each time, hence a centre further south; and smaller.
        expect(camera(1).center[1]).toBeLessThan(camera(0).center[1]);
        expect(camera(2).zoom).toBeLessThan(camera(1).zoom);
        expect(camera(1).zoom).toBeLessThan(camera(0).zoom);
    });

    it("leaves the map alone when nothing is left of it", () => {
        frameLine(LINE, panel(800));
        expect(easeTo).not.toHaveBeenCalled();
        expect(listeners.size).toBe(0);
    });

    it("goes on across the antimeridian", () => {
        frameLine(
            {
                positions: [
                    [179.9, 0],
                    [-179.9, 0.1],
                ],
                elevations: [0, 0],
            },
            panel(320)
        );
        expect(camera().center[0]).toBeCloseTo(180, 1);
        expect(camera().zoom).toBeGreaterThan(8);
    });

    it("reads the altitudes only where the map draws the relief, stretched as it stretches them", () => {
        frameLine(LINE, panel(320));
        terrain = { exaggeration: 1 };
        ground = 1250;
        frameLine(LINE, panel(320));
        terrain = { exaggeration: 3 };
        ground = 3750;
        frameLine(LINE, panel(320));
        // What stands above the ground is nearer to the eye: the map has to step back.
        expect(camera(1).zoom).toBeLessThan(camera(0).zoom);
        expect(camera(2).zoom).toBeLessThan(camera(1).zoom);
    });

    it("moves once when the relief is where the line said", () => {
        terrain = { exaggeration: 1 };
        ground = 0;
        frameLine(LINE, panel(320));
        fire("idle");
        expect(easeTo).toHaveBeenCalledOnce();
        expect(listeners.size).toBe(0);
    });

    it("corrects once the relief is drawn elsewhere, twice at most", () => {
        terrain = { exaggeration: 1 };
        ground = 0;
        frameLine(LINE, panel(320));
        for (const height of [400, 2000, 600, 1800]) {
            ground = height;
            fire("idle");
        }
        expect(easeTo).toHaveBeenCalledTimes(3);
        expect(listeners.size).toBe(0);
    });

    it("leaves the map to whoever moves it, and goes on through its own moves", () => {
        terrain = { exaggeration: 1 };
        ground = 0;
        frameLine(LINE, panel(320));
        fire("movestart", easeTo.mock.calls[0]![1]);
        ground = 400;
        fire("idle");
        expect(easeTo).toHaveBeenCalledTimes(2);
        fire("movestart");
        ground = 2000;
        fire("idle");
        expect(easeTo).toHaveBeenCalledTimes(2);
    });

    it("gives the corrections up when the panel closes", () => {
        frameLine(LINE, panel(320))();
        expect(listeners.size).toBe(0);
    });

    it("does nothing without a map", () => {
        vi.unstubAllGlobals();
        expect(() => frameLine(LINE, panel(320))()).not.toThrow();
    });
});
