/**
 * A basemap that does not come: its style document asked again a bounded number of times, and a
 * source that gives nothing said once — never a tile missing among others.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notify = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/notify/notify.primitive.js", () => ({ notifyPrimitive: { notify } }));

import {
    stopBasemapWatch,
    watchBasemapSources,
} from "../../src/kernel/basemaps/basemap-failure.js";
import { onStyleRefused } from "../../src/kernel/basemaps/style-refusal.js";
import { _setActiveType, _setLandedStyleKey } from "../../src/kernel/basemaps/basemaps-state.js";
import type { NativeMap } from "../../src/kernel/basemaps/basemaps-types.js";

type Listener = (event: Record<string, unknown>) => void;

/** A map reduced to its events. */
function fakeMap() {
    const listeners = new Map<string, Set<Listener>>();
    const map = {
        on: (type: string, fn: Listener) => {
            listeners.set(type, (listeners.get(type) ?? new Set()).add(fn));
        },
        off: (type: string, fn: Listener) => listeners.get(type)?.delete(fn),
    };
    const fire = (type: string, event: Record<string, unknown>) =>
        [...(listeners.get(type) ?? [])].forEach((fn) => fn(event));
    return {
        map: map as unknown as NativeMap,
        fire,
        count: () => listeners.get("error")?.size ?? 0,
    };
}

beforeEach(() => {
    vi.useFakeTimers();
    notify.mockReset();
});
afterEach(() => {
    stopBasemapWatch();
    vi.useRealTimers();
});

describe("onStyleRefused", () => {
    const URL_ = "https://tiles.example.org/style.json";
    function arm() {
        const { map, fire, count } = fakeMap();
        const retry = vi.fn();
        const giveUp = vi.fn();
        const stop = onStyleRefused(map, URL_, { retry, giveUp });
        const refuse = (error: Record<string, unknown> = { url: URL_, status: 503 }) =>
            fire("error", { error });
        return { fire, count, retry, giveUp, stop, refuse };
    }

    it("asks again twice, later each time, then gives up once", () => {
        const { retry, giveUp, refuse, count } = arm();
        refuse();
        vi.advanceTimersByTime(999);
        expect(retry).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(retry).toHaveBeenCalledTimes(1);
        refuse();
        vi.advanceTimersByTime(3_000);
        expect(retry).toHaveBeenCalledTimes(2);
        expect(giveUp).not.toHaveBeenCalled();
        refuse();
        refuse();
        expect(giveUp).toHaveBeenCalledTimes(1);
        expect(count()).toBe(0);
    });

    it("does not ask again for a document the server says is not there", () => {
        const { retry, giveUp, refuse } = arm();
        refuse({ url: URL_, status: 404 });
        vi.advanceTimersByTime(10_000);
        expect(retry).not.toHaveBeenCalled();
        expect(giveUp).toHaveBeenCalledTimes(1);
    });

    it("knows its document under an added query, and ignores every other refusal", () => {
        const { retry, giveUp, refuse, fire } = arm();
        refuse({ url: "https://tiles.example.org/sprite.json", status: 503 });
        fire("error", { sourceId: "x", error: { url: URL_, status: 503 } });
        refuse({ message: "no address" });
        vi.advanceTimersByTime(10_000);
        expect(retry).not.toHaveBeenCalled();
        refuse({ url: `${URL_}?key=1`, status: 0 });
        vi.advanceTimersByTime(1_000);
        expect(retry).toHaveBeenCalledTimes(1);
        expect(giveUp).not.toHaveBeenCalled();
    });

    it("stopped, it drops the try not yet made", () => {
        const { retry, refuse, stop } = arm();
        refuse();
        stop();
        vi.advanceTimersByTime(10_000);
        expect(retry).not.toHaveBeenCalled();
    });
});

describe("watchBasemapSources", () => {
    const refused = (sourceId: string) => ({ sourceId, tile: { state: "errored" } });
    const loaded = (sourceId: string) => ({ sourceId, tile: { state: "loaded" } });
    let raster: string;

    beforeEach(async () => {
        raster = (await import("../../src/kernel/basemaps/basemaps-apply.js")).BASEMAP_SOURCE_ID;
        _setActiveType("raster");
    });

    it("says once that a source gave nothing, by the basemap's label", () => {
        const { map, fire } = fakeMap();
        watchBasemapSources(map, "street", { label: "Rues" } as never);
        for (let i = 0; i < 12; i++) fire("error", refused(raster));
        expect(notify).not.toHaveBeenCalled();
        vi.advanceTimersByTime(3_000);
        for (let i = 0; i < 12; i++) fire("error", refused(raster));
        vi.advanceTimersByTime(10_000);
        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify.mock.calls[0]?.[0]).toContain("Rues");
    });

    it("says nothing of tiles missing among others, of a single one, nor of a layer's", () => {
        const { map, fire } = fakeMap();
        watchBasemapSources(map, "street", { label: "Rues" } as never);
        for (let i = 0; i < 5; i++) fire("error", refused("gl-layer"));
        fire("error", refused(raster));
        vi.advanceTimersByTime(5_000);
        fire("error", refused(raster));
        fire("sourcedata", loaded(raster));
        vi.advanceTimersByTime(5_000);
        expect(notify).not.toHaveBeenCalled();
    });

    it("judges each source of a vector style, and a description refused at once", () => {
        const { map, fire } = fakeMap();
        _setActiveType("vector");
        _setLandedStyleKey("plan", { sourceIds: ["roads", "relief"] });
        watchBasemapSources(map, "plan", {} as never);
        fire("sourcedata", loaded("roads"));
        fire("error", { sourceId: "relief" });
        vi.advanceTimersByTime(3_000);
        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify.mock.calls[0]?.[0]).toContain("plan");
        _setLandedStyleKey(null);
    });

    it("says that nothing came when every tile is « not found », unless another source gave one", () => {
        const { map, fire } = fakeMap();
        _setActiveType("vector");
        _setLandedStyleKey("plan", { sourceIds: ["roads", "relief"] });
        for (const live of [true, false]) {
            watchBasemapSources(map, "plan", { label: "Plan" } as never);
            if (live) fire("sourcedata", loaded("roads"));
            for (let i = 0; i < 3; i++) fire("sourcedata", refused("relief"));
            vi.advanceTimersByTime(3_000);
            expect(notify).toHaveBeenCalledTimes(live ? 0 : 1);
        }
        expect(notify.mock.calls[0]?.[0]).toBe(
            "Le fond de carte « Plan » n'a rien renvoyé pour la zone affichée."
        );
        _setLandedStyleKey(null);
    });

    it("a basemap left before the verdict is not said", () => {
        const { map, fire } = fakeMap();
        watchBasemapSources(map, "street", { label: "Rues" } as never);
        for (let i = 0; i < 5; i++) fire("error", refused(raster));
        watchBasemapSources(map, "satellite", { label: "Satellite" } as never);
        vi.advanceTimersByTime(5_000);
        expect(notify).not.toHaveBeenCalled();
    });
});
