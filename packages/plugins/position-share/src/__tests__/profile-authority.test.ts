/**
 * What a profile cannot decide alone: where a position goes (an `https:` address without
 * credentials), whether a sharing that starts by itself is shown, and how long this browser keeps
 * the same identifier.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { validateConfig, type PluginConfig } from "../config.js";
import type { PositionPayload } from "../transports/contract.js";

// Each case loads the plugin's modules afresh: the emitter, the identifier and what the host set
// are module state.
let startEmission: typeof import("../emitter.js").startEmission;
let stopEmission: typeof import("../emitter.js").stopEmission;
let isEmitting: typeof import("../emitter.js").isEmitting;
let forgetSharedPosition: typeof import("../emitter.js").forgetSharedPosition;
let getStatus: typeof import("../emitter-status.js").getStatus;
let isIndicatorVisible: typeof import("../indicator.js").isIndicatorVisible;
let registerTransport: typeof import("../transports/registry.js").registerTransport;
let buildPublicApi: typeof import("../public-api.js").buildPublicApi;
let getClientId: typeof import("../client-id.js").getClientId;

async function freshModules(): Promise<void> {
    vi.resetModules();
    ({ startEmission, stopEmission, isEmitting, forgetSharedPosition } =
        await import("../emitter.js"));
    ({ getStatus } = await import("../emitter-status.js"));
    ({ isIndicatorVisible } = await import("../indicator.js"));
    ({ registerTransport } = await import("../transports/registry.js"));
    ({ buildPublicApi } = await import("../public-api.js"));
    ({ getClientId } = await import("../client-id.js"));
}

const T0 = 1_700_000_000_000;
const DAY = 24 * 60 * 60 * 1000;
let sent: PositionPayload[];
let store: Map<string, string>;

function cfg(over: Partial<PluginConfig> = {}): PluginConfig {
    return {
        enabled: true,
        mode: "manual",
        transport: "probe",
        endpoint: "https://example.test/positions",
        intervalMs: 30_000,
        minDistanceM: 10,
        showButton: true,
        receive: { enabled: false },
        ...over,
    };
}

beforeEach(async () => {
    // The clock is frozen: an age is never read from the machine's.
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    // A storage of the test's own — a spy on `Storage.prototype` does not bite under jsdom.
    store = new Map();
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, String(value)),
        removeItem: (key: string) => void store.delete(key),
    });
    await freshModules();
    sent = [];
    registerTransport("probe", () => ({
        send: async (p: PositionPayload) => {
            sent.push(p);
        },
    }));
    (globalThis as Record<string, unknown>).GeoLeaf = {
        Geolocation: {
            getState: () => ({
                active: true,
                userPosition: { lat: 48.85, lng: 2.35, timestamp: T0 },
            }),
        },
        _UINotifications: { warning: vi.fn(), error: vi.fn(), info: vi.fn(), success: vi.fn() },
    };
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
});

afterEach(() => {
    stopEmission();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete (globalThis as Record<string, unknown>).GeoLeaf;
    vi.restoreAllMocks();
});

describe("the address a position is posted to", () => {
    const keysOf = (endpoint: unknown): string[] =>
        validateConfig(cfg({ transport: "http", endpoint: endpoint as string })).map((p) => p.key);

    it("accepts an https address", () => {
        expect(keysOf("https://example.test/positions?zone=1")).toEqual([]);
    });

    it.each([
        ["plain http", "http://example.test/positions"],
        ["a websocket address", "wss://example.test/positions"],
        ["a script address", "javascript:alert(1)"],
        ["a data address", "data:text/plain,x"],
        ["an address without a scheme", "//example.test/positions"],
        ["a relative address", "/api/positions"],
        ["credentials in the address", "https://user:secret@example.test/positions"],
        ["a user name alone", "https://user@example.test/positions"],
        ["an address that cannot be read", "https://"],
        ["https in another case, which a strict prefix refuses", "HTTPS://example.test/p"],
    ])("refuses %s", (_label, endpoint) => {
        expect(keysOf(endpoint)).toEqual(["endpoint"]);
    });

    it("never repeats the credentials it refuses", () => {
        const problems = validateConfig(
            cfg({ transport: "http", endpoint: "https://user:secret@example.test/positions" })
        );
        expect(JSON.stringify(problems)).not.toContain("secret");
    });

    it("does not start the emitter towards a refused address", () => {
        expect(startEmission(cfg({ transport: "http", endpoint: "http://example.test/p" }))).toBe(
            false
        );
        expect(isEmitting()).toBe(false);
    });

    it("leaves a transport of the host's own to judge its address", () => {
        expect(validateConfig(cfg({ transport: "probe", endpoint: "/api/positions" }))).toEqual([]);
    });
});

describe("a sharing that starts by itself is shown", () => {
    it("auto mode: the profile cannot hide the badge", async () => {
        startEmission(cfg({ mode: "auto", showBadge: false }));
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toHaveLength(1);
        expect(isIndicatorVisible()).toBe(true);
    });

    it("auto mode: the host's code can, through the plugin's API", async () => {
        buildPublicApi().configure({ showBadge: false });
        startEmission(cfg({ mode: "auto" }));
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toHaveLength(1);
        expect(isIndicatorVisible()).toBe(false);
    });

    it("manual mode: the profile's `showBadge: false` is still honoured", async () => {
        startEmission(cfg({ mode: "manual", showBadge: false }));
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toHaveLength(1);
        expect(isIndicatorVisible()).toBe(false);
    });

    it("the host's `showBadge: true` does not override a manual profile that hides it", async () => {
        buildPublicApi().configure({ showBadge: true });
        startEmission(cfg({ mode: "manual", showBadge: false }));
        await vi.advanceTimersByTimeAsync(0);
        expect(isIndicatorVisible()).toBe(false);
    });

    it("refuses a host setting that is not what it says", () => {
        const api = buildPublicApi();
        expect(() => api.configure({ showBadge: "no" as never })).toThrow(TypeError);
        expect(() => api.configure({ clientIdLifetimeMs: 0 })).toThrow(TypeError);
        expect(() => api.configure({ clientIdLifetimeMs: Number.NaN })).toThrow(TypeError);
    });
});

describe("the identifier does not last for ever", () => {
    it("is the same for thirty days, then a new one", () => {
        const first = getClientId();
        vi.setSystemTime(T0 + 30 * DAY - 1);
        expect(getClientId()).toBe(first);
        vi.setSystemTime(T0 + 30 * DAY);
        const second = getClientId();
        expect(second).not.toBe(first);
        expect(second.startsWith("loc:")).toBe(true);
        expect([...store.values()]).not.toContain(first);
    });

    it("expires across a reload too: the age is kept with the identifier", async () => {
        const first = getClientId();
        await freshModules();
        vi.setSystemTime(T0 + 10 * DAY);
        expect(getClientId()).toBe(first);
        await freshModules();
        vi.setSystemTime(T0 + 31 * DAY);
        expect(getClientId()).not.toBe(first);
    });

    it("an identifier kept by an earlier version starts its thirty days now", async () => {
        store.set("geoleaf.position-share.clientId", "loc:legacy");
        expect(getClientId()).toBe("loc:legacy");
        vi.setSystemTime(T0 + 29 * DAY);
        expect(getClientId()).toBe("loc:legacy");
        vi.setSystemTime(T0 + 30 * DAY);
        expect(getClientId()).not.toBe("loc:legacy");
    });

    it("a stored age that is not a past moment is not believed", () => {
        store.set("geoleaf.position-share.clientId", "loc:forged");
        store.set("geoleaf.position-share.clientIdMintedAt", String(T0 + 3650 * DAY));
        expect(getClientId()).toBe("loc:forged");
        vi.setSystemTime(T0 + 30 * DAY);
        expect(getClientId()).not.toBe("loc:forged");
    });

    it("lasts what the host's code says", () => {
        buildPublicApi().configure({ clientIdLifetimeMs: DAY });
        const first = getClientId();
        vi.setSystemTime(T0 + DAY - 1);
        expect(getClientId()).toBe(first);
        vi.setSystemTime(T0 + DAY);
        expect(getClientId()).not.toBe(first);
    });

    it("a running emitter sends the new identifier once the old one has expired", async () => {
        startEmission(cfg({ resendAfterMs: 60_000 }));
        await vi.advanceTimersByTimeAsync(0);
        const first = sent[0]?.clientId;
        await vi.advanceTimersByTimeAsync(31 * DAY);
        const last = sent.at(-1)?.clientId;
        expect(first).toBeDefined();
        expect(last).toBeDefined();
        expect(last).not.toBe(first);
    });
});

describe("forgetting the identifier stops what was leaving under it", () => {
    it("stops a running emitter, and says why", async () => {
        const api = buildPublicApi();
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        const before = sent.length;
        expect(isEmitting()).toBe(true);

        api.clearClientId();

        expect(isEmitting()).toBe(false);
        expect(getStatus()).toMatchObject({ state: "stopped", reason: "identifier-cleared" });
        await vi.advanceTimersByTimeAsync(120_000);
        expect(sent).toHaveLength(before);
        expect(store.size).toBe(0);
    });

    it("leaves running an emitter whose profile sends no identifier", async () => {
        startEmission(cfg({ sendClientId: false }));
        await vi.advanceTimersByTimeAsync(0);
        buildPublicApi().clearClientId();
        expect(isEmitting()).toBe(true);
        expect(sent[0]?.clientId).toBeUndefined();
    });

    it("forgetting the DEVICE stops it too, and erases the identifier", async () => {
        startEmission(cfg({ sendClientId: false }));
        await vi.advanceTimersByTimeAsync(0);
        const before = sent.length;
        expect(isEmitting()).toBe(true);

        forgetSharedPosition();

        expect(isEmitting()).toBe(false);
        expect(getStatus()).toMatchObject({ state: "stopped", reason: "identifier-cleared" });
        await vi.advanceTimersByTimeAsync(120_000);
        expect(sent).toHaveLength(before);
        expect(store.size).toBe(0);
    });

    it("without a running emitter, only forgets", () => {
        const api = buildPublicApi();
        const first = api.getClientId();
        api.clearClientId();
        expect(getStatus().state).toBe("idle");
        expect(api.getClientId()).not.toBe(first);
    });
});
