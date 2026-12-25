/**
 * Tests for offscreen-render.ts
 *
 * Covers: captureExtent (happy path, events, mobile DPI bounding),
 * captureViewport, cleanup (map.remove), error paths.
 *
 * maplibre-gl is stubbed on globalThis (matches the UMD runtime pattern).
 * Per-test instance config uses mockReturnValue on the Map constructor spy.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { installMockGeoLeaf, uninstallMockGeoLeaf, makeMockMaplibreMap } from "./setup.js";
import type { EmpriseBbox } from "../types.js";
import { captureExtent, captureViewport, OffscreenSession } from "../offscreen-render.js";
import type { MapViewport } from "../page-format.js";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const BBOX_PARIS: EmpriseBbox = {
    minLng: 2.25,
    minLat: 48.82,
    maxLng: 2.45,
    maxLat: 48.92,
};

let _mockMapCtor: ReturnType<typeof vi.fn>;
let _mockMap: ReturnType<typeof makeMockMaplibreMap>;

type MockMap = ReturnType<typeof makeMockMaplibreMap>;
interface MapOptions {
    container: HTMLElement;
    pixelRatio: number;
    maxCanvasSize?: [number, number];
}

/**
 * Sizes a map's canvas as MapLibre does (`_getClampedPixelRatio`): the container in CSS pixels
 * times the density, the density lowered for BOTH sides when one passes the limit.
 */
function sizeCanvas(map: MockMap, { container, pixelRatio, maxCanvasSize }: MapOptions): void {
    const [width, height] = [container.style.width, container.style.height].map(parseFloat) as [
        number,
        number,
    ];
    const [maxW, maxH] = maxCanvasSize ?? [4096, 4096];
    const ratio = Math.min(pixelRatio, maxW / width, maxH / height);
    const canvas: HTMLCanvasElement = map.getCanvas();
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
}

// Vitest 4: `new maplibregl.Map()` cannot use mockReturnValue (constructor mocks
// must be constructable). These helpers wrap a map into a class that returns it.
const constructing = (map: MockMap) =>
    class {
        constructor(options: MapOptions) {
            if (vi.isMockFunction(map.getCanvas) && options.container) sizeCanvas(map, options);
            return map as object;
        }
    };
const ctorReturns = (mock: ReturnType<typeof vi.fn>, map: MockMap) =>
    mock.mockImplementation(constructing(map));
const ctorReturnsOnce = (mock: ReturnType<typeof vi.fn>, map: MockMap) =>
    mock.mockImplementationOnce(constructing(map));

beforeEach(() => {
    _mockMapCtor = vi.fn();
    vi.stubGlobal("maplibregl", { Map: _mockMapCtor });
    installMockGeoLeaf();
    _mockMap = makeMockMaplibreMap();
    ctorReturns(_mockMapCtor, _mockMap);
});

