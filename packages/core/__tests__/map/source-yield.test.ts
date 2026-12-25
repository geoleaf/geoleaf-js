/**
 * Which tiled sources gave nothing: refused, or answered « not found » — never a tile missing
 * among others, never off the network.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { watchSourceYield } from "../../src/kernel/map/source-yield.js";

/** The listener the watch hands to the map, and the event it reads. */
type Listener = Parameters<Parameters<typeof watchSourceYield>[0]["on"]>[1];
type SourceEvent = Parameters<Listener>[0];

let isSettled: boolean;
let listeners: Map<string, Listener>;
let watched: Set<string>;
let stop: () => void;
const onVerdicts = vi.fn<Parameters<typeof watchSourceYield>[1]["onVerdicts"]>();
const onLive = vi.fn<(id: string) => void>();

const fire = (type: string, event: SourceEvent) => listeners.get(type)?.(event);
const refused = (sourceId: string) => fire("error", { sourceId, tile: { state: "errored" } });
const absent = (sourceId: string) => fire("sourcedata", { sourceId, tile: { state: "errored" } });
const loaded = (sourceId: string) => fire("sourcedata", { sourceId, tile: { state: "loaded" } });
const vector = (sourceId: string, latestFeatureIndex?: object) =>
    fire("sourcedata", {
        sourceId,
        source: { type: "vector" },
        tile: { state: "loaded", latestFeatureIndex },
    });
/** The verdicts given so far, one list per call. */
const given = () => onVerdicts.mock.calls.map(([verdicts]) => [...verdicts]);
const setOnline = (value: boolean) =>
    Object.defineProperty(navigator, "onLine", { configurable: true, value });

beforeEach(() => {
    vi.useFakeTimers();
    onVerdicts.mockReset();
    onLive.mockReset();
    isSettled = true;
    listeners = new Map();
    watched = new Set(["a", "b"]);
    stop = watchSourceYield(
        {
            on: (type, listener) => listeners.set(type, listener),
            off: (type) => listeners.delete(type),
            areTilesLoaded: () => isSettled,
        },
        { watches: (id) => watched.has(id), onVerdicts, onLive }
    );
});
afterEach(() => {
    stop();
    setOnline(true);
    vi.useRealTimers();
});

describe("watchSourceYield", () => {
    it("gives the sources that failed together in one call, each once", () => {
        for (let i = 0; i < 4; i++) refused("a");
        fire("error", { sourceId: "b" });
        refused("other");
        expect(onVerdicts).not.toHaveBeenCalled();
        vi.advanceTimersByTime(3_000);
        for (let i = 0; i < 4; i++) refused("a");
        vi.advanceTimersByTime(10_000);
        expect(given()).toEqual([
            [
                ["a", "refused"],
                ["b", "refused"],
            ],
        ]);
    });

    it("tells tiles answered « not found », raster and vector, from refused ones", () => {
        absent("a");
        absent("a");
        vector("b");
        vector("b");
        vi.advanceTimersByTime(3_000);
        expect(given()).toEqual([
            [
                ["a", "absent"],
                ["b", "absent"],
            ],
        ]);
    });

    it("says nothing of a single missing tile, nor of a source that gave one", () => {
        absent("a");
        vector("b");
        vector("b");
        vector("b", {});
        vi.advanceTimersByTime(10_000);
        expect(onVerdicts).not.toHaveBeenCalled();
        expect(onLive.mock.calls).toEqual([["b"]]);
    });

    it("waits for the tiles on their way before saying « nothing here », but not forever", () => {
        isSettled = false;
        absent("a");
        absent("a");
        vi.advanceTimersByTime(12_000);
        expect(onVerdicts).not.toHaveBeenCalled();
        vi.advanceTimersByTime(3_000);
        expect(given()).toEqual([[["a", "absent"]]]);
    });

    it("🛑 judges nothing off the network, and counts again from zero once it is back", () => {
        setOnline(false);
        for (let i = 0; i < 4; i++) refused("a");
        vi.advanceTimersByTime(10_000);
        expect(onVerdicts).not.toHaveBeenCalled();
        setOnline(true);
        refused("a");
        vi.advanceTimersByTime(3_000);
        expect(onVerdicts).not.toHaveBeenCalled();
        refused("a");
        vi.advanceTimersByTime(3_000);
        expect(given()).toEqual([[["a", "refused"]]]);
    });

    it("drops a source no longer watched, and forgets one added again", () => {
        refused("a");
        refused("a");
        watched.delete("a");
        loaded("b");
        fire("sourcedata", { sourceId: "b", sourceDataType: "metadata" });
        refused("b");
        refused("b");
        vi.advanceTimersByTime(3_000);
        expect(given()).toEqual([[["b", "refused"]]]);
    });

    it("stopped, it drops the verdict not yet given and stops listening", () => {
        refused("a");
        refused("a");
        stop();
        vi.advanceTimersByTime(10_000);
        expect(onVerdicts).not.toHaveBeenCalled();
        expect(listeners.size).toBe(0);
    });
});
