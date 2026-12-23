/**
 * Witness — a feed's address never reaches a log line with what it carries.
 *
 * ## What this file pins
 *
 * A real-time feed is often addressed with its key: in the query, in the path, or as the
 * userinfo of the URL. The sources wrote that address whole to the console on every failure —
 * a line per poll while the feed is down. They now go through the host's log (`GeoLeaf.Log`),
 * which redacts and honours the host's level; without it, they fall back to the console with
 * the address reduced to its origin and path.
 */
import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from "vitest";
import { PollingSource } from "../sources/polling-source.js";
import { SseSource } from "../sources/sse-source.js";
import { describeAddress, log } from "../log.js";

const FEED =
    "https://user:pw0rd@feed.example.test/v1/key/ABC123xyz/positions?appid=Zz91kQ&bbox=1,2#frag";
const SECRETS = ["pw0rd", "ABC123xyz", "Zz91kQ"];

type Carrier = { GeoLeaf?: unknown };
let spies: Record<"info" | "warn" | "error", MockInstance>;

/** Everything the console received, as one text. */
function consoleText(): string {
    return Object.values(spies)
        .flatMap((spy) => spy.mock.calls.flat())
        .map(String)
        .join(" ");
}

beforeEach(() => {
    spies = {
        info: vi.spyOn(console, "info").mockImplementation(() => {}),
        warn: vi.spyOn(console, "warn").mockImplementation(() => {}),
        error: vi.spyOn(console, "error").mockImplementation(() => {}),
    };
});

afterEach(() => {
    delete (globalThis as Carrier).GeoLeaf;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("describeAddress", () => {
    it("keeps the origin and the path, and drops what carries a key", () => {
        const out = describeAddress(FEED);
        for (const secret of SECRETS) expect(out).not.toContain(secret);
        expect(out).toContain("https://feed.example.test/v1/key/");
        expect(out).toContain("/positions");
        expect(out).not.toContain("bbox");
        expect(out).not.toContain("frag");
    });

    it("leaves a plain address as it is, and reduces a relative one the same way", () => {
        expect(describeAddress("https://feed.example.test/positions.json")).toBe(
            "https://feed.example.test/positions.json"
        );
        expect(describeAddress("data/bus.json?token=abc")).toBe("data/bus.json?…");
    });
});

describe("the sources — without the host's log", () => {
    it("a refused poll names the feed without its key", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("no", { status: 503 })));
        const source = new PollingSource(FEED, 60_000, "json");
        source.onData(() => {});
        source.start();
        await vi.waitFor(() => expect(spies.warn).toHaveBeenCalled());
        source.stop();

        for (const secret of SECRETS) expect(consoleText()).not.toContain(secret);
        expect(consoleText()).toContain("feed.example.test");
        expect(consoleText()).toContain("HTTP 503");
    });

    it("a transport error names the feed without its key, whatever the error says", async () => {
        const failure = new TypeError(`fetch failed for ${FEED}`);
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(failure));
        const source = new PollingSource(FEED, 60_000, "json");
        source.onData(() => {});
        source.start();
        await vi.waitFor(() => expect(spies.warn).toHaveBeenCalled());
        source.stop();

        for (const secret of SECRETS) expect(consoleText()).not.toContain(secret);
        expect(consoleText()).toContain("fetch failed");
    });

    it("an SSE source that cannot open says so without the key", () => {
        vi.stubGlobal("EventSource", undefined);
        expect(new SseSource(FEED).start()).toBe(false);
        for (const secret of SECRETS) expect(consoleText()).not.toContain(secret);
        expect(consoleText()).toContain("feed.example.test");
    });
});

describe("the sources — with the host's log", () => {
    it("write to it and leave the console alone", async () => {
        const host = { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() };
        (globalThis as Carrier).GeoLeaf = { Log: host };
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("no", { status: 500 })));
        const source = new PollingSource(FEED, 60_000, "json");
        source.onData(() => {});
        source.start();
        await vi.waitFor(() => expect(host.warn).toHaveBeenCalled());
        source.stop();

        expect(spies.warn).not.toHaveBeenCalled();
        const line = host.warn.mock.calls.flat().map(String).join(" ");
        for (const secret of SECRETS) expect(line).not.toContain(secret);
    });

    it("`log` falls back to the console when the host has no such method", () => {
        (globalThis as Carrier).GeoLeaf = { Log: {} };
        log.error("[realtime-layer] plain");
        expect(spies.error).toHaveBeenCalledWith("[realtime-layer] plain");
    });
});
