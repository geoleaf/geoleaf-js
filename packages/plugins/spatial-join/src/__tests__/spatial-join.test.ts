/**
 * @geoleaf-plugins/spatial-join — when a join runs, and what keeps it from feeding itself
 *
 * A fake `GeoLeaf.Layers` holds the layers; like the core's, its `setData` dispatches
 * `geoleaf:layer:updated` synchronously. The worker is off: the main-thread path computes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FeatureLike } from "../engine/pack.js";
import { buildPublicApi } from "../public-api.js";
import { initLifecycle, stopSpatialJoin } from "../spatial-join-api.js";

const host = globalThis as { GeoLeaf?: unknown };
const previous = host.GeoLeaf;

const square = (x0: number, y0: number, x1: number, y1: number): FeatureLike => ({
    geometry: {
        type: "Polygon",
        coordinates: [
            [
                [x0, y0],
                [x1, y0],
                [x1, y1],
                [x0, y1],
                [x0, y0],
            ],
        ],
    },
    properties: { name: `${x0}` },
});
const point = (x: number, y: number, v = 1): FeatureLike => ({
    geometry: { type: "Point", coordinates: [x, y] },
    properties: { v },
});

let store: Map<string, FeatureLike[]>;
let reports: Array<{ id: string; status: string; written: boolean }>;
const updated = (layerId: string, type = "geoleaf:layer:updated"): void => {
    document.dispatchEvent(new CustomEvent(type, { detail: { layerId } }));
};
const setData = vi.fn((layerId: string, features: FeatureLike[]) => {
    store.set(layerId, features);
    updated(layerId);
});
const restyle = vi.fn(async () => true);
const onReport = (e: Event): void => {
    reports.push((e as CustomEvent).detail);
};
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));
/** The application is ready: the plugin starts, as it does in a page. */
const appReady = (): void => {
    document.dispatchEvent(new Event("geoleaf:app:ready"));
};
initLifecycle();

function install(branch: Record<string, unknown>): void {
    host.GeoLeaf = {
        Config: {
            get: (key: string, fallback: unknown) =>
                key === "modules.spatial-join" ? branch : fallback,
        },
        Layers: {
            hasLayer: (id: string) => store.has(id),
            getFeatures: (id: string) => store.get(id) ?? [],
            setData,
            restyle,
        },
    };
}

const JOIN = {
    id: "par-zone",
    points: "pts",
    contours: "zones",
    aggregates: [{ op: "count", as: "n" }],
};

beforeEach(() => {
    store = new Map([
        ["pts", [point(1, 1), point(2, 2), point(15, 5)]],
        ["zones", [square(0, 0, 10, 10), square(10, 0, 20, 10)]],
    ]);
    reports = [];
    setData.mockClear();
    restyle.mockClear();
    document.addEventListener("geoleaf:spatial-join:report", onReport);
    install({ joins: [JOIN], worker: false, debounceMs: 0 });
});

afterEach(() => {
    stopSpatialJoin();
    document.removeEventListener("geoleaf:spatial-join:report", onReport);
    host.GeoLeaf = previous;
});

const counts = (): unknown[] => (store.get("zones") ?? []).map((f) => f.properties?.["n"]);

