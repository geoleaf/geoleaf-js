/**
 * An isochrone request never stays in a cache: its address carries the point the user chose,
 * and the core's service worker keeps what it lets through unless the request says `no-store`.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { fetchIsochroneJson } from "../providers/http.js";

describe("isochrone engine — the request is not kept", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("asks with no-store", async () => {
        const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
        vi.stubGlobal("fetch", fetchMock);
        await fetchIsochroneJson(
            "https://engine.example/isochrone?json=%7B%7D",
            new AbortController().signal,
            5000
        );
        expect((fetchMock.mock.calls[0]?.[1] as RequestInit).cache).toBe("no-store");
    });
});
