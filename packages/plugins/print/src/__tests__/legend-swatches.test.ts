/*!
 * @geoleaf-plugins/print — Printed legend: symbols
 */
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { makeSwatch } from "../overlays/legend-swatches.js";

/** Ground of the tests: three canvas pixels to a CSS pixel. */
const K = 3;
const host = globalThis as { GeoLeaf?: unknown };
let sources: string[];
let isRefused: boolean;

type Ctx = Record<string, ReturnType<typeof vi.fn>> & CanvasRenderingContext2D;
const makeCtx = (): Ctx => document.createElement("canvas").getContext("2d") as unknown as Ctx;

/** Draws a symbol at the origin; returns the context and the swatch. */
async function drawn(symbol: Record<string, unknown>) {
    const swatch = await makeSwatch(symbol);
    const ctx = makeCtx();
    swatch.draw(ctx, { x: 0, y: 0, k: K });
    return { ctx, swatch };
}

beforeEach(() => {
    sources = [];
    isRefused = false;
    vi.stubGlobal(
        "Image",
        class {
            onload: (() => void) | null = null;
            onerror: (() => void) | null = null;
            crossOrigin: string | null = null;
            naturalWidth = 300;
            naturalHeight = 100;
            set src(value: string) {
                sources.push(value);
                setTimeout(() => (isRefused ? this.onerror?.() : this.onload?.()), 0);
            }
        }
    );
});

afterEach(() => {
    delete host.GeoLeaf;
    document.body.replaceChildren();
    vi.unstubAllGlobals();
});

describe("makeSwatch", () => {
    it("draws a circle at the size the map draws it", async () => {
        const { ctx, swatch } = await drawn({ type: "circle", radius: 8, weight: 2 });
        expect([swatch.width, swatch.height]).toEqual([18, 18]);
        expect(ctx.arc).toHaveBeenCalledWith(27, 27, 24, 0, Math.PI * 2);
    });

    it("holds a very large circle back", async () => {
        expect((await makeSwatch({ type: "circle", radius: 60, weight: 0 })).height).toBe(24);
    });

    it.each([{ type: "marker" }, { type: "unknown" }, {}])("takes %j for a circle", async (s) => {
        expect((await drawn(s)).ctx.arc).toHaveBeenCalled();
    });

    it("draws a line, its width, its dashes and its casing", async () => {
        const { ctx } = await drawn({
            type: "line",
            width: 4,
            dashArray: "6, 2",
            outlineColor: "#fff",
            outlineWidth: 1,
        });
        expect(ctx.setLineDash).toHaveBeenCalledWith([18, 6]);
        expect(ctx.stroke).toHaveBeenCalledTimes(2);
        expect(ctx.lineWidth).toBe(12);
        expect(ctx.arc).not.toHaveBeenCalled();
    });

    it.each([
        ["dashed", [24, 12]],
        ["dotted", [6, 9]],
        ["solid", []],
    ])("draws a %s line", async (style, dashes) => {
        const { ctx } = await drawn({ type: "line", style });
        expect(ctx.setLineDash).toHaveBeenCalledWith(dashes);
    });

    it.each(["polygon", "fill"])("draws a %s as an area", async (type) => {
        const { ctx } = await drawn({ type, fillColor: "#abc", color: "#123" });
        expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 72, 48);
        expect(ctx.strokeRect).toHaveBeenCalled();
    });

    it("rounds an area that is rounded", async () => {
        const { ctx } = await drawn({ type: "polygon", rounded: true, borderColor: "#123" });
        expect(ctx.roundRect).toHaveBeenCalled();
        expect(ctx.strokeRect).not.toHaveBeenCalled();
    });

    it("draws the hatch the host draws", async () => {
        host.GeoLeaf = {
            _UIComponents: {
                renderSymbol: (el: HTMLElement) => {
                    el.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg"><path/></svg>';
                },
            },
        };
        const { ctx } = await drawn({ type: "polygon", hatch: { enabled: true } });
        expect(ctx.drawImage).toHaveBeenCalledTimes(1);
        // The policy of the page refuses `blob:`.
        expect(sources[0]).toMatch(/^data:image\/svg\+xml/);
    });

    it("draws as many stars as it counts", async () => {
        const { ctx } = await drawn({ type: "star", count: 3 });
        expect(vi.mocked(ctx.fillText).mock.calls.map(([t]) => t)).toEqual(["★", "★", "★"]);
    });

    it("draws the profile's icon in its circle, in its colour, with what it is made of", async () => {
        document.body.innerHTML =
            '<svg data-geoleaf-sprite="profile"><symbol id="base"><path/></symbol>' +
            '<symbol id="bus"><use href="#base"/></symbol></svg>';
        const { ctx } = await drawn({ type: "circle", icon: "#bus", iconColor: "#ff0000" });
        const svg = decodeURIComponent(sources[0] ?? "");
        expect(svg).toContain('fill="#ff0000"');
        expect(svg).toContain('id="base"');
        expect(ctx.arc).toHaveBeenCalled();
        expect(ctx.drawImage).toHaveBeenCalledTimes(1);
    });

    it("keeps the circle of an icon the sprite does not carry", async () => {
        const { ctx } = await drawn({ type: "icon", icon: "ghost" });
        expect(ctx.arc).toHaveBeenCalled();
        expect(ctx.drawImage).not.toHaveBeenCalled();
    });

    it("lets no colour of a style write markup", async () => {
        document.body.innerHTML =
            '<svg data-geoleaf-sprite="profile"><symbol id="bus"><path/></symbol></svg>';
        await drawn({ type: "circle", icon: "bus", iconColor: '"><script>x</script>' });
        expect(decodeURIComponent(sources[0] ?? "")).not.toContain("<script>");
    });

    it("writes each value beside its circle, none over another", async () => {
        const circles = [
            { radius: 4, label: "10" },
            { radius: 20, label: "1 000" },
            { radius: 5, label: "20" },
        ];
        const { ctx, swatch } = await drawn({ type: "proportional", circles });
        const calls = vi.mocked(ctx.fillText).mock.calls;
        expect(calls.map(([t]) => t)).toEqual(["1 000", "20", "10"]);
        const [a = 0, b = 0, c = 0] = calls.map(([, , y]) => y);
        expect(b - a).toBeGreaterThanOrEqual(9 * K);
        expect(c - b).toBeGreaterThanOrEqual(9 * K);
        expect(c).toBeLessThanOrEqual(swatch.height * K);
        expect(swatch.isWide).toBe(true);
    });

    it("draws a raster layer's picture whole, within a column", async () => {
        const { ctx, swatch } = await drawn({ type: "image", url: "https://x.test/legend.png" });
        expect([swatch.width, swatch.height]).toEqual([150, 50]);
        expect(ctx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 450, 150);
    });

    it.each([
        { type: "image", url: "https://x.test/none.png" },
        { type: "icon", iconUrl: "https://x.test/none.png" },
        { type: "fill", hatch: { enabled: true } },
    ])("stands a grey box for a picture that does not come: %j", async (symbol) => {
        isRefused = true;
        const { ctx } = await drawn(symbol);
        expect(ctx.fillRect).toHaveBeenCalledTimes(1);
        expect(ctx.drawImage).not.toHaveBeenCalled();
    });
});
