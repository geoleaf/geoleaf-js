/**
 * `whenMapLoaded` — the drawing engine starts on a loaded map, and a map whose last tiles end
 * in error is loaded too.
 *
 * Measured on the deployed build, the basemap's tiles answered 504 by the offline worker: the
 * editor's tool was clicked while tiles were in flight, so it waited for `idle`. The tiles then
 * failed, the map became `loaded()` without painting again, no `idle` followed, and the editor
 * never armed — its drawing layers absent thirty seconds later, the map idle, nothing on screen.
 */
import { describe, expect, it } from "vitest";
import { whenMapLoaded } from "../drawing/when-map-loaded.js";

type Listener = () => void;

/** A map double whose events fire on demand, and whose `loaded()` the test sets. */
function fakeMap(initiallyLoaded: boolean) {
    let loaded = initiallyLoaded;
    const listeners = new Map<string, Set<Listener>>();
    const add = (type: string, fn: Listener): void => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
    };
    return {
        loaded: () => loaded,
        setLoaded(v: boolean) {
            loaded = v;
        },
        on: add,
        off(type: string, fn: Listener) {
            listeners.get(type)?.delete(fn);
        },
        once(type: string, fn: Listener) {
            const wrap = (): void => {
                listeners.get(type)?.delete(wrap);
                fn();
            };
            add(type, wrap);
        },
        fire(type: string) {
            for (const fn of [...(listeners.get(type) ?? [])]) fn();
        },
        count: () => [...listeners.values()].reduce((n, s) => n + s.size, 0),
    };
}

/** Whether a promise has settled, after the pending microtasks ran. */
async function settled(p: Promise<void>): Promise<boolean> {
    let done = false;
    void p.then(() => {
        done = true;
    });
    await new Promise((r) => setTimeout(r, 0));
    return done;
}

describe("whenMapLoaded", () => {
    it("resolves at once on a loaded map", async () => {
        const map = fakeMap(true);
        expect(await settled(whenMapLoaded(map))).toBe(true);
        expect(map.count()).toBe(0);
    });

    it("waits while tiles are in flight, and resolves on the idle that follows", async () => {
        const map = fakeMap(false);
        const p = whenMapLoaded(map);
        expect(await settled(p)).toBe(false);
        map.setLoaded(true);
        map.fire("idle");
        expect(await settled(p)).toBe(true);
    });

    it("resolves when the last tile in flight fails — no idle follows", async () => {
        const map = fakeMap(false);
        const p = whenMapLoaded(map);
        // The tile ends in error: the map is loaded now, and says so only through `error`.
        map.setLoaded(true);
        map.fire("error");
        expect(await settled(p)).toBe(true);
    });

    it("an error while other tiles are still in flight keeps it waiting", async () => {
        const map = fakeMap(false);
        const p = whenMapLoaded(map);
        map.fire("error");
        expect(await settled(p)).toBe(false);
        map.setLoaded(true);
        map.fire("data");
        expect(await settled(p)).toBe(true);
    });

    it("leaves no listener behind once resolved", async () => {
        const map = fakeMap(false);
        const p = whenMapLoaded(map);
        map.setLoaded(true);
        map.fire("data");
        await p;
        expect(map.count()).toBe(0);
    });
});
