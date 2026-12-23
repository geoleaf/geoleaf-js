/**
 * @geoleaf-plugins/position-share — emission loop
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { startEmission, stopEmission, toggleEmission, isEmitting } from "../emitter.js";
import { registerTransport } from "../transports/registry.js";
import { isIndicatorVisible } from "../indicator.js";
import type { PluginConfig } from "../config.js";

/** Installs a fake `GeoLeaf.Geolocation` reporting the given state. */
function setGeolocation(
    active: boolean,
    userPosition: { lat: number; lng: number; timestamp?: number } | null
): void {
    (globalThis as Record<string, unknown>).GeoLeaf = {
        Geolocation: { getState: () => ({ active, userPosition }) },
    };
}

function cfg(over: Partial<PluginConfig> = {}): PluginConfig {
    return {
        enabled: true,
        mode: "manual",
        transport: "test-emit",
        endpoint: "https://example.test/positions",
        intervalMs: 1000,
        minDistanceM: 10,
        showButton: true,
        receive: { enabled: false },
        ...over,
    };
}

let sent: unknown[];
let sendMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
    vi.useFakeTimers();
    sent = [];
    sendMock = vi.fn(async (p: unknown) => {
        sent.push(p);
    });
    registerTransport("test-emit", () => ({ send: sendMock as never }));
    setGeolocation(true, { lat: 48.85, lng: 2.35, timestamp: 1_700_000_000_000 });
});

afterEach(() => {
    stopEmission();
    vi.useRealTimers();
    delete (globalThis as Record<string, unknown>).GeoLeaf;
    vi.restoreAllMocks();
});

describe("startEmission", () => {
    it("refuses to start when `enabled` is false", () => {
        expect(startEmission(cfg({ enabled: false }))).toBe(false);
        expect(isEmitting()).toBe(false);
    });

    it('refuses to start in mode "off"', () => {
        expect(startEmission(cfg({ mode: "off" }))).toBe(false);
    });

    it("refuses to start when the configuration cannot produce a transport", () => {
        expect(startEmission(cfg({ transport: "http", endpoint: undefined }))).toBe(false);
    });

    it("refuses to start when no factory answers to the transport key", () => {
        expect(startEmission(cfg({ transport: "nobody-registered-this" }))).toBe(false);
    });

    // Waiting a full period before the first sample makes the feature look broken at exactly
    // the moment someone switches it on to check that it works.
    it("emits once immediately, without waiting a period", async () => {
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    it("emits again on each interval when the user has moved", async () => {
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);

        setGeolocation(true, { lat: 48.86, lng: 2.35, timestamp: 1_700_000_060_000 });
        await vi.advanceTimersByTimeAsync(1000);

        expect(sendMock).toHaveBeenCalledTimes(2);
    });
});

describe("the guards that keep samples off the wire", () => {
    it("emits nothing while the GPS watch is inactive", async () => {
        setGeolocation(false, { lat: 48.85, lng: 2.35 });
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(2000);
        expect(sendMock).not.toHaveBeenCalled();
    });

    it("emits nothing when there is no fix yet", async () => {
        setGeolocation(true, null);
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(2000);
        expect(sendMock).not.toHaveBeenCalled();
    });

    it("does not re-emit a position that has not moved", async () => {
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        expect(sendMock).toHaveBeenCalledTimes(1);

        // Same coordinates, three more cycles.
        await vi.advanceTimersByTimeAsync(3000);
        expect(sendMock).toHaveBeenCalledTimes(1);
    });
});

describe("a rejected send", () => {
    // No queue, deliberately: a position is perishable, and replaying it later publishes a
    // false fact about where someone is.
    it("drops the sample instead of queueing it, and keeps the loop alive", async () => {
        sendMock.mockRejectedValue(new Error("backend down"));
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);

        setGeolocation(true, { lat: 48.87, lng: 2.35 });
        await vi.advanceTimersByTimeAsync(1000);

        // Two attempts, nothing accumulated, loop still running.
        expect(sendMock).toHaveBeenCalledTimes(2);
        expect(sent).toHaveLength(0);
        expect(isEmitting()).toBe(true);
    });
});

describe("stop and toggle", () => {
    it("stops the loop and is idempotent", async () => {
        startEmission(cfg());
        expect(isEmitting()).toBe(true);
        stopEmission();
        stopEmission();
        expect(isEmitting()).toBe(false);
    });

    it("calls close() on the transport when stopping", () => {
        const close = vi.fn();
        registerTransport("test-close", () => ({ send: async () => {}, close }));
        startEmission(cfg({ transport: "test-close" }));
        stopEmission();
        expect(close).toHaveBeenCalledTimes(1);
    });

    it("toggling from a running loop stops it", () => {
        startEmission(cfg());
        expect(toggleEmission()).toBe(false);
        expect(isEmitting()).toBe(false);
    });
});

