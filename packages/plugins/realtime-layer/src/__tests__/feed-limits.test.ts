/**
 * feed-limits.test.ts — a feed cannot fill the layer, the memory or the map with what it likes:
 * entities, sizes, positions and channels are bounded.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validateRealtimeConfig, type RealtimeConfig } from "../config.js";
import { getStatus, registerDecoder, start, stopAll } from "../realtime-runtime.js";
import { applyUpdates } from "../layer-updater.js";
import { forgetOrigins, forgetWarnings } from "../feed-limits.js";
import { stopTracking } from "../stale-tracking.js";
import { WebSocketSource } from "../sources/websocket-source.js";
import type { DecodedUpdate } from "../decoders/i-decoder.js";

interface Feature {
    type?: string;
    id?: string | number;
    properties: Record<string, unknown>;
    geometry?: unknown;
}

let features: Feature[];
let config: Record<string, unknown>;
const warn = vi.fn();
const GeoJSON = {
    getAllLayers: () => [{ id: "live" }],
    getLayerData: () => ({ features, config }),
    updateLayerData: vi.fn((_id: string, data: { features: Feature[] }) => {
        features = data.features;
    }),
};

const point = (lng: unknown, lat: unknown) => ({ type: "Point", coordinates: [lng, lat] });
const update = (id: string, geometry: unknown = point(1, 2)): DecodedUpdate => ({
    id,
    properties: { ref: id },
    geometry: geometry as NonNullable<DecodedUpdate["geometry"]>,
});
const ids = (): unknown[] => features.map((f) => f.properties["ref"]);
const settings = (extra: Record<string, unknown> = {}): RealtimeConfig =>
    validateRealtimeConfig(
        {
            enabled: true,
            source: "sse",
            url: "https://feed.example",
            decoder: "json",
            idField: "ref",
            ...extra,
        },
        "live"
    );

class FakeEventSource {
    static last: FakeEventSource;
    onmessage: ((e: { data: string }) => void) | null = null;
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readonly readyState = 1;
    constructor() {
        FakeEventSource.last = this;
    }
    close(): void {}
}

/** Starts the layer on a pushed feed, and returns what sends it a frame. */
async function pushed(extra: Record<string, unknown> = {}): Promise<(frame: unknown) => void> {
    config = {
        data: {
            realtime: {
                enabled: true,
                source: "sse",
                url: "https://feed.example",
                decoder: "json",
                idField: "ref",
                ...extra,
            },
        },
    };
    start("live");
    await vi.waitFor(() => expect(FakeEventSource.last.onmessage).not.toBeNull());
    const source = FakeEventSource.last;
    return (frame) => source.onmessage?.({ data: JSON.stringify(frame) });
}
const feature = (ref: string, geometry: unknown = point(1, 2), more = {}) => ({
    type: "Feature",
    properties: { ref, ...more },
    geometry,
});

beforeEach(() => {
    features = [];
    warn.mockClear();
    GeoJSON.updateLayerData.mockClear();
    vi.stubGlobal("GeoLeaf", { GeoJSON, Log: { warn, info: vi.fn(), error: vi.fn() } });
    vi.stubGlobal("EventSource", FakeEventSource);
});

afterEach(() => {
    stopAll();
    stopTracking("live");
    forgetWarnings("live");
    forgetOrigins(() => false);
    vi.unstubAllGlobals();
});

describe("maxFeatures", () => {
    it("defaults to 100 000, and takes a positive whole number only", () => {
        const read = (maxFeatures: unknown) => settings({ maxFeatures }).maxFeatures;
        expect([undefined, 0, -1, Number.NaN, "5", 1.5].map(read)).toEqual(Array(6).fill(100_000));
        expect(read(50_000)).toBe(50_000);
    });

    it("keeps the entities heard last, and lets go of those not updated for longest", () => {
        const limited = settings({ maxFeatures: 3 });
        for (const id of ["a", "b", "c"]) applyUpdates("live", [update(id)], limited);
        applyUpdates("live", [update("a")], limited);
        applyUpdates("live", [update("d")], limited);
        expect(ids()).toEqual(["a", "c", "d"]);
        applyUpdates("live", [update("e"), update("f")], limited);
        expect(ids()).toEqual(["d", "e", "f"]);
    });

    it("holds against one message that brings thousands, without comparing each with all", () => {
        const many = Array.from({ length: 160_000 }, (_, i) => update(`v${i}`));
        const before = performance.now();
        applyUpdates("live", many, settings());
        expect(performance.now() - before).toBeLessThan(5000);
        expect(features).toHaveLength(100_000);
        expect(ids().at(-1)).toBe("v159999");
    });

    it("bounds a layer replaced at each answer", () => {
        const limited = settings({ maxFeatures: 2, updateMode: "replace" });
        applyUpdates(
            "live",
            ["a", "b", "c"].map((id) => update(id)),
            limited
        );
        expect(ids()).toEqual(["a", "b"]);
    });

    it("is said once", () => {
        const limited = settings({ maxFeatures: 1 });
        for (let i = 0; i < 20; i++) applyUpdates("live", [update(`v${i}`)], limited);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0]?.[0]).toMatch(/"live".*maxFeatures/);
    });

    describe("with data of its own", () => {
        const own = (...refs: string[]): void => {
            features = refs.map((ref) => ({ type: "Feature", properties: { ref } }));
        };
        const limited = settings({ maxFeatures: 3 });

        it("lets go of what the feed added, never of what the layer came with", () => {
            own("o1", "o2");
            for (const id of ["a", "b", "c"]) applyUpdates("live", [update(id)], limited);
            expect(ids()).toEqual(["o1", "o2", "c"]);
        });

        it("counts an entity of the layer as its own after the feed updated it", () => {
            own("o1", "o2");
            applyUpdates("live", [update("o1"), update("a"), update("b")], limited);
            expect(ids()).toEqual(["o1", "o2", "b"]);
        });

        it("sets newcomers aside when those of the layer fill it, and says it once", () => {
            own("o1", "o2", "o3", "o4");
            for (const id of ["a", "b"]) applyUpdates("live", [update(id)], limited);
            expect(ids()).toEqual(["o1", "o2", "o3", "o4"]);
            expect(warn).toHaveBeenCalledTimes(1);
        });

        it("still knows what the feed added once it was stopped and started again", () => {
            own("o1");
            applyUpdates("live", [update("a"), update("b")], limited);
            stopTracking("live");
            applyUpdates("live", [update("c")], limited);
            expect(ids()).toEqual(["o1", "b", "c"]);
        });
    });

    it("witness: a layer larger than the limit by its own data loses nothing to updates", () => {
        features = ["a", "b", "c"].map((ref) => ({ type: "Feature", properties: { ref } }));
        const limited = settings({ maxFeatures: 2 });
        applyUpdates("live", [update("a"), update("c")], limited);
        expect(ids()).toEqual(["a", "b", "c"]);
        expect(warn).not.toHaveBeenCalled();
    });
});

