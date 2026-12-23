/**
 * Config-contract Phase C / C1 — B1 root family: profile.json `map.*`.
 *
 * Per-value verification of every map.* parameter through the real
 * CoreMapModule resolution, observed at the GeoLeaf.init() seam (mapOptions,
 * center, zoom) and the map.fitBounds() call (padding). Source of truth:
 * profiles/_reference.
 *
 * Consumer: packages/core/src/app/boot-modules/core-map.module.ts. See inventory B1.
 */

import { vi, describe, it, expect, beforeEach } from "vitest";
import {
    makeFakeMap,
    populateInitGeoLeaf,
    stubPerformance,
    REFERENCE_PROFILE,
} from "./_helpers/config-harness.js";
import type { FakeMap, PopulatedInitGeoLeaf } from "./_helpers/config-harness.js";

// ─── vi.hoisted : mocks available before static imports (init.ts captures _g) ─
const mocks = vi.hoisted(() => {
    const AppLog = { log: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn() };
    const GeoLeaf = {
        _app: { AppLog, checkPlugins: vi.fn(), showNotification: vi.fn().mockReturnValue(true) },
    };
    return {
        GeoLeaf,
        // padBounds is mocked: it returns an identifiable object so we can assert
        // maxBounds === padBounds(profileBounds, boundsMargin) by reference.
        padBounds: vi.fn((bounds, margin) => ({ __padded: true, margin, src: bounds })),
        initBasemaps: vi.fn(),
        // ⚠️ An `initPOI: vi.fn()` lived here and the `vi.mock("init-features.js")`
        // factory below DECLARED it as a module export. `init-features.ts`
        // only exports `initBasemaps`, `initGeoJSON` and `initUIPanels` — the
        // POI subsystem is long dissolved. The double attested a nonexistent
        // export, and nothing asserted it.
        initGeoJSON: vi.fn(),
        initUIPanels: vi.fn(),
        initI18n: vi.fn(),
    };
});

vi.mock("../../src/utils/general/geoleaf-global.js", () => ({
    ensureGeoLeaf: () => mocks.GeoLeaf,
    getGeoLeaf: () => mocks.GeoLeaf,
}));
vi.mock("../../src/app/init-features.js", () => ({
    initBasemaps: mocks.initBasemaps,
    initGeoJSON: mocks.initGeoJSON,
    initUIPanels: mocks.initUIPanels,
}));
vi.mock("../../src/kernel/map/map-container.js", () => ({
    padBounds: mocks.padBounds,
}));
vi.mock("../../src/utils/i18n/i18n.js", () => ({
    initI18n: mocks.initI18n,
    getLabel: vi.fn((key) => key),
}));
vi.mock("../../src/utils/performance/runtime-metrics.js", () => ({}));

// Logic migrated from initApp() → CoreMapModule.init()
import { CoreMapModule } from "../../src/app/boot-modules/core-map.module.ts";
import { SignalledBootFailure } from "../../src/app/boot-failure.ts";

// Typed view: the stubs `populateInitGeoLeaf` writes appear on the namespace once it ran.
const GeoLeaf = mocks.GeoLeaf as typeof mocks.GeoLeaf & Partial<PopulatedInitGeoLeaf>;

/** Return `v`, throwing when it is absent — as the property read that follows did in JS. */
function present<T>(v: T | null | undefined): T {
    if (v === undefined || v === null) throw new TypeError("expected a value, got " + String(v));
    return v;
}
const BOUNDS = [
    [43, 1],
    [44, 2],
];

