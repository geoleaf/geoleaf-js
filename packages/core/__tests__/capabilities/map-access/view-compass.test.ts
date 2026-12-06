/**
 * The compass: hidden while the view is north-up and flat, shown and named by its angles once
 * it turns or tilts, and one press puts north up and the view flat — the focus first moved to
 * the map, since the button hides once the view is back.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const announce = vi.fn();
vi.mock("../../../src/kernel/shared/index.js", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    announce: (...args: unknown[]) => announce(...args),
}));

const { mountCompass } =
    await import("../../../src/capabilities/map-access/compass/view-compass.js");

const handlers = new Map<string, () => void>();
let bearing = 0;
let pitch = 0;

function makeAdapter() {
    const corner = document.createElement("div");
    const canvas = document.createElement("canvas");
    canvas.tabIndex = 0;
    document.body.append(corner, canvas);
    return {
        corner,
        canvas,
        getBearing: () => bearing,
        getPitch: () => pitch,
        getCanvas: () => canvas,
        resetNorthPitch: vi.fn(() => {
            bearing = 0;
            pitch = 0;
            handlers.get("rotate")?.();
        }),
        on: vi.fn((ev: string, h: () => void) => handlers.set(ev, h)),
        off: vi.fn((ev: string) => handlers.delete(ev)),
        addControl: vi.fn((el: HTMLElement) => {
            corner.appendChild(el);
            return { position: "topright", remove: () => el.remove() };
        }),
    };
}

beforeEach(() => {
    document.body.replaceChildren();
    handlers.clear();
    announce.mockClear();
    bearing = 0;
    pitch = 0;
});

describe("mountCompass", () => {
    it("is hidden while the view is north-up and flat", () => {
        const a = makeAdapter();
        mountCompass(a as never);
        expect(a.corner.querySelector<HTMLElement>(".gl-map-compass")!.hidden).toBe(true);
    });

    it("🛑 shows once the view turns, named by its angles", () => {
        const a = makeAdapter();
        mountCompass(a as never);
        bearing = -35.4;
        pitch = 20;
        handlers.get("rotate")!();
        const group = a.corner.querySelector<HTMLElement>(".gl-map-compass")!;
        expect(group.hidden).toBe(false);
        const name = group.querySelector("button")!.getAttribute("aria-label")!;
        expect(name).toMatch(/325°/);
        expect(name).toMatch(/20°/);
    });

    it("🛑 a press resets the view, moves the focus to the map, and says so", () => {
        const a = makeAdapter();
        mountCompass(a as never);
        bearing = 90;
        handlers.get("rotate")!();
        const button = a.corner.querySelector("button")!;
        button.focus();
        button.click();
        expect(a.resetNorthPitch).toHaveBeenCalled();
        expect(document.activeElement).toBe(a.canvas);
        expect(a.corner.querySelector<HTMLElement>(".gl-map-compass")!.hidden).toBe(true);
        expect(announce).toHaveBeenCalledWith(expect.any(String), { key: "map-access:compass" });
    });

    it("its teardown removes the control and every listener", () => {
        const a = makeAdapter();
        const unmount = mountCompass(a as never);
        unmount();
        expect(a.corner.children).toHaveLength(0);
        expect(handlers.size).toBe(0);
    });
});
