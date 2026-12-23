/**
 * Coordinates capability — runtime control.
 * Relocated from __tests__/ui/coordinates-display.test.js (extraction roadmap contrôles carte).
 * The former internal `ui.showCoordinates` gate is removed (the capability gate +
 * CoordinatesLifecycle decide whether init runs), so the "returns early when config false"
 * test no longer applies.
 */

vi.mock("../../../src/utils/log/index.js", () => ({
    Log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { describe, it, expect, vi } from "vitest";
import { CoordinatesDisplay } from "../../../src/capabilities/coordinates/coordinates.js";

/** Narrow a value the test relies on; throws, like the untyped access it replaces. */
function must<T>(value: T | null | undefined, what: string): T {
    if (value == null) throw new Error(`missing: ${what}`);
    return value;
}

describe("capabilities/coordinates", () => {
    it("init does not throw when map null (logs error)", () => {
        expect(() => CoordinatesDisplay.init(null as never)).not.toThrow();
    });

    it("init attaches to .gl-scale-main-wrapper when present", () => {
        const scaleWrapper = document.createElement("div");
        scaleWrapper.className = "gl-scale-main-wrapper";
        document.body.appendChild(scaleWrapper);
        const map = { on: vi.fn(), off: vi.fn(), addControl: vi.fn() };
        CoordinatesDisplay.init(map as never);
        expect(CoordinatesDisplay._coordsElement).toBeTruthy();
        expect(scaleWrapper.querySelector(".gl-scale-coordinates")).toBeTruthy();
        document.body.removeChild(scaleWrapper);
    });

    // ─── mousemove is coalesced onto one frame ─────────────────────────────────
    // MapLibre emits `mousemove` at the pointer's pace, but the display can
    // only change once per painted frame: intermediate writes are invisible
    // by construction. We keep the frame's LAST position — a leading-edge
    // throttle would have frozen the display on a stale position.

    /** rAF is asynchronous: let the frame paint before asserting. */
    const nextFrame = () => new Promise((r) => setTimeout(r, 20));

    const withWrapper = (fn: (scaleWrapper: HTMLElement) => unknown) => {
        const scaleWrapper = document.createElement("div");
        scaleWrapper.className = "gl-scale-main-wrapper";
        document.body.appendChild(scaleWrapper);
        return Promise.resolve(fn(scaleWrapper)).finally(() =>
            document.body.removeChild(scaleWrapper)
        );
    };

    it("_onMouseMove updates coords element when _coordsElement set", async () => {
        await withWrapper(async () => {
            const map = { on: vi.fn(), off: vi.fn(), addControl: vi.fn() };
            CoordinatesDisplay.init(map as never);
            CoordinatesDisplay._onMouseMove({ latlng: { lat: 48.5, lng: 2.3 } });
            await nextFrame();
            expect(must(CoordinatesDisplay._coordsElement, "coords element").textContent).toContain(
                "48.5"
            );
            expect(must(CoordinatesDisplay._coordsElement, "coords element").textContent).toContain(
                "2.3"
            );
        });
    });

    // The readout was written in English (« Lat: …, Lng: … ») whatever the language: it is
    // the dictionary's `coordinates.display`, French by default.
    it("the readout is worded by the dictionary, before and after the pointer moves", async () => {
        await withWrapper(async () => {
            const map = { on: vi.fn(), off: vi.fn(), addControl: vi.fn() };
            CoordinatesDisplay.init(map as never);
            expect(must(CoordinatesDisplay._coordsElement, "coords element").textContent).toBe(
                "Lat : --, Long : --"
            );
            CoordinatesDisplay._onMouseMove({ latlng: { lat: 48.5, lng: 2.3 } });
            await nextFrame();
            expect(must(CoordinatesDisplay._coordsElement, "coords element").textContent).toMatch(
                /^Lat : 48\.5\d*, Long : 2\.3\d*$/
            );
        });
    });

    it("coalesce N mousemove en UNE écriture, sur la dernière position", async () => {
        await withWrapper(async () => {
            const map = { on: vi.fn(), off: vi.fn(), addControl: vi.fn() };
            CoordinatesDisplay.init(map as never);

            for (const lat of [10.1, 20.2, 30.3, 48.5]) {
                CoordinatesDisplay._onMouseMove({ latlng: { lat, lng: 2.3 } });
            }
            // A single pending frame, whatever the event count.
            expect(CoordinatesDisplay._frameHandle).not.toBeNull();
            await nextFrame();

            // The last position wins — not the first (the leading-edge trap).
            expect(must(CoordinatesDisplay._coordsElement, "coords element").textContent).toContain(
                "48.5"
            );
            expect(
                must(CoordinatesDisplay._coordsElement, "coords element").textContent
            ).not.toContain("10.1");
            expect(CoordinatesDisplay._frameHandle).toBeNull();
        });
    });

    it("n'écrit pas dans un élément déjà retiré (frame annulée au destroy)", async () => {
        await withWrapper(async () => {
            const map = { on: vi.fn(), off: vi.fn(), addControl: vi.fn() };
            CoordinatesDisplay.init(map as never);
            const element = CoordinatesDisplay._coordsElement;

            CoordinatesDisplay._onMouseMove({ latlng: { lat: 48.5, lng: 2.3 } });
            CoordinatesDisplay.destroy(); // before the frame paints
            await nextFrame();

            expect(must(element, "element").textContent).not.toContain("48.5");
            expect(CoordinatesDisplay._frameHandle).toBeNull();
        });
    });

    it("has destroy method", () => {
        expect(typeof CoordinatesDisplay.destroy).toBe("function");
    });

    it("destroy does not throw", () => {
        expect(() => CoordinatesDisplay.destroy()).not.toThrow();
    });

    it("destroy removes mousemove listener when set", () => {
        const scaleWrapper = document.createElement("div");
        scaleWrapper.className = "gl-scale-main-wrapper";
        document.body.appendChild(scaleWrapper);
        const off = vi.fn();
        const map = { on: vi.fn(), off, addControl: vi.fn() };
        CoordinatesDisplay.init(map as never);
        CoordinatesDisplay.destroy();
        expect(off).toHaveBeenCalledWith("mousemove", expect.any(Function));
        document.body.removeChild(scaleWrapper);
    });

    it("init uses standalone control when no scale wrapper (fake timer)", () => {
        vi.useFakeTimers();
        const mockHandle = { remove: vi.fn() };
        const map = {
            on: vi.fn(),
            off: vi.fn(),
            addControl: vi.fn(() => mockHandle),
        };
        CoordinatesDisplay.init(map as never);
        expect(CoordinatesDisplay._coordsElement).toBeFalsy();
        vi.advanceTimersByTime(5000);
        expect(CoordinatesDisplay._controlHandle).toBeTruthy();
        expect(CoordinatesDisplay._coordsElement).toBeTruthy();
        vi.useRealTimers();
    });

    it("sans `scale` dans le bundle, le mode classique est pris tout de suite — sans attendre 5 s", () => {
        // `coordinates` waited 5 s for a scale wrapper that the bundle could not produce, then
        // warned. The introspection says at boot whether `scale` is embarked and on.
        const g = globalThis as typeof globalThis & { GeoLeaf?: unknown };
        g.GeoLeaf = {
            Introspection: {
                getCapabilityStatus: () => [{ id: "scale", embarked: false, enabled: false }],
            },
        };
        try {
            const map = {
                on: vi.fn(),
                off: vi.fn(),
                addControl: vi.fn(() => ({ remove: vi.fn() })),
            };
            CoordinatesDisplay.init(map as never);
            expect(CoordinatesDisplay._controlHandle).toBeTruthy();
            expect(CoordinatesDisplay._coordsElement).toBeTruthy();
        } finally {
            CoordinatesDisplay.destroy();
            delete g.GeoLeaf;
        }
    });

    // ─── Teardown leaks fixed ─────────────────────────────────────────────────

    it("destroy annule le timeout d'attente — sinon il ressuscite le contrôle", () => {
        // The 5s timeout tested `!this._coordsElement` to decide creating the
        // standalone control. Yet `destroy()` sets precisely that field to
        // null: the timeout fired AFTER destruction, saw null, and recreated
        // a control on a dead instance — calling `map.on("mousemove", null)` in passing.
        vi.useFakeTimers();
        const map = { on: vi.fn(), off: vi.fn(), addControl: vi.fn(() => ({ remove: vi.fn() })) };
        CoordinatesDisplay.init(map as never); // no wrapper → arms the timeout
        CoordinatesDisplay.destroy();
        map.addControl.mockClear();

        vi.advanceTimersByTime(5000);

        expect(map.addControl).not.toHaveBeenCalled();
        expect(CoordinatesDisplay._coordsElement).toBeFalsy();
        vi.useRealTimers();
    });

    it("destroy déconnecte le MutationObserver", () => {
        vi.useFakeTimers();
        const map = { on: vi.fn(), off: vi.fn(), addControl: vi.fn(() => ({ remove: vi.fn() })) };
        CoordinatesDisplay.init(map as never); // pas de wrapper → arme l'observateur
        expect(CoordinatesDisplay._wrapperObserver).toBeTruthy();

        CoordinatesDisplay.destroy();

        expect(CoordinatesDisplay._wrapperObserver).toBeNull();
        expect(CoordinatesDisplay._wrapperTimeout).toBeNull();
        vi.useRealTimers();
    });
    // ── The separator must be REMOVED at teardown ───────────────
    //
    // 🛑 The defect: `_attachToScaleWrapper` creates `gl-scale-separator`
    // through `domCreate` without keeping the reference, and `destroy()` only
    // removes `_coordsElement`. Each teardown → remount cycle thus left one
    // more orphan separator, visible on screen (it is a vertical bar), and
    // nothing counted them.
    //
    // ⚠️ This file's 11 tests passed with NO assertion on the separator: the
    // faulty behaviour was attested by nothing, which is the configuration in
    // which a defect survives every reread.
    it("ne laisse aucun séparateur orphelin après deux cycles init/destroy", async () => {
        await withWrapper(async (scaleWrapper) => {
            const map = { on: vi.fn(), off: vi.fn(), addControl: vi.fn() };

            CoordinatesDisplay.init(map as never);
            CoordinatesDisplay.destroy();
            CoordinatesDisplay.init(map as never);
            CoordinatesDisplay.destroy();

            expect(scaleWrapper.querySelectorAll(".gl-scale-separator").length).toBe(0);
            expect(scaleWrapper.querySelectorAll(".gl-scale-coordinates").length).toBe(0);
        });
    });

    // TWIN leak, same trigger, same `destroy()`: `init()` has NO re-entrance
    // guard — it does not test `_coordsElement` and does not call `destroy()`.
    // Two consecutive `init()`s thus stack two separators AND two coordinate
    // elements, the first becoming unreachable (`_coordsElement` is
    // overwritten), hence unremovable by `destroy()`.
    it("deux init() consécutifs n'empilent pas deux contrôles", async () => {
        await withWrapper(async (scaleWrapper) => {
            const map = { on: vi.fn(), off: vi.fn(), addControl: vi.fn() };

            CoordinatesDisplay.init(map as never);
            CoordinatesDisplay.init(map as never);

            expect(scaleWrapper.querySelectorAll(".gl-scale-separator").length).toBe(1);
            expect(scaleWrapper.querySelectorAll(".gl-scale-coordinates").length).toBe(1);

            CoordinatesDisplay.destroy();
            expect(scaleWrapper.querySelectorAll(".gl-scale-separator").length).toBe(0);
            expect(scaleWrapper.querySelectorAll(".gl-scale-coordinates").length).toBe(0);
        });
    });
});