describe("config B1 — profile.json map.* (CoreMapModule seam)", () => {
    let fakeMap: FakeMap;

    beforeEach(() => {
        vi.clearAllMocks();
        Object.keys(GeoLeaf).forEach((k) => {
            if (k !== "_app") delete (GeoLeaf as Record<string, unknown>)[k];
        });
        fakeMap = makeFakeMap();
        document.body.innerHTML = "";
        const loader = document.createElement("div");
        loader.id = "gl-loader";
        document.body.appendChild(loader);
        stubPerformance();
    });

    /** Run CoreMapModule.init() with the given map config; return the captured init/fitBounds args. */
    function run(mapCfg: Record<string, unknown>, root: Record<string, unknown> = {}) {
        populateInitGeoLeaf(GeoLeaf, fakeMap);
        new CoreMapModule().init(null as never, { map: mapCfg, ui: {}, ...root } as never);
        const initArg = present(GeoLeaf.init).mock.calls[0]?.[0];
        const fitBoundsCall = fakeMap.fitBounds.mock.calls[0];
        return { initArg, fitBoundsCall };
    }

    // ── zoom resolution: initialMaxZoom → maxZoom → 12 (ANO-019, live alias) ──
    describe("zoom = initialMaxZoom || maxZoom || 12 [ANO-019]", () => {
        it("initialMaxZoom alone drives the initial zoom", async () => {
            const { initArg } = await run({ bounds: BOUNDS, initialMaxZoom: 9 });
            expect(initArg.map.zoom).toBe(9);
        });

        it("falls back to maxZoom when initialMaxZoom is absent", async () => {
            const { initArg } = await run({ bounds: BOUNDS, maxZoom: 15 });
            expect(initArg.map.zoom).toBe(15);
        });

        it("falls back to 12 when neither is set", async () => {
            const { initArg } = await run({ bounds: BOUNDS });
            expect(initArg.map.zoom).toBe(12);
        });

        it("initialMaxZoom wins over maxZoom for the initial zoom (|| precedence)", async () => {
            const { initArg } = await run({ bounds: BOUNDS, initialMaxZoom: 9, maxZoom: 18 });
            expect(initArg.map.zoom).toBe(9);
            // maxZoom still flows to mapOptions.maxZoom independently (see below)
            expect(initArg.map.mapOptions.maxZoom).toBe(18);
        });
    });

    // ── maxZoom / minZoom passthrough into mapOptions ────────────────────────
    describe("maxZoom / minZoom → mapOptions", () => {
        it("numeric maxZoom sets mapOptions.maxZoom", async () => {
            const { initArg } = await run({ bounds: BOUNDS, initialMaxZoom: 10, maxZoom: 17 });
            expect(initArg.map.mapOptions.maxZoom).toBe(17);
        });

        it("no maxZoom → mapOptions.maxZoom undefined", async () => {
            const { initArg } = await run({ bounds: BOUNDS, initialMaxZoom: 10 });
            expect(initArg.map.mapOptions.maxZoom).toBeUndefined();
        });

        it("numeric minZoom (no positionFixed) sets mapOptions.minZoom", async () => {
            const { initArg } = await run({ bounds: BOUNDS, initialMaxZoom: 10, minZoom: 5 });
            expect(initArg.map.mapOptions.minZoom).toBe(5);
        });
    });

    // ── root `mapOptions` (config/core/features.json, merged at the profile root) ──
    //
    // 🛑 DECLARED, VALIDATED, LISTED AS CONSUMED — AND READ BY NOBODY AT BOOT. The option was
    // built from the `map` block alone, so `GeoLeaf.init()` received `mapOptions: {}` whatever
    // the profile said. Measured in a browser on both shipped variants: declared `true`, the
    // WebGL context created with `false`.
    describe("root mapOptions.preserveDrawingBuffer → mapOptions", () => {
        it("🛑 a profile declaring it reaches GeoLeaf.init()", async () => {
            const { initArg } = await run(
                { bounds: BOUNDS, initialMaxZoom: 10 },
                { mapOptions: { preserveDrawingBuffer: true } }
            );
            expect(initArg.map.mapOptions.preserveDrawingBuffer).toBe(true);
        });

        it("absent, or anything but `true`, sets nothing", async () => {
            for (const root of [
                {},
                { mapOptions: {} },
                { mapOptions: { preserveDrawingBuffer: 1 } },
            ]) {
                GeoLeaf.init?.mockClear?.();
                const { initArg } = await run({ bounds: BOUNDS, initialMaxZoom: 10 }, root);
                expect("preserveDrawingBuffer" in initArg.map.mapOptions).toBe(false);
            }
        });

        // The schema's list is closed, and so is this one: an engine option nobody vetted does
        // not reach the constructor because a profile spelled it.
        it("no other key is forwarded", async () => {
            const { initArg } = await run(
                { bounds: BOUNDS, initialMaxZoom: 10 },
                { mapOptions: { preserveDrawingBuffer: true, antialias: true } }
            );
            expect("antialias" in initArg.map.mapOptions).toBe(false);
        });
    });

    // ── padding: array [x,y] → {top:y,bottom:y,left:x,right:x} | object passthrough ──
    describe("padding (array vs object) → fitBounds", () => {
        it("array [x,y] maps to {top:y,bottom:y,left:x,right:x}", async () => {
            const { fitBoundsCall } = await run({
                bounds: BOUNDS,
                initialMaxZoom: 10,
                padding: [40, 60],
            });
            expect(present(fitBoundsCall)[1].padding).toEqual({
                top: 60,
                bottom: 60,
                left: 40,
                right: 40,
            });
        });

        it("object form passes through unchanged", async () => {
            const padding = { top: 10, right: 20, bottom: 30, left: 40 };
            const { fitBoundsCall } = await run({ bounds: BOUNDS, initialMaxZoom: 10, padding });
            expect(present(fitBoundsCall)[1].padding).toEqual(padding);
        });

        it("absent padding defaults to [50,50] → 50 on all sides", async () => {
            const { fitBoundsCall } = await run({ bounds: BOUNDS, initialMaxZoom: 10 });
            expect(present(fitBoundsCall)[1].padding).toEqual({
                top: 50,
                bottom: 50,
                left: 50,
                right: 50,
            });
        });
    });

    // ── positionFixed + boundsMargin → maxBounds + minZoom default 3 ─────────
    describe("positionFixed + boundsMargin → mapOptions.maxBounds", () => {
        it("positionFixed sets maxBounds = padBounds(profileBounds, boundsMargin)", async () => {
            const { initArg } = await run({
                bounds: BOUNDS,
                initialMaxZoom: 10,
                positionFixed: true,
                boundsMargin: 0.5,
            });
            expect(mocks.padBounds).toHaveBeenCalledWith(
                { south: 43, west: 1, north: 44, east: 2 },
                0.5
            );
            expect(initArg.map.mapOptions.maxBounds).toBe(
                present(mocks.padBounds.mock.results[0]).value
            );
        });

        it("boundsMargin defaults to 0.3 when not a number", async () => {
            await run({ bounds: BOUNDS, initialMaxZoom: 10, positionFixed: true });
            expect(mocks.padBounds).toHaveBeenCalledWith(expect.any(Object), 0.3);
        });

        it("positionFixed minZoom defaults to 3 (or explicit minZoom)", async () => {
            const def = await run({ bounds: BOUNDS, initialMaxZoom: 10, positionFixed: true });
            expect(def.initArg.map.mapOptions.minZoom).toBe(3);
            const explicit = await run({
                bounds: BOUNDS,
                initialMaxZoom: 10,
                positionFixed: true,
                minZoom: 4,
            });
            expect(explicit.initArg.map.mapOptions.minZoom).toBe(4);
        });

        it("no positionFixed → no maxBounds", async () => {
            const { initArg } = await run({ bounds: BOUNDS, initialMaxZoom: 10 });
            expect(initArg.map.mapOptions.maxBounds).toBeUndefined();
            expect(mocks.padBounds).not.toHaveBeenCalled();
        });
    });

    // ── bounds vs center+zoom positioning mode ───────────────────────────────
    describe("positioning mode (bounds vs center+zoom)", () => {
        it("bounds → center is the bounds midpoint and fitBounds is called", async () => {
            const { initArg, fitBoundsCall } = await run({ bounds: BOUNDS, initialMaxZoom: 10 });
            expect(initArg.map.center).toEqual([43.5, 1.5]);
            expect(fitBoundsCall).toBeTruthy();
        });

        it("center+zoom (no bounds) → center/zoom from config, no fitBounds", async () => {
            const { initArg } = await run({ center: [20, 10], zoom: 4 });
            expect(initArg.map.center).toEqual([20, 10]);
            expect(initArg.map.zoom).toBe(4);
            expect(fakeMap.fitBounds).not.toHaveBeenCalled();
        });

        it("neither bounds nor center+zoom → no GeoLeaf.init, SignalledBootFailure thrown", () => {
            populateInitGeoLeaf(GeoLeaf, fakeMap);
            // The failure is signalled, then thrown: the registry skips what depends on the map.
            expect(() =>
                new CoreMapModule().init(null as never, { map: {}, ui: {} } as never)
            ).toThrow(SignalledBootFailure);
            expect(GeoLeaf.init).not.toHaveBeenCalled();
            expect(GeoLeaf._app.AppLog.error).toHaveBeenCalledWith(
                expect.stringContaining("bounds")
            );
        });
    });

    // ── reference fixture exercises every map.* key at once ──────────────────
    it("reference fixture profile.json map.* resolves end-to-end", async () => {
        const { initArg, fitBoundsCall } = await run(REFERENCE_PROFILE.map);
        // initialMaxZoom (10) wins for initial zoom; maxZoom (18) → mapOptions.maxZoom
        expect(initArg.map.zoom).toBe(10);
        expect(initArg.map.mapOptions.maxZoom).toBe(18);
        // positionFixed:true + boundsMargin:0.5 → maxBounds; minZoom:4
        expect(initArg.map.mapOptions.minZoom).toBe(4);
        expect(initArg.map.mapOptions.maxBounds).toBe(
            present(mocks.padBounds.mock.results[0]).value
        );
        expect(mocks.padBounds).toHaveBeenCalledWith(expect.any(Object), 0.5);
        // bounds midpoint center
        expect(initArg.map.center).toEqual([43.5, 1.5]);
        // padding object form passes through
        expect(present(fitBoundsCall)[1].padding).toEqual({
            top: 60,
            right: 40,
            bottom: 60,
            left: 40,
        });
    });
});
