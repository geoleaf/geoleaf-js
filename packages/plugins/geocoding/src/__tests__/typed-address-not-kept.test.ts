/**
 * What the user types never stays in a cache: every provider asks with `cache: "no-store"`.
 *
 * The core's service worker keeps the answers it lets through, keyed by their address — and a
 * geocoding address CARRIES the typed text. Only a `no-store` request passes it untouched.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { AddokProvider, NominatimProvider, PhotonProvider, CustomProvider } from "../provider.js";

const EMPTY = { type: "FeatureCollection", features: [] };

/** Runs one search and returns the init the provider handed to `fetch`. */
async function initOf(provider: {
    search(q: string, n: number): Promise<unknown>;
}): Promise<RequestInit | undefined> {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => EMPTY });
    vi.stubGlobal("fetch", fetchMock);
    await provider.search("12 rue des Lilas", 5);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    return fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
}

describe("geocoding providers — the typed address is not kept", () => {
    afterEach(() => vi.unstubAllGlobals());

    it.each([
        ["Addok", () => new AddokProvider()],
        ["Nominatim", () => new NominatimProvider()],
        ["Photon", () => new PhotonProvider()],
        ["custom", () => new CustomProvider("https://geo.example/search")],
    ])("%s asks with no-store", async (_name, make) => {
        expect((await initOf(make()))?.cache).toBe("no-store");
    });
});
