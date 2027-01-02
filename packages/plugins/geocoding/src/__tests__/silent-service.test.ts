/**
 * silent-service.test.ts — an address service may stay silent, fail or answer nonsense: the others
 * are heard all the same, the search ends, and the map is never sent where it cannot go.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountGeocodingControl } from "../control.js";
import { createProvider, registerProvider } from "../provider-registry.js";
import type { IGeocodingProvider } from "../provider.js";
import { GeocodingRegistry } from "../registry.js";
import type { GeocodingConfig, GeocodingResult } from "../types.js";

const SILENT = "https://silent.example/s";
const HERE: GeocodingResult = { label: "here", lat: 1, lng: 2 };
const never = (): Promise<never> => new Promise(() => undefined);
const page = globalThis as { GeoLeaf?: unknown };

/** The plugin's public search, on a profile that names these providers. */
function searchWith(provider: GeocodingConfig["provider"]): Promise<GeocodingResult[]> {
    const geocoding = { enabled: true, provider };
    page.GeoLeaf = {
        Config: {
            get: (path: string, byDefault?: unknown) =>
                path === "modules.geocoding" ? geocoding : byDefault,
            getActiveProfile: () => ({ modules: { geocoding } }),
        },
    };
    return GeocodingRegistry.search("somewhere", 5);
}

/** What a promise gave within a time, or `"waiting"`. */
async function within<T>(promise: Promise<T>, ms: number): Promise<T | "waiting" | "rejected"> {
    let state: T | "waiting" | "rejected" = "waiting";
    promise.then(
        (value) => (state = value),
        () => (state = "rejected")
    );
    await vi.advanceTimersByTimeAsync(ms);
    return state;
}

beforeEach(() => {
    vi.useFakeTimers();
    registerProvider("local", () => ({ network: false, search: async () => [HERE] }));
    registerProvider("mute", () => ({ search: never }));
    registerProvider("throws", () => ({
        search: () => {
            throw new Error("broken provider");
        },
    }));
    registerProvider("rejects", () => ({ search: () => Promise.reject(new Error("down")) }));
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete page.GeoLeaf;
});

describe("a service that does not answer", () => {
    it.each(["mute", SILENT])(
        "%s is given 8 seconds, then the others are shown",
        async (silent) => {
            const fetchMock = vi.fn((_url: string, _init?: RequestInit) => never());
            vi.stubGlobal("fetch", fetchMock);
            const answer = searchWith(["local", silent]);
            expect(await within(answer, 7_999)).toBe("waiting");
            expect(await within(answer, 1)).toEqual([HERE]);
            for (const [, init] of fetchMock.mock.calls) expect(init?.signal?.aborted).toBe(true);
        }
    );

    it.each(["mute", SILENT])("%s alone ends the search too", async (silent) => {
        vi.stubGlobal("fetch", vi.fn(never));
        expect(await within(searchWith(silent), 8_000)).toEqual([]);
    });

    it.each(["throws", "rejects"])("a provider that %s is an empty answer", async (broken) => {
        expect(await within(searchWith(broken), 0)).toEqual([]);
        expect(await within(searchWith([broken, "local"]), 0)).toEqual([HERE]);
    });

    it("witness: a list that answers is not made to wait", async () => {
        expect(await within(searchWith(["local"]), 0)).toEqual([HERE]);
    });
});

describe("the search field", () => {
    const ask = vi.fn<IGeocodingProvider["search"]>();
    const field = (): HTMLElement =>
        document.querySelector<HTMLElement>(".gl-geocoding-field") ?? document.body;
    const input = (): HTMLInputElement | null => field().querySelector("input");
    async function type(text: string): Promise<AbortSignal | undefined> {
        const box = input();
        if (box) box.value = text;
        box?.dispatchEvent(new Event("input"));
        await vi.advanceTimersByTimeAsync(300);
        return ask.mock.lastCall?.[2];
    }
    const isLoading = (): boolean => field().className.includes("loading");

    beforeEach(() => void ask.mockReset().mockImplementation(never));

    it("gives up the search before, when another begins, and when it is emptied", async () => {
        const control = mountGeocodingControl({ search: ask }, {}, vi.fn());
        const first = await type("paris");
        expect(first?.aborted).toBe(false);
        const second = await type("paris 15");
        expect([first?.aborted, second?.aborted]).toEqual([true, false]);
        expect(isLoading()).toBe(true);
        await type("");
        expect(second?.aborted).toBe(true);
        expect(isLoading()).toBe(false);
        const third = await type("lyon");
        control.destroy();
        expect(third?.aborted).toBe(true);
    });

    it("shows nothing found when the provider fails, and rejects nothing", async () => {
        ask.mockRejectedValue(new Error("down"));
        const control = mountGeocodingControl({ search: ask }, {}, vi.fn());
        await type("paris");
        expect(document.querySelector(".gl-geocoding-status")?.textContent).toBe("Aucun résultat");
        expect(isLoading()).toBe(false);
        control.destroy();
    });
});

