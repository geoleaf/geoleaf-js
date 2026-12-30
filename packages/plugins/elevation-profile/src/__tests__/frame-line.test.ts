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

/** A panel of the given height, at the bottom of an 800 px window, in the place of the last one. */
function covered(height: number): void {
    document.querySelector(".gl-shell__pane")?.remove();
    const el = document.createElement("div");
    el.className = "gl-shell__pane";
    const box = new DOMRect(0, 800 - height, 1000, height);
    el.getBoundingClientRect = () => box;
    el.getClientRects = () => [box] as unknown as DOMRectList;
    document.body.append(el);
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
    it("makes room for the panel", () => {
        covered(0);
        frameLine(LINE);
        covered(320);
        frameLine(LINE);
        // Higher on the screen, hence a centre further south; and smaller.
        expect(camera(1).center[1]).toBeLessThan(camera(0).center[1]);
        expect(camera(1).zoom).toBeLessThan(camera(0).zoom);
    });

    it("leaves the map alone when nothing is left of it", () => {
        covered(800);
        frameLine(LINE);
        expect(easeTo).not.toHaveBeenCalled();
        expect(listeners.size).toBe(0);
    });

    it("goes on across the antimeridian", () => {
        frameLine({
            positions: [
                [179.9, 0],
                [-179.9, 0.1],
            ],
            elevations: [0, 0],
        });
        expect(camera().center[0]).toBeCloseTo(180, 1);
        expect(camera().zoom).toBeGreaterThan(8);
    });

    it("reads the altitudes only where the map draws the relief, stretched as it stretches them", () => {
        covered(320);
        frameLine(LINE);
        terrain = { exaggeration: 1 };
        ground = 1250;
        covered(320);
        frameLine(LINE);
        terrain = { exaggeration: 3 };
        ground = 3750;
        covered(320);
        frameLine(LINE);
        // What stands above the ground is nearer to the eye: the map has to step back.
        expect(camera(1).zoom).toBeLessThan(camera(0).zoom);
        expect(camera(2).zoom).toBeLessThan(camera(1).zoom);
    });

    it("moves once when the relief is where the line said", () => {
        terrain = { exaggeration: 1 };
        ground = 0;
        covered(320);
        frameLine(LINE);
        fire("idle");
        expect(easeTo).toHaveBeenCalledOnce();
        expect(listeners.size).toBe(0);
    });

    it("corrects once the relief is drawn elsewhere, twice at most", () => {
        terrain = { exaggeration: 1 };
        ground = 0;
        covered(320);
        frameLine(LINE);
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
        covered(320);
        frameLine(LINE);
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
        covered(320);
        frameLine(LINE)();
        expect(listeners.size).toBe(0);
    });

    it("does nothing without a map", () => {
        vi.unstubAllGlobals();
        expect(() => frameLine(LINE)()).not.toThrow();
    });
});