describe("startEmission refuses what it cannot carry out, and says so", () => {
    /** Installs introspection rows on the fake global, and a notifications double. */
    function withCapabilities(rows: { id: string; embarked: boolean; enabled: boolean }[]) {
        const g = (globalThis as Record<string, any>).GeoLeaf;
        g.Introspection = { getCapabilityStatus: () => rows };
        const warning = vi.fn();
        g._UINotifications = { warning, error: vi.fn(), info: vi.fn(), success: vi.fn() };
        return warning;
    }

    it("without the geolocation capability, the button is refused on screen and nothing starts", () => {
        const warning = withCapabilities([{ id: "legend", embarked: true, enabled: true }]);
        expect(startEmission(cfg(), { fromUser: true })).toBe(false);
        expect(isEmitting()).toBe(false);
        expect(warning).toHaveBeenCalledTimes(1);
    });

    it("with the websocket transport and no connected channel, nothing starts", () => {
        const warning = withCapabilities([{ id: "geolocation", embarked: true, enabled: true }]);
        registerTransport("websocket", () => ({ send: async () => {} }));
        expect(
            startEmission(cfg({ transport: "websocket", channel: "pos" }), { fromUser: true })
        ).toBe(false);
        expect(isEmitting()).toBe(false);
        expect(warning).toHaveBeenCalledTimes(1);
    });

    it("with the http transport and no endpoint, the button is refused on screen — a start by program only logs", () => {
        const warning = withCapabilities([{ id: "geolocation", embarked: true, enabled: true }]);
        const g = (globalThis as Record<string, any>).GeoLeaf;
        g.I18n = { getLabel: (key: string) => `label:${key}` };
        const noEndpoint = cfg({ transport: "http" });
        delete noEndpoint.endpoint;

        expect(startEmission(noEndpoint)).toBe(false);
        expect(warning).not.toHaveBeenCalled();

        expect(startEmission(noEndpoint, { fromUser: true })).toBe(false);
        expect(isEmitting()).toBe(false);
        expect(warning).toHaveBeenCalledTimes(1);
        expect(warning).toHaveBeenCalledWith("label:position-share.error.notConfigured");
    });

    it("with a transport nobody registered, the button is refused on screen too", () => {
        const warning = withCapabilities([{ id: "geolocation", embarked: true, enabled: true }]);
        expect(startEmission(cfg({ transport: "nobody" }), { fromUser: true })).toBe(false);
        expect(warning).toHaveBeenCalledTimes(1);
    });

    it("the button starts what `enabled: false` keeps from starting at boot", () => {
        // For this plugin `enabled` means « emit from the boot »; the button is the switch.
        expect(startEmission(cfg({ enabled: false }))).toBe(false);
        expect(startEmission(cfg({ enabled: false }), { fromUser: true })).toBe(true);
        expect(isEmitting()).toBe(true);
    });

    it("mode off refuses the button too", () => {
        const warning = withCapabilities([{ id: "geolocation", embarked: true, enabled: true }]);
        expect(startEmission(cfg({ mode: "off" }), { fromUser: true })).toBe(false);
        expect(warning).toHaveBeenCalledTimes(1);
    });

    it("the badge waits for a fix — a watch still off announces nothing", async () => {
        setGeolocation(false, null);
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        expect(isIndicatorVisible()).toBe(false);
        stopEmission();
        // Witness: with a fix, the same start raises it.
        setGeolocation(true, { lat: 48.85, lng: 2.35 });
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        expect(isIndicatorVisible()).toBe(true);
    });

    it("🛑 the badge comes down when the GPS stops — nothing leaves any more", async () => {
        // Raised with the first fix, it stayed up once the user switched the GPS off from the
        // core's control: « sharing my position » over a loop that emits nothing.
        setGeolocation(true, { lat: 48.85, lng: 2.35 });
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        expect(isIndicatorVisible()).toBe(true);
        setGeolocation(false, null);
        await vi.advanceTimersByTimeAsync(1000);
        expect(isIndicatorVisible()).toBe(false);
        // And back up with the next fix.
        setGeolocation(true, { lat: 48.86, lng: 2.35 });
        await vi.advanceTimersByTimeAsync(1000);
        expect(isIndicatorVisible()).toBe(true);
    });
});
