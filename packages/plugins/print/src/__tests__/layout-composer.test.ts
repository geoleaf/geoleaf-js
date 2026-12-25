/**
 * Tests for layout-composer.ts
 *
 * Verifies zone drawing, overlay calls, slot invocation, and cache behaviour.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";

// ---------------------------------------------------------------------------
// Module mocks (hoisted)
// ---------------------------------------------------------------------------

const overlays = vi.hoisted(() => ({
    drawAnnotations: vi.fn(),
    drawNorthArrow: vi.fn().mockResolvedValue(undefined),
    drawScaleOverlay: vi.fn(),
    isMissing: false,
}));
vi.mock("../overlays/map-overlays.js", async () => {
    const { drawFooter, drawTitle } = await import("../overlays/page-texts.js");
    /** What a file that did not come leaves: no way to draw. */
    const read = <T>(draw: T): T => {
        if (overlays.isMissing) throw new Error("chunk not loaded");
        return draw;
    };
    return {
        get drawAnnotations() {
            return read(overlays.drawAnnotations);
        },
        get drawFooter() {
            return read(drawFooter);
        },
        get drawTitle() {
            return read(drawTitle);
        },
        get drawNorthArrow() {
            return read(overlays.drawNorthArrow);
        },
        get drawScaleOverlay() {
            return read(overlays.drawScaleOverlay);
        },
    };
});

// ---------------------------------------------------------------------------
// Imports (after mocks)
// ---------------------------------------------------------------------------

import { createComposedCanvas, registerSlot } from "../layout-composer.js";
import type { ComposeSlot, PageZones } from "../types.js";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeZones(): PageZones {
    return {
        map: { x: 10, y: 24, width: 190, height: 220 },
        title: { x: 10, y: 10, width: 190, height: 14 },
        legend: { x: 10, y: 244, width: 190, height: 24 },
        footer: { x: 10, y: 268, width: 190, height: 0 },
    };
}

function makeTargetPixels() {
    return {
        map: { widthPx: 2480, heightPx: 2866 },
        title: { widthPx: 2480, heightPx: 182 },
        legend: { widthPx: 2480, heightPx: 312 },
        footer: { widthPx: 2480, heightPx: 0 },
    };
}

