/**
 * A route request never stays in a cache: its address or body carries where the user is and
 * where they go, and the core's service worker keeps what it lets through unless the request
 * says `no-store`.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { askRoute } from "../providers/http.js";

describe("routing engines — the request is not kept", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("asks with no-store, whatever the caller's init", async () => {
        const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
        vi.stubGlobal("fetch", fetchMock);
        await askRoute({
            url: "https://engine.example/route/v1/driving/2.3,48.8;2.4,48.9",
            init: { method: "GET", cache: "force-cache" },
            timeoutMs: 1000,
            classify: () => null,
            read: () => "malformed",
        });
        expect((fetchMock.mock.calls[0]?.[1] as RequestInit).cache).toBe("no-store");
    });
});