describe("a service that never stops sending", () => {
    const MIB = 1024 * 1024;
    const place = JSON.stringify({
        type: "FeatureCollection",
        features: [
            {
                type: "Feature",
                geometry: { type: "Point", coordinates: [2, 48] },
                properties: { label: "Here" },
            },
        ],
    });
    let sent = 0;
    /** A right answer after so many mebibytes of spaces, which a JSON parser skips. */
    function padded(mebibytes: number): Response {
        const spaces = new Uint8Array(MIB).fill(32);
        let left = mebibytes;
        return new Response(
            new ReadableStream<Uint8Array>({
                pull(controller) {
                    sent += MIB;
                    if (left-- > 0) return controller.enqueue(spaces);
                    controller.enqueue(new TextEncoder().encode(place));
                    controller.close();
                },
            })
        );
    }
    beforeEach(() => void (sent = 0));

    it.each(["nominatim", "photon", "addok", "https://own.example/s"])(
        "is cut over 5 MiB: %s",
        async (provider) => {
            vi.stubGlobal("fetch", async () => padded(40));
            expect(await within(searchWith(provider as never), 1000)).toEqual([]);
            expect(sent).toBeLessThan(9 * MIB);
        }
    );

    it("witness: a large answer under the ceiling is read", async () => {
        vi.stubGlobal("fetch", async () => padded(3));
        expect(await within(searchWith("photon"), 1000)).toMatchObject([{ label: "Here" }]);
    });
});

describe("a position that is not on Earth", () => {
    const collection = (coordinates: unknown, bbox?: unknown) => ({
        features: [
            {
                type: "Feature",
                geometry: { type: "Point", coordinates },
                properties: { label: "x" },
                ...(bbox !== undefined && { bbox }),
            },
        ],
    });
    async function read(coordinates: unknown, bbox?: unknown): Promise<GeocodingResult[]> {
        const answer = new Response(JSON.stringify(collection(coordinates, bbox)));
        vi.stubGlobal("fetch", async () => answer);
        return createProvider({ provider: "https://g.example/s" }).search("x", 5);
    }

    it.each([
        [[2, 95]],
        [[2, -90.1]],
        [[361, 48]],
        [[1e300, 48]],
        [["x", 48]],
        [[null, 48]],
        [[2, ""]],
    ])("%j is not a result", async (coordinates) => {
        expect(await read(coordinates)).toEqual([]);
    });

    it("brings a longitude past the antimeridian back within 180 degrees", async () => {
        expect(await read([181, 10])).toMatchObject([{ lng: -179, lat: 10 }]);
        expect(await read([-200, 10])).toMatchObject([{ lng: 160 }]);
        expect(await read([180, 90])).toMatchObject([{ lng: 180, lat: 90 }]);
    });

    it("keeps a result whose frame is wrong, without the frame", async () => {
        const [hit] = await read([2, 48], [1, 47, 3, 95]);
        expect(hit).toMatchObject({ lat: 48, lng: 2 });
        expect(hit).not.toHaveProperty("bounds");
    });

    it("applies to a registered provider", async () => {
        const wrong = [
            { label: "a", lat: 95, lng: 2 },
            { label: "b", lat: 48, lng: Number.NaN },
            { ...HERE, bounds: { north: 200, south: 0, east: 3, west: 1 } },
        ];
        registerProvider("wrong", () => ({ search: async () => wrong }));
        expect(await within(searchWith("wrong"), 0)).toEqual([HERE]);
        expect(await within(searchWith(["wrong"]), 0)).toEqual([HERE]);
    });
});
