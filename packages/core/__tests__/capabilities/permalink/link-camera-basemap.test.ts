/**
 * A shared link reopens the view that was shared: its exact zoom, its turn, its tilt and its
 * basemap.
 *
 * The address kept the zoom to the unit and nothing of the other three. A view at zoom 11.2,
 * turned by 30° and tilted by 45° came back at zoom 11, north up — and at the default tilt of
 * the default basemap when that one is in relief.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    applyState,
    buildUrl,
    readUrl,
    startSync,
} from "../../../src/capabilities/permalink/permalink-sync.js";
import { initBasemaps } from "../../../src/app/init-features.js";
import type { IMapAdapter } from "../../../src/contracts/map-adapter.contract.js";

const g = globalThis as Record<string, unknown>;

/** The hash of a page holding `view` over `basemap`, as the running sync writes it. */
function addressOf(view: { zoom: number; bearing: number; pitch: number }, basemap: string) {
    let move: () => void = () => void 0;
    g.GeoLeaf = { Baselayers: { getActiveKey: () => basemap } };
    const map = {
        getCenter: () => ({ lat: 45.8326, lng: 6.8652 }),
        getZoom: () => view.zoom,
        getBearing: () => view.bearing,
        getPitch: () => view.pitch,
        on: (_type: string, cb: () => void) => (move = cb),
        off: () => void 0,
    };
    const stop = startSync(map as unknown as IMapAdapter, {});
    move();
    vi.runAllTimers();
    stop();
    return window.location.hash;
}

/** A map whose centre and zoom are the last ones set, and the calls it received. */
function targetMap() {
    let view = { center: { lat: 0, lng: 0 }, zoom: 0 };
    const setView = vi.fn((center: typeof view.center, zoom: number, _angle?: unknown) => {
        view = { center, zoom };
    });
    const map = { setView, getCenter: () => view.center, getZoom: () => view.zoom };
    return {
        map: map as unknown as IMapAdapter,
        setView,
        move: () => (view = { ...view, zoom: 3 }),
    };
}

const basemapReady = (previousKey: string | null) =>
    document.dispatchEvent(
        new CustomEvent("geoleaf:basemap:change", { detail: { key: "relief", previousKey } })
    );

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    vi.useRealTimers();
    window.location.hash = "";
    delete g.GeoLeaf;
});

describe("permalink — la vue partagée revient entière", () => {
    it("the address carries the exact zoom, the turn, the tilt and the basemap", () => {
        const hash = addressOf({ zoom: 11.2, bearing: 29.96, pitch: 45 }, "relief");
        expect(hash).toContain("gl_zoom=11.2");
        expect(readUrl({})).toMatchObject({
            zoom: 11.2,
            bearing: 30,
            pitch: 45,
            basemap: "relief",
        });
    });

    it("a flat view facing north writes neither angle, and reopens flat over any basemap", () => {
        const hash = addressOf({ zoom: 12, bearing: 0, pitch: 0 }, "relief");
        expect(hash).not.toMatch(/gl_bearing|gl_pitch/);
        const { map, setView } = targetMap();
        applyState(readUrl({}) as never, map);
        expect(setView).toHaveBeenLastCalledWith(expect.anything(), 12, { bearing: 0, pitch: 0 });
    });

    it("the compact form carries them too", () => {
        const state = { lat: 45, lng: 6, zoom: 11.2, bearing: -30, pitch: 45, basemap: "relief" };
        window.location.hash = buildUrl(state, { mode: "compact" });
        expect(readUrl({ mode: "compact" })).toEqual(state);
    });

    it("a link written before is read as it was: the angle of the page is left alone", () => {
        window.location.hash = "#gl_lat=45&gl_lng=6&gl_zoom=11";
        const state = readUrl({});
        expect(state).toEqual({ lat: 45, lng: 6, zoom: 11 });
        const { map, setView } = targetMap();
        applyState(state as never, map);
        expect(setView).toHaveBeenLastCalledWith({ lat: 45, lng: 6 }, 11);
    });

    it("🛑 the relief of the basemap, put on after the view, does not keep its own tilt", () => {
        window.location.hash = "#gl_lat=45&gl_lng=6&gl_zoom=11.2&gl_pitch=20&gl_basemap=relief";
        const { map, setView } = targetMap();
        applyState(readUrl({}) as never, map);
        setView.mockClear();
        basemapReady(null);
        expect(setView).toHaveBeenLastCalledWith(expect.anything(), 11.2, {
            bearing: 0,
            pitch: 20,
        });
        setView.mockClear();
        basemapReady("street");
        expect(setView).not.toHaveBeenCalled();
    });

    it("a basemap chosen by the reader keeps the camera it declares", () => {
        window.location.hash = "#gl_lat=45&gl_lng=6&gl_zoom=11&gl_pitch=20&gl_basemap=relief";
        const { map, setView } = targetMap();
        applyState(readUrl({}) as never, map);
        setView.mockClear();
        basemapReady("street");
        expect(setView).not.toHaveBeenCalled();
    });

    it("a reader who moved before the basemap came is not taken back", () => {
        window.location.hash = "#gl_lat=45&gl_lng=6&gl_zoom=11&gl_pitch=20&gl_basemap=relief";
        const { map, setView, move } = targetMap();
        applyState(readUrl({}) as never, map);
        move();
        setView.mockClear();
        basemapReady(null);
        expect(setView).not.toHaveBeenCalled();
    });

    it("🛑 the wait for the first basemap ends with the map it was made for", () => {
        window.location.hash = "#gl_lat=45&gl_lng=6&gl_zoom=11&gl_pitch=20&gl_basemap=relief";
        const { map, setView } = targetMap();
        const synced = Object.assign(map, { on: () => void 0, off: () => void 0 });
        applyState(readUrl({}) as never, synced);
        startSync(synced, {})();
        setView.mockClear();
        basemapReady(null);
        expect(setView).not.toHaveBeenCalled();
    });

    it("a forged angle is dropped, and `basemap` obeys the allow-list", () => {
        window.location.hash =
            "#gl_lat=45&gl_lng=6&gl_zoom=11&gl_pitch=900&gl_bearing=x&gl_basemap=relief";
        expect(readUrl({})).toEqual({ lat: 45, lng: 6, zoom: 11, basemap: "relief" });
        expect(readUrl({ fields: ["theme"] })).toEqual({ lat: 45, lng: 6, zoom: 11 });
    });
});

describe("boot — le fond du lien est le premier demandé", () => {
    const basemaps = {
        plan: { id: "plan", url: "https://a.example/{z}/{x}/{y}.png", defaultBasemap: true },
        relief: { id: "relief", url: "https://b.example/{z}/{x}/{y}.png" },
    };
    const activeKeyFor = (basemap: string) => {
        const init = vi.fn();
        const GeoLeaf = { Baselayers: { init }, Permalink: { getState: () => ({ basemap }) } };
        const AppLog = { log: vi.fn(), warn: vi.fn(), info: vi.fn() };
        initBasemaps({ GeoLeaf, cfg: { basemaps }, map: {}, AppLog } as never);
        return init.mock.calls[0]?.[0].activeKey;
    };
    it("over the default one, when the profile still declares it", () => {
        expect(activeKeyFor("relief")).toBe("relief");
        expect(activeKeyFor("withdrawn")).toBe("plan");
    });
});