describe("a join's run", () => {
    it("writes the counts on the contours, computes their style again, and reports", async () => {
        appReady();
        await settle();
        expect(counts()).toEqual([2, 1]);
        expect(restyle).toHaveBeenCalledWith("zones");
        const report = buildPublicApi().getReport("par-zone");
        expect(report).toMatchObject({
            status: "ok",
            points: 3,
            assigned: 3,
            outside: 0,
            empty: 0,
            mode: "main",
            written: true,
            restyled: true,
        });
    });

    it("🛑 does not run again on the echo of its own write", async () => {
        appReady();
        await settle();
        expect(setData).toHaveBeenCalledTimes(1);
        expect(reports).toHaveLength(1);
    });

    it("🛑 a LATE echo of its write runs once, finds the values in place, and writes nothing", async () => {
        appReady();
        await settle();
        updated("zones");
        await settle();
        expect(setData).toHaveBeenCalledTimes(1);
        expect(reports.map((r) => r.written)).toEqual([true, false]);
    });

    it("runs again when the points change", async () => {
        appReady();
        await settle();
        store.set("pts", [...(store.get("pts") ?? []), point(16, 6), point(17, 7)]);
        updated("pts");
        await settle();
        expect(counts()).toEqual([2, 3]);
    });

    it("waits for a layer that is not loaded, then runs when it is built", async () => {
        store.delete("zones");
        appReady();
        await settle();
        expect(buildPublicApi().getReport("par-zone")).toMatchObject({ status: "waiting" });
        store.set("zones", [square(0, 0, 10, 10)]);
        updated("zones", "geoleaf:layer:added");
        await settle();
        expect(counts()).toEqual([2]);
    });

    it("🛑 gives up a run whose layers changed meanwhile: a stale copy is never written", async () => {
        const read = vi.fn((id: string) => store.get(id) ?? []);
        let once = true;
        (host.GeoLeaf as { Layers: Record<string, unknown> }).Layers["getFeatures"] = (
            id: string
        ) => {
            if (id === "zones" && once) {
                once = false;
                updated("zones"); // another writer, while the run reads
            }
            return read(id);
        };
        appReady();
        await settle();
        // The first run published nothing; the one the change asked for wrote.
        expect(reports).toHaveLength(1);
        expect(setData).toHaveBeenCalledTimes(1);
    });

    it("reports a refused join, and runs the others", async () => {
        install({
            joins: [JOIN, { ...JOIN, id: "loop", points: "zones", contours: "other" }],
            worker: false,
            debounceMs: 0,
        });
        appReady();
        await settle();
        expect(
            buildPublicApi()
                .getReports()
                .map((r) => [r.id, r.status])
        ).toEqual([
            ["loop", "refused"],
            ["par-zone", "ok"],
        ]);
    });

    it("runs a join on demand", async () => {
        appReady();
        await settle();
        const report = await buildPublicApi().refresh("par-zone");
        expect(report).toMatchObject({ status: "ok", written: false });
        expect(await buildPublicApi().refresh("unknown")).toBeNull();
    });
});

describe("points of a layer the map has not loaded", () => {
    const declared = [point(1, 1), point(2, 2), point(3, 3), point(15, 5)];
    const readDeclared = vi.fn(
        async (_id: string, _options?: { signal?: AbortSignal }): Promise<FeatureLike[]> => declared
    );
    const withReader = (): void => {
        const geoleaf = host.GeoLeaf as { Layers: Record<string, unknown> };
        geoleaf.Layers["readDeclared"] = readDeclared;
    };

    beforeEach(() => {
        readDeclared.mockClear();
        store.delete("pts");
    });

    it("🛑 reads them through the core, without the layer being shown", async () => {
        withReader();
        appReady();
        await settle();
        expect(readDeclared).toHaveBeenCalledWith("pts", { signal: expect.any(AbortSignal) });
        expect(counts()).toEqual([3, 1]);
        expect(buildPublicApi().getReport("par-zone")).toMatchObject({ status: "ok", points: 4 });
    });

    it("waits, naming why, when the core refuses the read", async () => {
        withReader();
        readDeclared.mockRejectedValueOnce(
            new Error("cannot be read without being shown (plugin)")
        );
        appReady();
        await settle();
        expect(setData).not.toHaveBeenCalled();
        expect(buildPublicApi().getReport("par-zone")).toMatchObject({
            status: "waiting",
            reason: expect.stringContaining("(plugin)"),
        });
    });

    it("never reads the contours that way: they are written, so they must be on the map", async () => {
        withReader();
        store.set("pts", declared);
        store.delete("zones");
        appReady();
        await settle();
        expect(readDeclared).not.toHaveBeenCalled();
        expect(buildPublicApi().getReport("par-zone")).toMatchObject({ status: "waiting" });
    });

    it("🛑 reads them once for the runs that follow: writing the contours does not move them", async () => {
        withReader();
        appReady();
        await settle();
        for (let i = 0; i < 3; i++) {
            updated("zones");
            await settle();
        }
        expect(reports).toHaveLength(4);
        expect(readDeclared).toHaveBeenCalledTimes(1);
    });

    it("🛑 two joins over the same points share the read in progress", async () => {
        store.set("autres", [square(0, 0, 10, 10)]);
        install({
            joins: [JOIN, { ...JOIN, id: "autre", contours: "autres" }],
            worker: false,
            debounceMs: 0,
        });
        withReader();
        appReady();
        await settle();
        expect(reports.map((r) => r.status)).toEqual(["ok", "ok"]);
        expect(readDeclared).toHaveBeenCalledTimes(1);
    });

    it("🛑 asks the source again once the points changed on the map, or on demand", async () => {
        withReader();
        appReady();
        await settle();
        // Shown, written, then taken off by a theme: what was read before is out of date.
        store.set("pts", [point(1, 1)]);
        updated("pts", "geoleaf:layer:added");
        await settle();
        expect(counts()).toEqual([1, 0]);
        store.delete("pts");
        updated("zones");
        await settle();
        expect(readDeclared).toHaveBeenCalledTimes(2);
        expect(counts()).toEqual([3, 1]);
        await buildPublicApi().refresh("par-zone");
        expect(readDeclared).toHaveBeenCalledTimes(3);
    });

    it("🛑 asks again after five minutes, and after a read that failed", async () => {
        vi.useFakeTimers();
        try {
            withReader();
            readDeclared.mockRejectedValueOnce(new Error("HTTP 503"));
            appReady();
            await vi.advanceTimersByTimeAsync(30);
            updated("zones");
            await vi.advanceTimersByTimeAsync(30);
            expect(readDeclared).toHaveBeenCalledTimes(2);
            await vi.advanceTimersByTimeAsync(5 * 60_000);
            updated("zones");
            await vi.advanceTimersByTimeAsync(30);
            expect(readDeclared).toHaveBeenCalledTimes(3);
        } finally {
            vi.useRealTimers();
        }
    });

    it("🛑 aborts the read when the plugin stops", async () => {
        withReader();
        let seen: AbortSignal | undefined;
        readDeclared.mockImplementationOnce((_id, options) => {
            seen = options?.signal;
            return new Promise<FeatureLike[]>(() => undefined);
        });
        appReady();
        await settle();
        expect(seen?.aborted).toBe(false);
        stopSpatialJoin();
        expect(seen?.aborted).toBe(true);
    });
});