describe("a pushed message over the ceiling", () => {
    const MIB = 1024 * 1024;
    const weighing = (mib: number) =>
        feature("heavy", point(1, 2), { text: "x".repeat(mib * MIB) });

    it("is set aside, said once, and the next one is applied", async () => {
        const send = await pushed();
        send(weighing(32));
        send(weighing(32));
        expect(GeoJSON.updateLayerData).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalledTimes(1);
        send(feature("light"));
        expect(ids()).toEqual(["light"]);
    });

    it("puts the layer out until a message is read", async () => {
        const send = await pushed({ maxMessageBytes: 1000 });
        send(feature("light"));
        expect(getStatus("live").isOut).toBe(false);
        send(weighing(1));
        expect(getStatus("live").isOut).toBe(true);
        send(feature("light"));
        expect(getStatus("live").isOut).toBe(false);
    });

    it("has a ceiling of 32 MiB, which the layer may raise up to 50", async () => {
        const read = (extra = {}) => settings(extra).maxMessageBytes;
        expect(read()).toBe(32 * MIB);
        expect(read({ maxMessageBytes: 1e12 })).toBe(50 * MIB);
        const send = await pushed();
        send(weighing(31));
        expect(ids()).toEqual(["heavy"]);
    });
});

describe("a position that is not on Earth", () => {
    const deep = (levels: number): unknown => {
        let nested: unknown = [1, 2];
        for (let i = 0; i < levels; i++) nested = [nested];
        return nested;
    };
    it.each([
        ["a latitude over 90", point(2, 91)],
        ["a longitude over a turn", point(1e9, 48)],
        ["a number JSON cannot write", point(null, 48)],
        ["a text", point("2", "48")],
        ["a point without a position", { type: "Point", coordinates: [] }],
        [
            "one vertex of a line",
            {
                type: "LineString",
                coordinates: [
                    [1, 2],
                    [3, 400],
                ],
            },
        ],
        ["a member of a collection", { type: "GeometryCollection", geometries: [point(1, 95)] }],
        ["a nesting without end", { type: "Polygon", coordinates: deep(500) }],
    ])("sets aside an entity with %s, and keeps the others", async (_what, geometry) => {
        const send = await pushed();
        send({ type: "FeatureCollection", features: [feature("bad", geometry), feature("good")] });
        expect(ids()).toEqual(["good"]);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("does not empty a replaced layer when every position is wrong", async () => {
        const send = await pushed({ updateMode: "replace" });
        send({ type: "FeatureCollection", features: [feature("good")] });
        send({ type: "FeatureCollection", features: [feature("bad", point(2, 91))] });
        expect(ids()).toEqual(["good"]);
    });

    it("witness: a line past the antimeridian, an altitude and no geometry at all are taken", async () => {
        const send = await pushed();
        send({
            type: "FeatureCollection",
            features: [
                feature("line", {
                    type: "LineString",
                    coordinates: [
                        [179, 1],
                        [181, 1],
                    ],
                }),
                feature("high", { type: "Point", coordinates: [1, 2, 9000] }),
                feature("none", null),
            ],
        });
        expect(ids()).toEqual(["line", "high", "none"]);
        expect(warn).not.toHaveBeenCalled();
    });

    it("applies to a decoder of the application too", async () => {
        registerDecoder("own", { decode: () => [update("bad", point(0, -91)), update("good")] });
        const send = await pushed({ decoder: "own" });
        send({});
        expect(ids()).toEqual(["good"]);
    });
});

it("says to the websocket plugin that its channel comes from a profile", () => {
    const subscribe = vi.fn(() => vi.fn());
    vi.stubGlobal("GeoLeaf", { Ws: { subscribe } });
    const source = new WebSocketSource("#");
    source.onData(vi.fn());
    source.start();
    source.stop();
    expect(subscribe).toHaveBeenCalledWith("#", expect.any(Function), { fromProfile: true });
});
