/**
 * Config-contract Phase C / C1 — B2 features family: mapOptions.preserveDrawingBuffer.
 *
 * Verifies the consumer end of the chain (maplibre-adapter.ts): a truthy
 * MapInitOptions.preserveDrawingBuffer makes the adapter construct the MapLibre
 * map with `preserveDrawingBuffer: true` (needed for canvas capture/print). The
 * upstream mapping is map/facade.ts (`=== true ? true : undefined`).
 *
 * Consumer: src/adapters/maplibre/maplibre-adapter.ts. Inventory B2.
 * (MapLibre GL mock pattern mirrors __tests__/adapters/maplibre-adapter.test.ts.)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../../src/kernel/events/event-bus.js", () => ({
    dispatchGeoLeafEvent: vi.fn(),
}));

import { MaplibreAdapter } from "../../src/adapters/maplibre/maplibre-adapter.js";
import type { MapInitOptions } from "../../src/contracts/map-adapter.types.js";

/** The options the adapter hands to `new maplibregl.Map(...)`, as far as these tests read them. */
type EngineMapOptions = { canvasContextAttributes?: unknown };

const G = globalThis as { maplibregl?: { Map: unknown } };

describe("config B2 — mapOptions.preserveDrawingBuffer (maplibre-adapter)", () => {
    let captured: EngineMapOptions | null;
    let mockMapInstance: object;

    beforeEach(() => {
        captured = null;
        mockMapInstance = {
            on: vi.fn(),
            off: vi.fn(),
            once: vi.fn(),
            remove: vi.fn(),
            getCenter: vi.fn().mockReturnValue({ lat: 45, lng: -73 }),
            getZoom: vi.fn().mockReturnValue(10),
            getBounds: vi.fn().mockReturnValue({
                getSouthWest: () => ({ lat: 44, lng: -74 }),
                getNorthEast: () => ({ lat: 46, lng: -72 }),
            }),
            jumpTo: vi.fn(),
            easeTo: vi.fn(),
            flyTo: vi.fn(),
            fitBounds: vi.fn(),
            getContainer: vi.fn().mockReturnValue(document.createElement("div")),
            getCanvas: vi.fn().mockReturnValue({ style: { cursor: "" } }),
            project: vi.fn().mockReturnValue({ x: 100, y: 200 }),
            unproject: vi.fn().mockReturnValue({ lat: 45, lng: -73 }),
            resize: vi.fn(),
            addControl: vi.fn(),
            removeControl: vi.fn(),
            addSource: vi.fn(),
            addLayer: vi.fn(),
            getLayer: vi.fn(() => null),
        };
        G.maplibregl = {
            Map: vi.fn(
                class {
                    constructor(opts: EngineMapOptions) {
                        captured = opts;
                        return mockMapInstance;
                    }
                }
            ),
        };
    });

    afterEach(() => {
        delete G.maplibregl;
    });

    function init(mapInitOptions: Partial<MapInitOptions>): EngineMapOptions {
        const adapter = new MaplibreAdapter();
        adapter.init({
            container: "map",
            center: { lat: 45, lng: -73 },
            zoom: 10,
            ...mapInitOptions,
        });
        return captured as EngineMapOptions;
    }

    // 🛑 MAPLIBRE READS IT UNDER `canvasContextAttributes`, AND NOWHERE ELSE. The adapter passed
    // `preserveDrawingBuffer` at the top level of the constructor's options, where the engine
    // ignores it without a word — the option went in by a spread, which no excess-property
    // check sees. Measured in a browser: asked for, the WebGL context was created without it.
    it("preserveDrawingBuffer:true → MapLibre map built with canvasContextAttributes.preserveDrawingBuffer", () => {
        const built = init({ preserveDrawingBuffer: true });
        expect(built.canvasContextAttributes).toEqual({ preserveDrawingBuffer: true });
        expect("preserveDrawingBuffer" in built).toBe(false);
    });

    it("preserveDrawingBuffer:false → option omitted (MapLibre default)", () => {
        expect(init({ preserveDrawingBuffer: false }).canvasContextAttributes).toBeUndefined();
    });

    it("preserveDrawingBuffer absent → option omitted", () => {
        expect(init({}).canvasContextAttributes).toBeUndefined();
    });
});