afterEach(() => {
    uninstallMockGeoLeaf();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// captureExtent — happy path
// ---------------------------------------------------------------------------

describe("captureExtent — happy path", () => {
    // With the relief, the ground near the camera is drawn larger than the scale the bar states.
    it("draws the live style without its terrain, and leaves the live style alone", async () => {
        const live = { version: 8, sources: { dem: {} }, layers: [], terrain: { source: "dem" } };
        const nativeMap = makeMockMaplibreMap();
        nativeMap.getStyle.mockReturnValue(live);
        installMockGeoLeaf({ nativeMap });
        await captureExtent(BBOX_PARIS, { format: "A4" });
        const { style } = _mockMapCtor.mock.calls[0]?.[0] as { style: Record<string, unknown> };
        expect(style).toEqual({ version: 8, sources: { dem: {} }, layers: [] });
        expect(live.terrain).toEqual({ source: "dem" });
    });

    it("returns a CaptureResult with the expected shape", async () => {
        const r = await captureExtent(BBOX_PARIS, { format: "A4" });
        expect(r.canvas).toBeInstanceOf(HTMLCanvasElement);
        expect(typeof r.dataUrl).toBe("string");
        expect(r.widthPx).toBeGreaterThan(0);
        expect(r.heightPx).toBeGreaterThan(0);
        expect(r.scaleDenominator).toBeGreaterThan(0);
    });

    it("calls map.remove() after capture (cleanup)", async () => {
        await captureExtent(BBOX_PARIS, { format: "A4" });
        expect(_mockMap.remove).toHaveBeenCalledOnce();
    });

    it("widthPx > heightPx for landscape", async () => {
        const r = await captureExtent(BBOX_PARIS, { format: "A4", orientation: "landscape" });
        expect(r.widthPx).toBeGreaterThan(r.heightPx);
    });

    it("widthPx < heightPx for portrait", async () => {
        const r = await captureExtent(BBOX_PARIS, { format: "A4", orientation: "portrait" });
        expect(r.widthPx).toBeLessThan(r.heightPx);
    });

    it("A3 produces larger pixel dimensions than A4 at the same DPI", async () => {
        const mA4 = makeMockMaplibreMap();
        const mA3 = makeMockMaplibreMap();
        ctorReturnsOnce(_mockMapCtor, mA4);
        ctorReturnsOnce(_mockMapCtor, mA3);

        const rA4 = await captureExtent(BBOX_PARIS, { format: "A4", orientation: "landscape" });
        const rA3 = await captureExtent(BBOX_PARIS, { format: "A3", orientation: "landscape" });
        expect(rA3.widthPx).toBeGreaterThan(rA4.widthPx);
    });

    it("🛑 frames the box it is given: the same box comes back when it has the zone's shape", async () => {
        const drawn = await captureExtent(BBOX_PARIS, { format: "A4", orientation: "portrait" });
        const again = await captureExtent(drawn.bbox, { format: "A4", orientation: "portrait" });
        expect(again.scaleDenominator / drawn.scaleDenominator).toBeCloseTo(1, 4);
        // The box asked for is held whole, and touches the sheet on its longer side.
        const { bbox } = drawn;
        expect(bbox.minLng).toBeCloseTo(BBOX_PARIS.minLng, 4);
        expect(bbox.minLat).toBeLessThan(BBOX_PARIS.minLat);
        // …at the scale stated: 0.2° of longitude over the 190 mm of the zone.
        const metres = 0.2 * (Math.PI / 180) * 6_378_137 * Math.cos((48.87 * Math.PI) / 180);
        expect(drawn.scaleDenominator / (metres / 0.19)).toBeCloseTo(1, 3);
    });

    it("honours a provided scaleDenominator (locked scale)", async () => {
        const locked = 25_000;
        const r = await captureExtent(BBOX_PARIS, { format: "A4", scaleDenominator: locked });
        expect(r.scaleDenominator).toBe(locked);
    });

    // 🛑 THE OPTION IS NESTED, AND THE FLAT FORM IS REFUSED: MapLibre reads the context
    // attributes from `canvasContextAttributes` and ignores a top-level key without a word.
    // This test used to pin the flat form, so it agreed with an option nothing read.
    it("passes bearing:0, pitch:0 and a preserved drawing buffer to the Map constructor", async () => {
        await captureExtent(BBOX_PARIS, { format: "A4" });
        const opts = _mockMapCtor.mock.calls[0][0];
        expect(opts).toMatchObject({
            bearing: 0,
            pitch: 0,
            canvasContextAttributes: { preserveDrawingBuffer: true },
        });
        expect(opts).not.toHaveProperty("preserveDrawingBuffer");
    });

    // 🛑 THE SHAPE IS MAPLIBRE'S OWN: `_requestManager` holds a `RequestManager`, whose public
    // method is `transformRequest(url, type)`. This fixture used to fabricate
    // `{ _transformRequest }` — a field no MapLibre version writes (4.7.1 to 6.7.0 all name it
    // `_transformRequestFn`) — so the test agreed with a read that never worked.
    function liveManager() {
        return {
            transformRequest: vi.fn((url: string, type?: string) => ({
                url,
                headers: { Authorization: `Bearer live-${type}` },
            })),
        };
    }

    it("🛑 l'instance hors écran demande ses URL au gestionnaire de requêtes VIVANT de la carte", async () => {
        const live = liveManager();
        const mapWithTransform = makeMockMaplibreMap();
        mapWithTransform._requestManager = live;
        installMockGeoLeaf({ nativeMap: mapWithTransform });
        ctorReturns(_mockMapCtor, makeMockMaplibreMap());

        await captureExtent(BBOX_PARIS, { format: "A4" });

        const opts = _mockMapCtor.mock.calls[0][0];
        expect(typeof opts.transformRequest).toBe("function");
        expect(opts.transformRequest("https://api.example.com/tiles/1/2/3.pbf", "Tile")).toEqual({
            url: "https://api.example.com/tiles/1/2/3.pbf",
            headers: { Authorization: "Bearer live-Tile" },
        });
        expect(live.transformRequest).toHaveBeenCalledWith(
            "https://api.example.com/tiles/1/2/3.pbf",
            "Tile"
        );
    });

    it("suit la transformation de la carte AU MOMENT de la requête, pas celle de la copie", async () => {
        const live = liveManager();
        const mapWithTransform = makeMockMaplibreMap();
        mapWithTransform._requestManager = live;
        installMockGeoLeaf({ nativeMap: mapWithTransform });
        ctorReturns(_mockMapCtor, makeMockMaplibreMap());

        await captureExtent(BBOX_PARIS, { format: "A4" });
        // The connector re-installs its transform when the basemap changes.
        live.transformRequest.mockImplementation((url: string) => ({
            url,
            headers: { Authorization: "Bearer rotated" },
        }));

        const opts = _mockMapCtor.mock.calls[0][0];
        expect(opts.transformRequest("https://api.example.com/t.pbf", "Tile").headers).toEqual({
            Authorization: "Bearer rotated",
        });
    });

    it("sans gestionnaire de requêtes, l'instance hors écran n'en reçoit aucun", async () => {
        installMockGeoLeaf({ nativeMap: makeMockMaplibreMap() });
        ctorReturns(_mockMapCtor, makeMockMaplibreMap());

        await captureExtent(BBOX_PARIS, { format: "A4" });

        expect(_mockMapCtor.mock.calls[0][0].transformRequest).toBeUndefined();
    });
});

// ---------------------------------------------------------------------------
// captureExtent — idle timeout
// ---------------------------------------------------------------------------

describe("captureExtent — idle timeout", () => {
    it("rejects when the off-screen map never reaches idle within the timeout", async () => {
        vi.useFakeTimers();
        try {
            // Map that never fires 'idle' (once() registers but doesn't call back)
            const noIdleMap = makeMockMaplibreMap();
            noIdleMap.once = vi.fn(); // overrides the auto-fire mock
            ctorReturns(_mockMapCtor, noIdleMap);

            // Attach .catch() BEFORE firing timers to avoid unhandled-rejection warnings
            let captureError: unknown;
            const handled = captureExtent(BBOX_PARIS, { format: "A4" }).catch((e) => {
                captureError = e;
            });

            // Fire all pending timers synchronously (triggers the idle backstop, whatever its
            // value — deliberately NOT restated here: it moved from 30 s to 90 s on 01/08/2026
            // and this comment would have been the ninth stale copy of that number)
            vi.runAllTimers();
            // Drain the microtask queue so the rejection propagates
            await handled;

            expect(captureError).toBeInstanceOf(Error);
            expect((captureError as Error).message).toMatch(/timed out/);
        } finally {
            vi.useRealTimers();
        }
    });
});

/**
 * A move whose last tiles in flight fail. MapLibre marks such a tile `errored` and fires
 * `error`, without painting again (`tile_manager.ts`); `idle` is only fired at the end of a
 * render (`map.ts`). So the map was loaded, no `idle` came, and the composition waited for the
 * backstop: measured in the full E2E run, the print preview never appeared within 240 s while
 * the basemap's tiles were answered 504.
 */
describe("captureExtent — the last tiles fail", () => {
    it("asks for a repaint, and settles on the idle that follows it", async () => {
        const idle: Array<() => void> = [];
        const on: Record<string, Array<() => void>> = {};
        const map = makeMockMaplibreMap();
        map.once = vi.fn((type: string, cb: () => void) => {
            if (type === "idle") idle.push(cb);
            return map;
        });
        map.on = vi.fn((type: string, cb: () => void) => {
            (on[type] ??= []).push(cb);
            return map;
        });
        map.off = vi.fn((type: string, cb: () => void) => {
            on[type] = (on[type] ?? []).filter((f) => f !== cb);
            return map;
        });
        // A render on a loaded map ends with `idle`.
        map.triggerRepaint = vi.fn(() => {
            for (const cb of idle.splice(0)) cb();
        });
        ctorReturns(_mockMapCtor, map);

        const capture = captureExtent(BBOX_PARIS, { format: "A4" });
        await new Promise((r) => setTimeout(r, 0));
        // The last tile fails: the map is loaded now, and says so only through `error`.
        for (const cb of [...(on.error ?? [])]) cb();
        const outcome = await Promise.race([
            capture.then(() => "settled"),
            new Promise((r) => setTimeout(() => r("still waiting"), 50)),
        ]);
        expect(outcome).toBe("settled");
        expect(map.triggerRepaint).toHaveBeenCalledOnce();
        // Nothing left listening once settled.
        expect(on.error ?? []).toEqual([]);
    });

    it("an error while tiles are still in flight asks for nothing", async () => {
        const on: Record<string, Array<() => void>> = {};
        const map = makeMockMaplibreMap({ idleError: new Error("never idle") });
        map.on = vi.fn((type: string, cb: () => void) => {
            (on[type] ??= []).push(cb);
            return map;
        });
        map.loaded = vi.fn(() => false);
        ctorReturns(_mockMapCtor, map);

        void captureExtent(BBOX_PARIS, { format: "A4" }).catch(() => undefined);
        await new Promise((r) => setTimeout(r, 0));
        for (const cb of [...(on.error ?? [])]) cb();
        expect(map.triggerRepaint).not.toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------------------
// captureExtent — events
// ---------------------------------------------------------------------------

describe("captureExtent — print:render events", () => {
    it("emits geoleaf:print:render:start before geoleaf:print:render:end", async () => {
        const fired: string[] = [];
        const onStart = () => fired.push("start");
        const onEnd = () => fired.push("end");
        document.addEventListener("geoleaf:print:render:start", onStart);
        document.addEventListener("geoleaf:print:render:end", onEnd);

        await captureExtent(BBOX_PARIS, { format: "A4" });

        document.removeEventListener("geoleaf:print:render:start", onStart);
        document.removeEventListener("geoleaf:print:render:end", onEnd);

        expect(fired).toContain("start");
        expect(fired).toContain("end");
        expect(fired.indexOf("start")).toBeLessThan(fired.indexOf("end"));
    });

    it("emits geoleaf:print:render:end even when capture throws", async () => {
        // Force getStyle to throw so captureExtent rejects
        const badMap = makeMockMaplibreMap();
        badMap.getStyle = vi.fn(() => {
            throw new Error("style unavailable");
        });
        installMockGeoLeaf({ nativeMap: badMap });

        const endFired: number[] = [];
        const listener = () => endFired.push(1);
        document.addEventListener("geoleaf:print:render:end", listener);

        await expect(captureExtent(BBOX_PARIS, {})).rejects.toThrow("style unavailable");

        document.removeEventListener("geoleaf:print:render:end", listener);
        expect(endFired.length).toBeGreaterThan(0);
    });
});

// ---------------------------------------------------------------------------
// captureExtent — mobile DPI bounding
// ---------------------------------------------------------------------------

describe("captureExtent — mobile DPI bounding", () => {
    it("reduces canvas area below maxCanvasPxMobile on a mobile UA", async () => {
        installMockGeoLeaf({ printConfig: { maxCanvasPxMobile: 1_000_000 } });

        // Stubbed, never redefined on the object: the property lives on the prototype, and what
        // was put over it stayed for every test after this one.
        const userAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0) Mobile";
        vi.stubGlobal("navigator", { userAgent, maxTouchPoints: 5 });

        const r = await captureExtent(BBOX_PARIS, {
            format: "A4",
            orientation: "landscape",
            dpi: 300,
        });

        expect(r.widthPx * r.heightPx).toBeLessThanOrEqual(1_000_000);
        expect(r.widthPx / r.heightPx).toBeCloseTo(277 / 190, 2);
    });

    it("takes an iPad for what it is: it announces a Mac, with a touch screen", async () => {
        const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
        installMockGeoLeaf({ printConfig: { maxCanvasPxMobile: 1_000_000 } });
        const area = async (maxTouchPoints: number) => {
            vi.stubGlobal("navigator", { userAgent: mac, maxTouchPoints });
            const r = await captureExtent(BBOX_PARIS, { format: "A4", dpi: 300 });
            return r.widthPx * r.heightPx;
        };
        expect(await area(5)).toBeLessThanOrEqual(1_000_000);
        expect(await area(0)).toBeGreaterThan(1_000_000);
    });
});

// ---------------------------------------------------------------------------
// captureViewport
// ---------------------------------------------------------------------------

describe("captureViewport", () => {
    it("returns a valid CaptureResult (delegates to captureExtent)", async () => {
        const r = await captureViewport({ format: "A4" });
        expect(r.widthPx).toBeGreaterThan(0);
        expect(r.scaleDenominator).toBeGreaterThan(0);
    });

    it("calls map.remove() (cleanup)", async () => {
        await captureViewport({ format: "A4" });
        expect(_mockMap.remove).toHaveBeenCalledOnce();
    });

    // 🛑 On a tilted view the bounds reach the horizon: the middle of their degrees is far beyond
    // what the screen shows, and the sheet was drawn there.
    it("is centred on what the screen is centred on, whatever the bounds say", async () => {
        const live = makeMockMaplibreMap();
        live.getCenter = vi.fn(() => ({ lng: 2.35, lat: 48.85 })) as never;
        const far = {
            getWest: () => 0,
            getEast: () => 5,
            getSouth: () => 48.8,
            getNorth: () => 53,
        };
        live.getBounds = vi.fn(() => far) as never;
        installMockGeoLeaf({ nativeMap: live });
        const { bbox } = await captureViewport({ format: "A4", orientation: "landscape" });
        expect((bbox.minLng + bbox.maxLng) / 2).toBeCloseTo(2.35, 6);
        expect(bbox.minLat).toBeLessThan(48.85);
        expect(bbox.maxLat).toBeGreaterThan(48.85);
    });

    // The bounds of a tilted view reach the horizon: taller than wide on a wide screen.
    it("🛑 turns the page as the screen is, not as the bounds are", async () => {
        const live = makeMockMaplibreMap();
        const deep = { getWest: () => 2, getEast: () => 3, getSouth: () => 48, getNorth: () => 53 };
        live.getBounds = vi.fn(() => deep) as never;
        const container = document.createElement("div");
        let [width, height] = [1440, 900];
        Object.defineProperty(container, "clientWidth", { get: () => width });
        Object.defineProperty(container, "clientHeight", { get: () => height });
        live.getContainer = vi.fn(() => container) as never;
        installMockGeoLeaf({ nativeMap: live });
        const wide = await captureViewport({ format: "A4" });
        expect(wide.widthPx).toBeGreaterThan(wide.heightPx);
        [width, height] = [390, 844];
        const tall = await captureViewport({ format: "A4" });
        expect(tall.widthPx).toBeLessThan(tall.heightPx);
        const asked = await captureViewport({ format: "A4", orientation: "landscape" });
        expect(asked.widthPx).toBeGreaterThan(asked.heightPx);
    });

    it("throws when nativeMap is unavailable", async () => {
        uninstallMockGeoLeaf();
        await expect(captureViewport()).rejects.toThrow("map not initialised");
    });
});

// ---------------------------------------------------------------------------
// Error paths
// ---------------------------------------------------------------------------

describe("captureExtent — error paths", () => {
    it("throws when nativeMap is unavailable", async () => {
        uninstallMockGeoLeaf();
        await expect(captureExtent(BBOX_PARIS, {})).rejects.toThrow("map not initialised");
    });

    it("calls map.remove() even when getCanvas throws (cleanup)", async () => {
        // Simulate an error inside the try block to verify the finally runs.
        const canvas = _mockMap.getCanvas();
        let reads = 0;
        _mockMap.getCanvas = vi.fn(() => {
            if (reads++ === 0) return canvas; // the size, read at construction
            throw new Error("getCanvas failed");
        });

        await expect(captureExtent(BBOX_PARIS, { format: "A4" })).rejects.toThrow(
            "getCanvas failed"
        );
        expect(_mockMap.remove).toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------------------
// The sheet is the screen, drawn at the density of paper
// ---------------------------------------------------------------------------

describe("the off-screen map — size, density, limits", () => {
    const optionsOf = (call = 0): MapOptions & Record<string, unknown> =>
        _mockMapCtor.mock.calls[call]?.[0];

    /** A live map whose graphics card draws canvases `side` pixels long. */
    function liveMapWithLimit(side: number) {
        const gl = {
            MAX_TEXTURE_SIZE: 1,
            MAX_RENDERBUFFER_SIZE: 2,
            MAX_VIEWPORT_DIMS: 3,
            getParameter: (name: number) => (name === 3 ? new Int32Array([side, side]) : side),
        };
        const live = makeMockMaplibreMap();
        live.getCanvas().getContext = vi.fn((kind: string) => (kind === "webgl2" ? gl : null));
        installMockGeoLeaf({ nativeMap: live });
        return live;
    }

    // Every pixel size of a style — radius, stroke, icon, halo, text, by expression or not — is
    // drawn times `pixelRatio`. In a container of print pixels at density 1, all of them came out
    // 300/96 times smaller on paper than on screen.
    it("measures the container in CSS pixels, and asks the resolution of the density", async () => {
        await captureExtent(BBOX_PARIS, { format: "A4", orientation: "portrait", dpi: 300 });
        const { container, pixelRatio } = optionsOf();
        // 190 × 277 mm: the A4 page without its margins.
        expect(container.style.width).toBe(`${Math.ceil((190 / 25.4) * 96)}px`);
        expect(container.style.height).toBe(`${Math.ceil((277 / 25.4) * 96)}px`);
        expect(pixelRatio).toBe(300 / 96);
    });

    it("has the zoom of the screen at the same scale, whatever the resolution", async () => {
        const at = (dpi: number) =>
            captureExtent(BBOX_PARIS, { format: "A4", scaleDenominator: 25_000, dpi });
        await at(300);
        await at(96);
        // 1:25 000 at 96 dpi: 6.6146 m to the pixel, 78271.517 × cos(lat) at zoom 0.
        const atZoom0 = 78271.51696 * Math.cos((48.87 * Math.PI) / 180);
        expect(optionsOf(0).zoom).toBeCloseTo(Math.log2(atZoom0 / ((25_000 * 0.0254) / 96)), 8);
        expect(optionsOf(1).zoom).toBe(optionsOf(0).zoom);
    });

    it("hands the style over as it is: no size is rewritten", async () => {
        const layers = [
            { id: "labels", type: "symbol", layout: { "text-size": 12 } },
            { id: "spots", type: "circle", paint: { "circle-radius": ["get", "r"] } },
        ];
        const live = makeMockMaplibreMap();
        live.getStyle.mockReturnValue({ version: 8, sources: {}, layers });
        installMockGeoLeaf({ nativeMap: live });
        _mockMap.setLayoutProperty = vi.fn();
        await captureExtent(BBOX_PARIS, { format: "A4" });
        expect(optionsOf().style).toEqual({ version: 8, sources: {}, layers });
        expect(_mockMap.setLayoutProperty).not.toHaveBeenCalled();
    });

    // A raster tile has the resolution of a screen: the density alone left a photograph blurred.
    it("asks a raster basemap one level finer, and nothing else", async () => {
        const live = makeMockMaplibreMap();
        const sources = {
            photo: { type: "raster", tiles: ["https://x.test/{z}/{x}/{y}.jpg"], tileSize: 256 },
            wide: { type: "raster", tiles: ["https://y.test/{z}/{x}/{y}.jpg"] },
            relief: {
                type: "raster-dem",
                tiles: ["https://z.test/{z}/{x}/{y}.png"],
                tileSize: 256,
            },
            roads: { type: "vector", url: "https://w.test/tiles.json" },
        };
        const before = structuredClone(sources);
        live.getStyle.mockReturnValue({ version: 8, sources, layers: [] });
        installMockGeoLeaf({ nativeMap: live });
        await captureExtent(BBOX_PARIS, { format: "A4" });
        expect(optionsOf().style).toEqual({
            version: 8,
            sources: {
                ...before,
                photo: { ...before.photo, tileSize: 128 },
                wide: { ...before.wide, tileSize: 256 },
            },
            layers: [],
        });
        expect(sources).toEqual(before);
    });

    // MapLibre holds a canvas under 4 096 px unless told otherwise; an A3 at 300 dpi is 4 724.
    it("draws an A3 at full resolution when the graphics card holds it", async () => {
        liveMapWithLimit(16_384);
        const r = await captureExtent(BBOX_PARIS, { format: "A3", orientation: "landscape" });
        expect(r.canvas.width).toBe(Math.round((400 / 25.4) * 300));
        expect(r.canvas.height).toBe(Math.round((277 / 25.4) * 300));
    });

    it("🛑 loses resolution and never its proportions when the card does not", async () => {
        liveMapWithLimit(2048);
        const r = await captureExtent(BBOX_PARIS, { format: "A3", orientation: "landscape" });
        expect(r.canvas.width).toBeLessThanOrEqual(2048);
        expect(r.canvas.width / r.canvas.height).toBeCloseTo(400 / 277, 2);
        expect([r.widthPx, r.heightPx]).toEqual([r.canvas.width, r.canvas.height]);
    });

    it("cuts the fraction of a pixel the container adds, evenly", async () => {
        const r = await captureExtent(BBOX_PARIS, { format: "A4", orientation: "portrait" });
        const { drawImage } = r.canvas.getContext("2d")!;
        const [src, sx, sy, sw, sh, dx, dy, dw, dh] = vi.mocked(drawImage).mock
            .calls[0] as unknown as [HTMLCanvasElement, ...number[]];
        expect([sw, sh]).toEqual([dw, dh]);
        expect([dx, dy]).toEqual([0, 0]);
        expect(sx).toBe(Math.round((src.width - (sw ?? 0)) / 2));
        expect(sy).toBe(Math.round((src.height - (sh ?? 0)) / 2));
    });

    // `getStyle()` does not carry the images added at run time: the markers' icons and the
    // hatches were missing from every sheet.
    describe("lends the sheet the images the live map received at run time", () => {
        /** Prints a map that holds the image `bus`; what the sheet's map asks for is lent. */
        async function print(): Promise<void> {
            const live = makeMockMaplibreMap();
            const data = { width: 2, height: 1, data: new Uint8ClampedArray(8).fill(7) };
            live.getImage = vi.fn((id: string) =>
                id === "bus" ? { data, pixelRatio: 2, sdf: true } : undefined
            );
            installMockGeoLeaf({ nativeMap: live });
            _mockMap.hasImage = vi.fn(() => false);
            _mockMap.addImage = vi.fn();
            await captureExtent(BBOX_PARIS, { format: "A4" });
        }
        function expectLent(): void {
            expect(_mockMap.addImage).toHaveBeenCalledExactlyOnceWith(
                "bus",
                { width: 2, height: 1, data: new Uint8Array(8).fill(7) },
                { pixelRatio: 2, sdf: true }
            );
        }
        const listenerOf = (type: string) =>
            _mockMap.on.mock.calls.find(([t]: [string]) => t === type)?.[1];

        // An image added by the event's listener does not serve the tile that asked for it.
        it("through MapLibre's resolver", async () => {
            _mockMap.setMissingStyleImageResolver = vi.fn();
            await print();
            const resolve = _mockMap.setMissingStyleImageResolver.mock.calls[0]?.[0];
            resolve("bus");
            resolve("unknown");
            expectLent();
            expect(listenerOf("styleimagemissing")).toBeUndefined();
        });

        it("through the event, for a MapLibre that has no resolver", async () => {
            await print();
            const missing = listenerOf("styleimagemissing") as (e: { id: string }) => void;
            missing({ id: "bus" });
            missing({ id: "unknown" });
            expectLent();
        });
    });

    it("says at once that the device took the drawing context back", async () => {
        const map = makeMockMaplibreMap({ idleError: new Error("never idle") });
        map.on = vi.fn((type: string, cb: () => void) => {
            if (type === "webglcontextlost") setTimeout(cb, 0);
            return map;
        });
        ctorReturns(_mockMapCtor, map);
        await expect(captureExtent(BBOX_PARIS, { format: "A4" })).rejects.toThrow(/lost/);
        expect(map.remove).toHaveBeenCalledOnce();
    });
});

// ---------------------------------------------------------------------------
// OffscreenSession
// ---------------------------------------------------------------------------

describe("OffscreenSession", () => {
    const VIEW: MapViewport = {
        widthMm: 190,
        heightMm: 277,
        dpi: 300,
        center: [2.35, 48.875],
        zoom: 12,
    };
    const WIDE: MapViewport = { ...VIEW, widthMm: 277, heightMm: 190, zoom: 11 };
    let session: OffscreenSession;
    let fired: string[];
    const onStart = () => fired.push("start");
    const onEnd = () => fired.push("end");

    beforeEach(() => {
        fired = [];
        document.addEventListener("geoleaf:print:render:start", onStart);
        document.addEventListener("geoleaf:print:render:end", onEnd);
        _mockMap.resize = vi.fn();
        _mockMap.jumpTo = vi.fn();
        _mockMap.setPixelRatio = vi.fn();
        session = new OffscreenSession(makeMockMaplibreMap(), VIEW);
    });

    afterEach(() => {
        session.destroy();
        document.removeEventListener("geoleaf:print:render:start", onStart);
        document.removeEventListener("geoleaf:print:render:end", onEnd);
    });

    it("waitReady emits geoleaf:print:render:start then geoleaf:print:render:end", async () => {
        await session.waitReady();
        expect(fired).toEqual(["start", "end"]);
    });

    it("getCanvas returns the printed map, and throws before it is ready", async () => {
        expect(() => session.getCanvas()).toThrow("map not ready");
        await session.waitReady();
        expect(session.getCanvas().width).toBe(Math.round((190 / 25.4) * 300));
    });

    it("resize gives the map the new size, density and camera, between its events", async () => {
        await session.waitReady();
        fired = [];
        await session.resize({ ...WIDE, dpi: 192 });
        const { container } = _mockMapCtor.mock.calls[0]?.[0] as MapOptions;
        expect(container.style.width).toBe(`${Math.ceil((277 / 25.4) * 96)}px`);
        expect(_mockMap.setPixelRatio).toHaveBeenCalledWith(2);
        expect(_mockMap.resize).toHaveBeenCalled();
        expect(_mockMap.jumpTo).toHaveBeenCalledWith(
            expect.objectContaining({ center: [2.35, 48.875], zoom: 11, pitch: 0 })
        );
        expect(fired).toEqual(["start", "end"]);
    });

    it("destroy removes the map and its container; the session is then inert", async () => {
        await session.waitReady();
        const { container } = _mockMapCtor.mock.calls[0]?.[0] as MapOptions;
        session.destroy();
        expect(_mockMap.remove).toHaveBeenCalled();
        expect(container.isConnected).toBe(false);
        expect(() => session.getCanvas()).toThrow("map not ready");
        fired = [];
        await expect(session.resize(WIDE)).resolves.toBeUndefined();
        expect(fired).toEqual([]);
    });
});
