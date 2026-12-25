/**
 * polling-source.test.ts — tests for PollingSource, including fallbackUrl behavior.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PollingSource } from "../sources/polling-source.js";

function okJson(body: unknown): Response {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
    });
}

function errResp(status: number): Response {
    return new Response("error", { status });
}

describe("PollingSource", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        // Silence expected warnings during failure-path tests
        vi.spyOn(console, "warn").mockImplementation(() => {});
        vi.spyOn(console, "info").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    // ── happy path ───────────────────────────────────────────────────────────

    it("emits primary payload on 200", async () => {
        const fetchMock = vi.fn().mockResolvedValue(okJson({ foo: 1 }));
        vi.stubGlobal("fetch", fetchMock);
        const handler = vi.fn();

        const src = new PollingSource("https://primary/data", 5000, "json");
        src.onData(handler);
        src.start();

        await vi.advanceTimersByTimeAsync(0);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        // ⚠️ Loosened on 17/08/2026: the call now carries a second argument
        // `{ signal }` — the cancellation carried by `stop()`. The
        // single-argument assertion locked the call's SHAPE, not its
        // behaviour. It is **strengthened** rather than loosened: we check
        // the URL AND the signal's presence.
        expect(fetchMock).toHaveBeenCalledWith(
            "https://primary/data",
            expect.objectContaining({ signal: expect.any(AbortSignal) })
        );
        expect(handler).toHaveBeenCalledWith({ foo: 1 }, false);

        src.stop();
    });

    it("hands a third-party decoder the raw TEXT of a non-JSON response", async () => {
        // `registerDecoder` advertises « a proprietary format »: over polling it only ever got
        // parsed JSON, so a non-JSON feed could not be decoded at all.
        const body = "BUS;12;48.85;2.35";
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "text/plain" }),
            text: async () => body,
            json: async () => {
                throw new SyntaxError("not JSON");
            },
        });
        vi.stubGlobal("fetch", fetchMock);
        const handler = vi.fn();

        const src = new PollingSource("https://primary/data", 5000, "csv-feed");
        src.onData(handler);
        src.start();
        await vi.advanceTimersByTimeAsync(0);
        expect(handler).toHaveBeenCalledWith(body, false);
        src.stop();
    });

    // ── fallback: primary fails, fallback succeeds, snapshot emitted once ────

    it("falls back to fallbackUrl on HTTP error, emits snapshot once", async () => {
        const fetchMock = vi
            .fn()
            .mockImplementation((url: string) =>
                url === "https://primary/data"
                    ? Promise.resolve(errResp(500))
                    : Promise.resolve(okJson({ snapshot: true }))
            );
        vi.stubGlobal("fetch", fetchMock);
        const handler = vi.fn();

        const src = new PollingSource("https://primary/data", 5000, "json", "/data/snap.geojson");
        src.onData(handler);
        src.start();

        // First tick: primary 500 → fallback 200 → handler called once
        await vi.advanceTimersByTimeAsync(0);
        expect(handler).toHaveBeenCalledTimes(1);
        expect(handler).toHaveBeenCalledWith({ snapshot: true }, true);
        expect(fetchMock).toHaveBeenCalledTimes(2);

        // Second tick: primary still 500 → fallback NOT re-emitted
        await vi.advanceTimersByTimeAsync(5000);
        expect(handler).toHaveBeenCalledTimes(1); // no additional call
        // primary was re-tried but fallback was not fetched again
        const calls = fetchMock.mock.calls.map((c) => c[0]);
        expect(calls.filter((u) => u === "/data/snap.geojson")).toHaveLength(1);

        src.stop();
    });

    // ── recovery: once the primary answered, the snapshot is out of the game ──

    it("🛑 never serves the fallback again once the primary has answered", async () => {
        let primaryStatus: "down" | "up" = "down";
        const fetchMock = vi.fn().mockImplementation((url: string) => {
            if (url === "https://primary/data") {
                return primaryStatus === "up"
                    ? Promise.resolve(okJson({ primary: true }))
                    : Promise.resolve(errResp(500));
            }
            return Promise.resolve(okJson({ snapshot: true }));
        });
        vi.stubGlobal("fetch", fetchMock);
        const handler = vi.fn();

        const src = new PollingSource("https://primary/data", 5000, "json", "/data/snap.geojson");
        src.onData(handler);
        src.start();

        await vi.advanceTimersByTimeAsync(0);
        expect(handler).toHaveBeenLastCalledWith({ snapshot: true }, true);

        // Primary recovers
        primaryStatus = "up";
        await vi.advanceTimersByTimeAsync(5000);
        expect(handler).toHaveBeenLastCalledWith({ primary: true }, false);

        // Primary goes down again: a snapshot would put older values over what was received.
        primaryStatus = "down";
        await vi.advanceTimersByTimeAsync(5000);
        expect(handler).toHaveBeenLastCalledWith({ primary: true }, false);
        expect(handler).toHaveBeenCalledTimes(2);

        src.stop();
    });

    // ── no fallback configured ───────────────────────────────────────────────

    it("does not attempt fallback when fallbackUrl is undefined", async () => {
        const fetchMock = vi.fn().mockResolvedValue(errResp(500));
        vi.stubGlobal("fetch", fetchMock);
        const handler = vi.fn();

        const src = new PollingSource("https://primary/data", 5000, "json");
        src.onData(handler);
        src.start();

        await vi.advanceTimersByTimeAsync(0);
        expect(handler).not.toHaveBeenCalled();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        // Same loosening as above, same motive.
        expect(fetchMock).toHaveBeenCalledWith(
            "https://primary/data",
            expect.objectContaining({ signal: expect.any(AbortSignal) })
        );

        src.stop();
    });

    // ── network throw triggers fallback ──────────────────────────────────────

    it("falls back when primary throws a network error", async () => {
        const fetchMock = vi.fn().mockImplementation((url: string) => {
            if (url === "https://primary/data") {
                return Promise.reject(new TypeError("network failure"));
            }
            return Promise.resolve(okJson({ snapshot: true }));
        });
        vi.stubGlobal("fetch", fetchMock);
        const handler = vi.fn();

        const src = new PollingSource("https://primary/data", 5000, "json", "/data/snap.geojson");
        src.onData(handler);
        src.start();

        await vi.advanceTimersByTimeAsync(0);
        expect(handler).toHaveBeenCalledWith({ snapshot: true }, true);

        src.stop();
    });

    // ── outage: said once, and only when it is one ───────────────────────────

    describe("outage", () => {
        function feed() {
            const state = { up: true };
            const fetchMock = vi.fn(async () =>
                state.up ? okJson({ primary: true }) : errResp(503)
            );
            vi.stubGlobal("fetch", fetchMock);
            const outage = vi.fn();
            const src = new PollingSource("https://primary/data", 5000, "json");
            src.onData(vi.fn());
            src.onOutage(outage);
            return { state, outage, src };
        }

        it("is reported once per outage, not once per attempt", async () => {
            const { state, outage, src } = feed();
            src.start();
            await vi.advanceTimersByTimeAsync(0);
            expect(outage).not.toHaveBeenCalled();
            state.up = false;
            await vi.advanceTimersByTimeAsync(15_000);
            expect(outage).toHaveBeenCalledTimes(1);
            state.up = true;
            await vi.advanceTimersByTimeAsync(5000);
            state.up = false;
            await vi.advanceTimersByTimeAsync(10_000);
            expect(outage).toHaveBeenCalledTimes(2);
            src.stop();
        });

        it("is left to the device when it has no network", async () => {
            const { state, outage, src } = feed();
            state.up = false;
            vi.stubGlobal("navigator", { onLine: false });
            src.start();
            await vi.advanceTimersByTimeAsync(5000);
            expect(outage).not.toHaveBeenCalled();
            // Back online and still refused: that is the source's own.
            vi.stubGlobal("navigator", { onLine: true });
            await vi.advanceTimersByTimeAsync(5000);
            expect(outage).toHaveBeenCalledTimes(1);
            src.stop();
        });

        it("is not reported, nor covered by the fallback, for a request the stop cancelled", async () => {
            const handler = vi.fn();
            const outage = vi.fn();
            const fetchMock = vi.fn(
                (_url: string, init?: RequestInit) =>
                    new Promise((_resolve, reject) => {
                        init?.signal?.addEventListener("abort", () =>
                            reject(new DOMException("aborted", "AbortError"))
                        );
                    })
            );
            vi.stubGlobal("fetch", fetchMock);
            const src = new PollingSource("https://primary/data", 5000, "json", "/snap.geojson");
            src.onData(handler);
            src.onOutage(outage);
            src.start();
            src.stop();
            await vi.advanceTimersByTimeAsync(0);
            expect(outage).not.toHaveBeenCalled();
            expect(fetchMock).toHaveBeenCalledTimes(1);
        });
    });
});