const BASE_OPTS = {
    title: "Test map",
    description: "",
    scaleDenominator: 25_000,
    dpi: 300,
    mapDpi: 300,
    includeScale: false,
    includeNorthArrow: false,
    legend: null,
    pageSizeMm: { widthMm: 210, heightMm: 297 },
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("createComposedCanvas", () => {
    let mapCanvas: HTMLCanvasElement;

    beforeEach(() => {
        installMockGeoLeaf();
        mapCanvas = document.createElement("canvas");
        mapCanvas.width = 2480;
        mapCanvas.height = 2866;
        vi.clearAllMocks();
    });

    afterEach(() => {
        uninstallMockGeoLeaf();
    });

    it("returns a canvas element", async () => {
        const result = await createComposedCanvas(
            mapCanvas,
            makeZones(),
            makeTargetPixels(),
            BASE_OPTS
        );
        expect(result).toBeInstanceOf(HTMLCanvasElement);
    });

    it("calls drawImage once for the map zone", async () => {
        const result = await createComposedCanvas(
            mapCanvas,
            makeZones(),
            makeTargetPixels(),
            BASE_OPTS
        );
        const ctx = result.getContext("2d") as any;
        // Source larger than the zone → centre-crop form (9 args), see below.
        expect(ctx.drawImage).toHaveBeenCalledWith(
            mapCanvas,
            expect.any(Number),
            expect.any(Number),
            expect.any(Number),
            expect.any(Number),
            expect.any(Number),
            expect.any(Number),
            expect.any(Number),
            expect.any(Number)
        );
    });

    // ------------------------------------------------------------------
    // Scale fidelity (PLUGINS S6) — the map must never be rescaled to fit.
    // ------------------------------------------------------------------

    it("centre-crops the capture at 1:1 pixel instead of stretching it", async () => {
        // Zone: 190 × 220 mm at 300 DPI → 2244 × 2598 px, inside a 2480 × 2866 capture.
        const result = await createComposedCanvas(
            mapCanvas,
            makeZones(),
            makeTargetPixels(),
            BASE_OPTS
        );
        const ctx = result.getContext("2d") as any;
        const [src, sx, sy, sw, sh, , , dw, dh] = ctx.drawImage.mock.calls[0];

        expect(src).toBe(mapCanvas);
        // Source and destination rects are the same size ⇒ no rescaling ⇒ the
        // locked scale printed is the locked scale requested.
        expect(sw).toBe(dw);
        expect(sh).toBe(dh);
        // ...and the surplus is split evenly, so the framed centre stays centred.
        expect(sx).toBe(Math.round((mapCanvas.width - dw) / 2));
        expect(sy).toBe(Math.round((mapCanvas.height - dh) / 2));
    });

    // A device that does not hold so large a canvas draws the same paper with fewer pixels. The
    // whole capture was squeezed into the zone: 400 × 277 mm of map in the 400 × 229 the bands
    // had left, on every A3 sheet.
    it("🛑 enlarges a capture of lower resolution alike on both sides, never to fit", async () => {
        const small = document.createElement("canvas");
        // 190 × 277 mm — the whole map zone of the page — at 100 dpi.
        small.width = Math.round((190 / 25.4) * 100);
        small.height = Math.round((277 / 25.4) * 100);

        const result = await createComposedCanvas(small, makeZones(), makeTargetPixels(), {
            ...BASE_OPTS,
            mapDpi: 100,
        });
        const ctx = result.getContext("2d") as any;
        const [, sx, sy, sw, sh, , , dw, dh] = ctx.drawImage.mock.calls[0];

        // The piece taken is the zone's own paper, 190 × 220 mm: a third of its pixels.
        expect(dw / sw).toBeCloseTo(3, 5);
        expect(dh / sh).toBeCloseTo(3, 5);
        // It is taken from the middle of what was framed.
        expect(sx).toBeCloseTo((small.width - sw) / 2, 0);
        expect(sy).toBeCloseTo((small.height - sh) / 2, 5);
    });

    it("does NOT call drawScaleOverlay when includeScale is false", async () => {
        await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), {
            ...BASE_OPTS,
            includeScale: false,
        });
        expect(overlays.drawScaleOverlay).not.toHaveBeenCalled();
    });

    it("calls drawScaleOverlay when includeScale is true", async () => {
        await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), {
            ...BASE_OPTS,
            includeScale: true,
        });
        expect(overlays.drawScaleOverlay).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ widthPx: expect.any(Number) }),
            BASE_OPTS.scaleDenominator,
            BASE_OPTS.dpi
        );
    });

    it("does NOT call drawNorthArrow when includeNorthArrow is false", async () => {
        await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), {
            ...BASE_OPTS,
            includeNorthArrow: false,
        });
        expect(overlays.drawNorthArrow).not.toHaveBeenCalled();
    });

    it("calls drawNorthArrow when includeNorthArrow is true", async () => {
        await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), {
            ...BASE_OPTS,
            includeNorthArrow: true,
        });
        expect(overlays.drawNorthArrow).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ widthPx: expect.any(Number) }),
            BASE_OPTS.dpi
        );
    });

    it("draws the legend laid out for the page in its band, at the page's resolution", async () => {
        const legend = { heightMm: 24, draw: vi.fn() };
        await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), {
            ...BASE_OPTS,
            legend,
        });
        const px = (mm: number) => Math.round((mm / 25.4) * 300);
        const band = { x: px(10), y: px(244), widthPx: px(190), heightPx: px(24) };
        expect(legend.draw).toHaveBeenCalledExactlyOnceWith(expect.anything(), band, 300);
    });

    it("draws no legend where the page gives it no band", async () => {
        const legend = { heightMm: 0, draw: vi.fn() };
        const zones = makeZones();
        zones.legend.height = 0;
        await createComposedCanvas(mapCanvas, zones, makeTargetPixels(), { ...BASE_OPTS, legend });
        expect(legend.draw).not.toHaveBeenCalled();
    });

    it("calls fillText with the title when title is non-empty", async () => {
        const result = await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), {
            ...BASE_OPTS,
            title: "Hello World",
        });
        const ctx = result.getContext("2d") as any;
        expect(ctx.fillText).toHaveBeenCalledWith(
            "Hello World",
            expect.any(Number),
            expect.any(Number),
            expect.any(Number)
        );
    });

    it("draws the subtitle under the title, smaller, and never without one", async () => {
        const drawn = async (opts: { title: string; subtitle: string }, height?: number) => {
            const zones = makeZones();
            if (height) zones.title.height = height;
            const result = await createComposedCanvas(mapCanvas, zones, makeTargetPixels(), {
                ...BASE_OPTS,
                ...opts,
            });
            const { fillText } = result.getContext("2d")!;
            return vi.mocked(fillText).mock.calls.map(([text, , y]) => ({ text, y }));
        };
        const both = await drawn({ title: "Profile", subtitle: "Theme" });
        expect(both.map(({ text }) => text)).toEqual(["Profile", "Theme"]);
        expect(both[1]?.y).toBeGreaterThan(both[0]?.y ?? Infinity);
        // A band too low for two lines keeps the title alone; no title, no subtitle.
        expect(await drawn({ title: "Profile", subtitle: "Theme" }, 6)).toHaveLength(1);
        expect(await drawn({ title: "", subtitle: "Theme" })).toEqual([]);
    });

    // 🛑 A long title was squeezed into one line: letters a third of their width.
    describe("a long title", () => {
        /** The texts of the band, with the font each was written in. */
        async function drawn(title: string, subtitle = "", height = 14) {
            const zones = makeZones();
            zones.title.height = height;
            const page = await createComposedCanvas(mapCanvas, zones, makeTargetPixels(), {
                ...BASE_OPTS,
                title,
                subtitle,
            });
            return vi
                .mocked(page.getContext("2d")!.fillText)
                .mock.calls.map(([text, , y, room], i) => ({
                    text,
                    y,
                    room,
                    font: fonts[i] ?? "",
                }));
        }
        let fonts: string[] = [];
        const size = (font: string): number => Number(/([\d.]+)px/.exec(font)?.[1]);
        const width = (text: string, font: string): number => text.length * size(font) * 0.5;

        beforeEach(() => {
            fonts = [];
            const create = document.createElement.bind(document);
            vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
                const el = create(tag);
                const ctx = tag === "canvas" && (el as HTMLCanvasElement).getContext("2d");
                if (ctx) ctx.fillText = vi.fn(() => void fonts.push(ctx.font));
                return el;
            });
        });
        afterEach(() => vi.restoreAllMocks());

        /** No line is wider than its room, and none leaves the band. */
        function expectHeld(lines: Awaited<ReturnType<typeof drawn>>, height = 14): void {
            const px = (mm: number) => (mm / 25.4) * 300;
            for (const { text, y, room = 0, font } of lines) {
                expect(width(text, font), text).toBeLessThanOrEqual(room);
                expect(y - size(font) / 2).toBeGreaterThanOrEqual(Math.floor(px(10)));
                expect(y + size(font) / 2).toBeLessThanOrEqual(Math.ceil(px(10 + height)));
            }
        }
        const words = (n: number) => Array.from({ length: n }, (_, i) => `commune${i}`).join(" ");
        const read = (lines: { text: string }[]) => lines.map(({ text }) => text).join(" ");

        it("goes on on a second line, at its full size, over its subtitle", async () => {
            const [short] = await drawn("Court");
            fonts = [];
            const lines = await drawn(words(16), "Risques");
            expect(lines).toHaveLength(3);
            expect(read(lines)).toBe(`${words(16)} Risques`);
            expect(lines[0]?.font).toBe(short?.font);
            expectHeld(lines);
        });

        it("gets smaller when its lines do not hold, before the subtitle goes", async () => {
            const [short] = await drawn("Court");
            fonts = [];
            const lines = await drawn(words(28), "Risques");
            expect(read(lines)).toBe(`${words(28)} Risques`);
            expect(size(lines[0]?.font ?? "")).toBeLessThan(size(short?.font ?? ""));
            expectHeld(lines);
        });

        it("takes the place of its subtitle rather than losing words", async () => {
            const lines = await drawn(words(55), "Risques");
            expect(read(lines)).toBe(words(55));
            expectHeld(lines);
        });

        it("ends with an ellipsis when the band cannot hold it at any size", async () => {
            const lines = await drawn(words(200), "Risques");
            expect(lines.at(-1)?.text).toMatch(/ …$/);
            expect(read(lines)).not.toContain("Risques");
            expectHeld(lines);
        });

        it("is cut between two letters when it has no space", async () => {
            const lines = await drawn("地".repeat(150));
            expect(lines.length).toBeGreaterThan(1);
            expect(lines.map(({ text }) => text).join("")).toBe("地".repeat(150));
            expectHeld(lines);
        });
    });

    it("does not call fillText when title is empty", async () => {
        const result = await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), {
            ...BASE_OPTS,
            title: "",
        });
        const ctx = result.getContext("2d") as any;
        expect(ctx.fillText).not.toHaveBeenCalled();
    });

    it("draws the description in the footer when the footer zone has height", async () => {
        const zones = { ...makeZones(), footer: { x: 10, y: 268, width: 190, height: 10 } };
        const targetPx = { ...makeTargetPixels(), footer: { widthPx: 2480, heightPx: 118 } };
        const result = await createComposedCanvas(mapCanvas, zones, targetPx, {
            ...BASE_OPTS,
            title: "",
            description: "Footer description text",
        });
        const ctx = result.getContext("2d") as any;
        expect(ctx.fillText).toHaveBeenCalledWith(
            expect.stringContaining("Footer description text"),
            expect.any(Number),
            expect.any(Number),
            expect.any(Number)
        );
    });

    it("credits the active basemap in the footer, as plain text", async () => {
        (globalThis as any).GeoLeaf.Baselayers = {
            getActiveLayer: () => ({
                attribution: '&copy; <a href="https://example.org">Example Tiles</a> contributors',
            }),
        };
        const zones = { ...makeZones(), footer: { x: 10, y: 268, width: 190, height: 10 } };
        const targetPx = { ...makeTargetPixels(), footer: { widthPx: 2480, heightPx: 118 } };
        const result = await createComposedCanvas(mapCanvas, zones, targetPx, {
            ...BASE_OPTS,
            title: "",
            description: "Levé",
        });
        const ctx = result.getContext("2d") as any;
        expect(ctx.fillText).toHaveBeenCalledWith(
            "© Example Tiles contributors — Levé",
            expect.any(Number),
            expect.any(Number),
            expect.any(Number)
        );
    });

    it("reads the credit from the legacy option bag when the definition has no `attribution`", async () => {
        (globalThis as any).GeoLeaf.Baselayers = {
            getActiveLayer: () => ({ options: { attribution: "© Legacy Tiles" } }),
        };
        const zones = { ...makeZones(), footer: { x: 10, y: 268, width: 190, height: 10 } };
        const targetPx = { ...makeTargetPixels(), footer: { widthPx: 2480, heightPx: 118 } };
        const result = await createComposedCanvas(mapCanvas, zones, targetPx, {
            ...BASE_OPTS,
            title: "",
            description: "",
        });
        const ctx = result.getContext("2d") as any;
        expect(ctx.fillText).toHaveBeenCalledWith(
            "© Legacy Tiles",
            expect.any(Number),
            expect.any(Number),
            expect.any(Number)
        );
    });

    it("does NOT draw the footer when the footer zone has zero height", async () => {
        // makeZones() footer.height === 0 → _drawFooterZone is never reached.
        const result = await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), {
            ...BASE_OPTS,
            title: "",
            description: "Should not appear",
        });
        const ctx = result.getContext("2d") as any;
        expect(ctx.fillText).not.toHaveBeenCalled();
    });

    describe("annotations", () => {
        const bbox = { minLng: 2, minLat: 48, maxLng: 3, maxLat: 49 };
        const label = { type: "label", lngLat: [2.5, 48.5], text: "Here" };
        const compose = (opts: object = {}) =>
            createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), {
                ...BASE_OPTS,
                bbox,
                ...opts,
            });

        beforeEach(() => {
            overlays.isMissing = false;
            vi.stubGlobal("GeoLeaf", {
                ...Reflect.get(globalThis, "GeoLeaf"),
                Measure: { getPrintableAnnotations: () => [label] },
            });
        });

        it("are on the canvas when the composition ends", async () => {
            await compose();
            expect(overlays.drawAnnotations).toHaveBeenCalledTimes(1);
            expect(overlays.drawAnnotations.mock.calls[0]?.[3]).toEqual([label]);
        });

        it("are left out when the page does not want them", async () => {
            await compose({ includeAnnotations: false });
            expect(overlays.drawAnnotations).not.toHaveBeenCalled();
        });

        it("🛑 whose code did not come refuse the page: it is not printed without them", async () => {
            overlays.isMissing = true;
            await expect(compose()).rejects.toThrow("chunk not loaded");
        });
    });
});

