/**
 * Tests for overlays: scale-overlay.ts, north-arrow.ts, legend-inline.ts
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Imports
// ---------------------------------------------------------------------------

import { drawScaleOverlay } from "../overlays/scale-overlay.js";
import { drawNorthArrow } from "../overlays/north-arrow.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeCtx(): CanvasRenderingContext2D {
    const canvas = document.createElement("canvas");
    canvas.width = 2000;
    canvas.height = 2000;
    return canvas.getContext("2d") as CanvasRenderingContext2D;
}

function makeMapZone() {
    return { x: 0, y: 0, widthPx: 2000, heightPx: 1500 };
}

// ---------------------------------------------------------------------------
// scale-overlay
// ---------------------------------------------------------------------------

describe("drawScaleOverlay", () => {
    it("calls ctx.save and ctx.restore", () => {
        const ctx = makeCtx();
        drawScaleOverlay(ctx, makeMapZone(), 25_000, 300);
        expect(ctx.save).toHaveBeenCalled();
        expect(ctx.restore).toHaveBeenCalled();
    });

    it("calls ctx.fillText with the scale denominator", () => {
        const ctx = makeCtx();
        drawScaleOverlay(ctx, makeMapZone(), 25_000, 300);
        const calls = (ctx.fillText as ReturnType<typeof vi.fn>).mock.calls;
        const scaleCall = calls.find((c) => String(c[0]).includes("1:"));
        expect(scaleCall).not.toBeUndefined();
    });

    it("calls ctx.fillRect at least twice (panel + bar)", () => {
        const ctx = makeCtx();
        drawScaleOverlay(ctx, makeMapZone(), 25_000, 300);
        expect((ctx.fillRect as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThanOrEqual(
            2
        );
    });

    it("🛑 edges the light half of the bar with the dark one, on a light map", () => {
        const ctx = makeCtx();
        const drawn: { colour: unknown; box: number[] }[] = [];
        vi.spyOn(ctx, "fillRect").mockImplementation((...box) => {
            drawn.push({ colour: ctx.fillStyle, box });
        });
        drawScaleOverlay(ctx, makeMapZone(), 25_000, 300);
        const [, dark, light] = drawn.map(({ box: [, top = 0, , height = 0] }) => ({
            top,
            bottom: top + height,
        }));
        expect(light?.top).toBeGreaterThan(dark?.top ?? Infinity);
        expect(light?.bottom).toBeLessThan(dark?.bottom ?? 0);
    });

    it("outputs a distance label in metres for small scale", () => {
        const ctx = makeCtx();
        drawScaleOverlay(ctx, makeMapZone(), 5_000, 300);
        const calls = (ctx.fillText as ReturnType<typeof vi.fn>).mock.calls;
        const distCall = calls.find((c) => String(c[0]).includes(" m"));
        expect(distCall).not.toBeUndefined();
    });

    it("outputs a distance label in km for large scale", () => {
        const ctx = makeCtx();
        drawScaleOverlay(ctx, makeMapZone(), 500_000, 300);
        const calls = (ctx.fillText as ReturnType<typeof vi.fn>).mock.calls;
        const distCall = calls.find((c) => String(c[0]).includes("km"));
        expect(distCall).not.toBeUndefined();
    });

    // A world map printed at 1:105 000 000 read « 10 m » under its bar: the step list stopped
    // at 500 km and the fallback was the SMALLEST step.
    it.each([
        [105_192_302, "5000 km"],
        [20_000_000, "1000 km"],
        [400_000_000, "20000 km"],
        [2_000_000_000, "20000 km"],
    ])("labels a 1:%i sheet « %s »", (denominator, label) => {
        const ctx = makeCtx();
        drawScaleOverlay(ctx, makeMapZone(), denominator, 300);
        const texts = (ctx.fillText as ReturnType<typeof vi.fn>).mock.calls.map((c) =>
            String(c[0])
        );
        expect(texts).toContain(label);
    });

    it("keeps the smallest step when even it overflows the bar", () => {
        const ctx = makeCtx();
        drawScaleOverlay(ctx, makeMapZone(), 100, 300);
        const texts = (ctx.fillText as ReturnType<typeof vi.fn>).mock.calls.map((c) =>
            String(c[0])
        );
        expect(texts).toContain("10 m");
    });

    it("works with 72 dpi (low resolution)", () => {
        const ctx = makeCtx();
        expect(() => drawScaleOverlay(ctx, makeMapZone(), 25_000, 72)).not.toThrow();
    });
});

// ---------------------------------------------------------------------------
// north-arrow
// ---------------------------------------------------------------------------

describe("drawNorthArrow", () => {
    beforeEach(() => {
        // Stub Image so that setting src (a data: URI) fires onload asynchronously
        class MockImage {
            onload: (() => void) | null = null;
            onerror: ((e: unknown) => void) | null = null;
            width: number;
            height: number;
            _src = "";
            constructor(w = 0, h = 0) {
                this.width = w;
                this.height = h;
            }
            set src(v: string) {
                this._src = v;
                setTimeout(() => this.onload?.(), 0);
            }
            get src() {
                return this._src;
            }
        }
        vi.stubGlobal("Image", MockImage);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("calls ctx.arc for the white background disc", async () => {
        const ctx = makeCtx();
        await drawNorthArrow(ctx, makeMapZone(), 300);
        expect(ctx.arc).toHaveBeenCalled();
    });

    it("calls ctx.drawImage with the rasterised SVG", async () => {
        const ctx = makeCtx();
        await drawNorthArrow(ctx, makeMapZone(), 300);
        expect(ctx.drawImage).toHaveBeenCalled();
    });

    it("passes a data: URI to the Image (CSP-safe, no blob:)", async () => {
        let capturedSrc = "";
        class CaptureSrcImage {
            onload: (() => void) | null = null;
            onerror: ((e: unknown) => void) | null = null;
            set src(v: string) {
                capturedSrc = v;
                setTimeout(() => this.onload?.(), 0);
            }
            get src() {
                return capturedSrc;
            }
        }
        vi.stubGlobal("Image", CaptureSrcImage);

        const ctx = makeCtx();
        await drawNorthArrow(ctx, makeMapZone(), 300);
        expect(capturedSrc).toMatch(/^data:image\/svg\+xml;base64,/);
    });

    it("rejects when image load fails", async () => {
        class FailImage {
            onload: (() => void) | null = null;
            onerror: ((e: unknown) => void) | null = null;
            set src(_v: string) {
                setTimeout(() => this.onerror?.(new Error("load error")), 0);
            }
            get src() {
                return "";
            }
        }
        vi.stubGlobal("Image", FailImage);
        const ctx = makeCtx();
        await expect(drawNorthArrow(ctx, makeMapZone(), 300)).rejects.toBeDefined();
    });

    it("works with different DPI values", async () => {
        const ctx = makeCtx();
        await expect(drawNorthArrow(ctx, makeMapZone(), 96)).resolves.toBeUndefined();
    });
});
