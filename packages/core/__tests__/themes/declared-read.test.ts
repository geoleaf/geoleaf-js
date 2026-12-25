/**
 * @tests kernel/themes/theme-applier/declared-read — a declared layer read without being shown
 *
 * A plugin computing over two layers only saw those the map had loaded. This reads the
 * collection of a layer the profile declares — file, remote address or inline payload — and
 * refuses by name every source that is not one collection.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    readDeclaredLayer,
    takeDeclaredRead,
} from "../../src/kernel/themes/theme-applier/declared-read.js";
import { LayerNotReadableError } from "../../src/kernel/geojson/declared-layer-seam.js";

/** The delay a read runs under, restated: a caller cannot lengthen it. */
const DECLARED_READ_TIMEOUT_MS = 30_000;
type DeclaredLayerSource = NonNullable<ReturnType<Parameters<typeof readDeclaredLayer>[2]>>;

const COLLECTION = {
    type: "FeatureCollection",
    features: [
        { type: "Feature", properties: { n: 1 }, geometry: { type: "Point", coordinates: [1, 2] } },
        { type: "Feature", properties: { n: 2 }, geometry: { type: "Point", coordinates: [3, 4] } },
    ],
};

function declared(
    layerConfig: DeclaredLayerSource["layerConfig"],
    dataUrl: string | null = "/profiles/p/layers/sites/sites.geojson"
): (id: string) => DeclaredLayerSource | null {
    return (id) =>
        id === layerConfig.id
            ? {
                  layerConfig,
                  source: { dataUrl, inline: layerConfig.inlineData !== undefined },
                  profileId: "p",
              }
            : null;
}

function serve(body: unknown, status = 200): ReturnType<typeof vi.fn> {
    const mock = vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.signal?.aborted) throw init.signal.reason;
        return new Response(JSON.stringify(body), { status });
    });
    vi.stubGlobal("fetch", mock);
    return mock;
}