describe("what is drawn on the page, when its code does not come", () => {
    afterEach(() => {
        overlays.isMissing = false;
        uninstallMockGeoLeaf();
    });

    it.each([
        ["the scale bar", { title: "", includeScale: true }],
        ["the north arrow", { title: "", includeNorthArrow: true }],
        ["the title", {}],
    ])("🛑 no page is printed without %s it was asked for", async (_what, asked) => {
        installMockGeoLeaf();
        overlays.isMissing = true;
        const canvas = document.createElement("canvas");
        const page = createComposedCanvas(canvas, makeZones(), makeTargetPixels(), {
            ...BASE_OPTS,
            ...asked,
        });
        await expect(page).rejects.toThrow("chunk not loaded");
    });
});

describe("registerSlot", () => {
    let mapCanvas: HTMLCanvasElement;

    beforeEach(() => {
        installMockGeoLeaf();
        mapCanvas = document.createElement("canvas");
        vi.clearAllMocks();
    });

    afterEach(() => {
        uninstallMockGeoLeaf();
    });

    it("calls slot.render during composition", async () => {
        const renderFn = vi.fn();
        const slot: ComposeSlot = {
            id: "test-slot",
            placement: "overlay-tl",
            render: renderFn,
        };
        registerSlot(slot);

        await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), BASE_OPTS);
        expect(renderFn).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) }),
            undefined
        );

        // Cleanup: re-register with a no-op so subsequent tests are not affected
        registerSlot({ ...slot, render: vi.fn() });
    });

    it("replaces a slot with the same id", async () => {
        const render1 = vi.fn();
        const render2 = vi.fn();
        const slot: ComposeSlot = { id: "dup-slot", placement: "overlay-br", render: render1 };
        registerSlot(slot);
        registerSlot({ ...slot, render: render2 });

        await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), BASE_OPTS);
        expect(render1).not.toHaveBeenCalled();
        expect(render2).toHaveBeenCalled();

        // Cleanup
        registerSlot({ ...slot, render: vi.fn() });
    });

    it("calls slot.render for overlay-tr placement", async () => {
        const renderFn = vi.fn();
        const slot: ComposeSlot = { id: "slot-tr", placement: "overlay-tr", render: renderFn };
        registerSlot(slot);

        await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), BASE_OPTS);
        expect(renderFn).toHaveBeenCalled();

        registerSlot({ ...slot, render: vi.fn() });
    });

    it("calls slot.render for overlay-bl placement", async () => {
        const renderFn = vi.fn();
        const slot: ComposeSlot = { id: "slot-bl", placement: "overlay-bl", render: renderFn };
        registerSlot(slot);

        await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), BASE_OPTS);
        expect(renderFn).toHaveBeenCalled();

        registerSlot({ ...slot, render: vi.fn() });
    });

    it("calls slot.render for title placement", async () => {
        const renderFn = vi.fn();
        const slot: ComposeSlot = { id: "slot-title", placement: "title", render: renderFn };
        registerSlot(slot);

        await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), BASE_OPTS);
        expect(renderFn).toHaveBeenCalled();

        registerSlot({ ...slot, render: vi.fn() });
    });

    it("calls slot.render for legend placement", async () => {
        const renderFn = vi.fn();
        const slot: ComposeSlot = { id: "slot-legend", placement: "legend", render: renderFn };
        registerSlot(slot);

        await createComposedCanvas(mapCanvas, makeZones(), makeTargetPixels(), BASE_OPTS);
        expect(renderFn).toHaveBeenCalled();

        registerSlot({ ...slot, render: vi.fn() });
    });

    it("calls slot.render for footer placement when footer zone has height", async () => {
        const renderFn = vi.fn();
        const slot: ComposeSlot = { id: "slot-footer", placement: "footer", render: renderFn };
        registerSlot(slot);

        const zonesWithFooter = {
            ...makeZones(),
            footer: { x: 10, y: 268, width: 190, height: 10 },
        };
        const tpWithFooter = {
            ...makeTargetPixels(),
            footer: { widthPx: 2480, heightPx: 130 },
        };
        await createComposedCanvas(mapCanvas, zonesWithFooter, tpWithFooter, BASE_OPTS);
        expect(renderFn).toHaveBeenCalled();

        registerSlot({ ...slot, render: vi.fn() });
    });
});