describe("the plugin's lifecycle", () => {
    it("stays off when the profile switches it off", async () => {
        // Same delay and thread as the other tests: a run would have had time to write.
        install({ enabled: false, joins: [JOIN], worker: false, debounceMs: 0 });
        appReady();
        await settle();
        expect(setData).not.toHaveBeenCalled();
        expect(buildPublicApi().getReports()).toEqual([]);
    });

    it("forgets everything when the application is taken down", async () => {
        appReady();
        await settle();
        stopSpatialJoin();
        updated("pts");
        await settle();
        expect(setData).toHaveBeenCalledTimes(1);
        expect(buildPublicApi().getReports()).toEqual([]);
    });
});

describe("joins that write the same contours", () => {
    // More contours than one slice of the main thread: a run yields, and another could start.
    const many = (): FeatureLike[] => Array.from({ length: 40 }, (_, i) => square(i, 0, i + 1, 1));

    it("run one after the other: neither erases the other's field", async () => {
        store.set("zones", many());
        store.set("pts", [point(0.5, 0.5), point(0.2, 0.3)]);
        store.set("pts2", [point(0.5, 0.5), point(39.5, 0.5)]);
        install({
            joins: [
                JOIN,
                {
                    id: "autre",
                    points: "pts2",
                    contours: "zones",
                    aggregates: [{ op: "count", as: "m" }],
                },
            ],
            worker: false,
            debounceMs: 0,
        });
        appReady();
        await vi.waitFor(() => expect(reports.filter((r) => r.status === "ok")).toHaveLength(2));
        await settle();
        const zones = store.get("zones") ?? [];
        expect(zones[0]?.properties).toMatchObject({ n: 2, m: 1 });
        expect(zones[39]?.properties).toMatchObject({ n: 0, m: 1 });
    });
});

describe("a run in progress when the plugin stops", () => {
    it("neither writes nor reports into the next application", async () => {
        store.set(
            "zones",
            Array.from({ length: 40 }, (_, i) => square(i, 0, i + 1, 1))
        );
        appReady();
        // The run has started and yields between slices: the application goes away, another comes.
        await new Promise((resolve) => setTimeout(resolve, 0));
        stopSpatialJoin();
        reports = [];
        setData.mockClear();
        install({ joins: [], worker: false, debounceMs: 0 });
        appReady();
        await settle();
        await settle();
        expect(setData).not.toHaveBeenCalled();
        expect(reports).toEqual([]);
    });
});