beforeEach(() => {
    // Drains what an earlier case kept.
    for (const id of ["sites", "a", "b", "c", "d", "e"]) takeDeclaredRead(id, "p");
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe("readDeclaredLayer — what it reads", () => {
    it("🛑 reads the collection of a layer declared by a data file", async () => {
        const fetched = serve(COLLECTION);
        const features = await readDeclaredLayer(
            "sites",
            {},
            declared({ id: "sites", dataFile: "sites.geojson" })
        );
        expect(features).toHaveLength(2);
        expect(features[0]?.properties).toEqual({ n: 1 });
        expect(fetched).toHaveBeenCalledTimes(1);
        expect(fetched.mock.calls[0]?.[0]).toBe("/profiles/p/layers/sites/sites.geojson");
    });

    it("reads an inline payload without asking the network", async () => {
        const fetched = serve(COLLECTION);
        const features = await readDeclaredLayer(
            "sites",
            {},
            declared({ id: "sites", inlineData: COLLECTION }, null)
        );
        expect(features).toHaveLength(2);
        expect(fetched).not.toHaveBeenCalled();
    });

    it("🛑 keeps the raw answer for the layer's first display, once", async () => {
        serve(COLLECTION);
        await readDeclaredLayer("sites", {}, declared({ id: "sites", dataFile: "sites.geojson" }));
        expect(takeDeclaredRead("sites", "p")).toEqual(COLLECTION);
        expect(takeDeclaredRead("sites", "p")).toBeNull();
        // Another profile's layer of the same id is not served this one's answer.
        expect(takeDeclaredRead("sites", "other")).toBeNull();
    });
});

describe("readDeclaredLayer — what it keeps", () => {
    it("🛑 keeps four answers at most: the oldest goes, and its layer is fetched again", async () => {
        serve(COLLECTION);
        for (const id of ["a", "b", "c", "d", "e"]) {
            await readDeclaredLayer(id, {}, declared({ id, dataFile: `${id}.geojson` }));
        }
        expect(takeDeclaredRead("a", "p")).toBeNull();
        expect(takeDeclaredRead("b", "p")).toEqual(COLLECTION);
        expect(takeDeclaredRead("e", "p")).toEqual(COLLECTION);
    });

    it("🛑 keeps an answer five minutes at most: past that, the source is asked again", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        serve(COLLECTION);
        const read = (): Promise<unknown> =>
            readDeclaredLayer("sites", {}, declared({ id: "sites", dataFile: "sites.geojson" }));
        await read();
        vi.setSystemTime(Date.now() + 5 * 60_000);
        expect(takeDeclaredRead("sites", "p")).toEqual(COLLECTION);
        await read();
        vi.setSystemTime(Date.now() + 5 * 60_000 + 1);
        expect(takeDeclaredRead("sites", "p")).toBeNull();
    });
});

describe("readDeclaredLayer — what it refuses, by name", () => {
    const refused: [string, DeclaredLayerSource["layerConfig"]][] = [
        ["plugin", { id: "l", plugin: "flatgeobuf", data: { url: "https://x.example/a.fgb" } }],
        ["ogcApi", { id: "l", data: { ogcApi: { url: "https://x.example/c" } } as never }],
        ["raster", { id: "l", data: { raster: { url: "https://x.example/i.png" } } as never }],
        ["vectorTiles", { id: "l", data: { vectorTiles: { tilesUrl: "https://x.example/{z}" } } }],
        ["offline", { id: "l", dataFile: "l.geojson", offline: { enabled: true } } as never],
    ];

    it.each(refused)("refuses a %s layer and asks nothing", async (reason, layerConfig) => {
        const fetched = serve(COLLECTION);
        const read = readDeclaredLayer("l", {}, declared(layerConfig));
        await expect(read).rejects.toBeInstanceOf(LayerNotReadableError);
        await expect(read).rejects.toMatchObject({ reason, layerId: "l" });
        expect(fetched).not.toHaveBeenCalled();
    });

    it("refuses a layer the profile does not declare", async () => {
        const read = readDeclaredLayer("ghost", {}, () => null);
        await expect(read).rejects.toMatchObject({ reason: "undeclared" });
    });

    it("reads a layer whose vector tiles are switched off: its data file is the source", async () => {
        serve(COLLECTION);
        const features = await readDeclaredLayer(
            "l",
            {},
            declared({
                id: "l",
                dataFile: "l.geojson",
                data: { vectorTiles: { tilesUrl: "x", enabled: false } as never },
            })
        );
        expect(features).toHaveLength(2);
    });
});

describe("readDeclaredLayer — its bounds", () => {
    const layer = declared({ id: "sites", dataFile: "sites.geojson" });

    it("🛑 rejects with the caller's reason when the signal aborts", async () => {
        serve(COLLECTION);
        const controller = new AbortController();
        controller.abort(new Error("the user left"));
        await expect(
            readDeclaredLayer("sites", { signal: controller.signal }, layer)
        ).rejects.toThrow("the user left");
        expect(takeDeclaredRead("sites", "p")).toBeNull();
    });

    it("🛑 gives up past the delay, and a caller cannot lengthen it", async () => {
        vi.useFakeTimers();
        vi.stubGlobal(
            "fetch",
            vi.fn(
                (_url: string, init?: RequestInit) =>
                    new Promise((_resolve, reject) => {
                        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
                    })
            )
        );
        const read = readDeclaredLayer(
            "sites",
            { timeoutMs: 10 * DECLARED_READ_TIMEOUT_MS },
            layer
        );
        const settled = expect(read).rejects.toMatchObject({ name: "TimeoutError" });
        await vi.advanceTimersByTimeAsync(DECLARED_READ_TIMEOUT_MS + 1);
        await settled;
    });

    it("rejects on an HTTP error without naming the address", async () => {
        serve({}, 503);
        await expect(readDeclaredLayer("sites", {}, layer)).rejects.toThrow(/^HTTP 503/);
    });
});
