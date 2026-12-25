/** How long a set of layers is waited for: as long as it progresses, and no longer. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
    countLateLoads,
    forgetLateLoads,
    joinPendingLoad,
    settleWithin,
} from "../../src/kernel/geojson/loader/pending-loads.js";
import { LoaderProfile } from "../../src/kernel/geojson/loader/profile.js";

const after = <T>(ms: number, value: T): Promise<T> =>
    new Promise((resolve) => setTimeout(() => resolve(value), ms));
const never = () => new Promise<never>(() => {});

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    forgetLateLoads();
    vi.useRealTimers();
});

it("waits for layers that land one after the other, however long the whole set takes", async () => {
    const set = [1, 2, 3].map((n) => ({ id: `l${n}`, load: after(n * 2_000, n) }));
    const done = settleWithin(set);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(await done).toEqual([1, 2, 3]);
    expect(vi.getTimerCount()).toBe(0);
});

it("goes on without a layer once nothing lands any more, and hands it over when it ends", async () => {
    const onLate = vi.fn();
    const done = settleWithin(
        [
            { id: "mute", load: after(9_000, "x") },
            { id: "quick", load: after(100, "y") },
        ],
        onLate
    );
    await vi.advanceTimersByTimeAsync(3_100);
    expect(await done).toEqual([null, "y"]);
    expect(countLateLoads(["mute", "quick"])).toBe(1);
    expect(onLate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(6_000);
    expect(onLate).toHaveBeenCalledExactlyOnceWith("mute");
    expect(countLateLoads(["mute"])).toBe(0);
});

it("does not wait again for a layer already late", async () => {
    void settleWithin([{ id: "mute", load: never() }]);
    await vi.advanceTimersByTimeAsync(3_000);
    const again = settleWithin([{ id: "mute", load: never() }]);
    await vi.advanceTimersByTimeAsync(0);
    expect(await again).toEqual([null]);
});

it("rejects when a load it waits for does, as waiting for all of them would", async () => {
    const failing = Promise.reject(new Error("no"));
    await expect(settleWithin([{ id: "a", load: failing }])).rejects.toThrow("no");
});

it("does not join a load started for a map since destroyed", () => {
    const start = vi.fn(never);
    void joinPendingLoad("a", "map 1", start);
    void joinPendingLoad("a", "map 1", start);
    expect(start).toHaveBeenCalledTimes(1);
    void joinPendingLoad("a", "map 2", start);
    expect(start).toHaveBeenCalledTimes(2);
});

it("the boot goes on to its next layers, in the first phase and in the idle one", async () => {
    const mute = () => Object.assign(never, { layerId: "mute" });
    const first = LoaderProfile._loadLayersByBatch([mute(), async () => "a"], 1, 0);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await first).toEqual([null, "a"]);
    forgetLateLoads();
    const idle = LoaderProfile._loadLayersInIdle([mute(), async () => "a", async () => "b"], 2);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(await idle).toEqual([null, "a", "b"]);
});
