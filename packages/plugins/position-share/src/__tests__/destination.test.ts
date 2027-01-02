/**
 * @security Where a position may go, how often, and who decides that it leaves by itself. Real
 * core list of origins on the other side of the seam; `fetch` and the geolocation are replaced.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sync } from "../../../../core/src/api/geoleaf.sync.js";
import { getPluginConfig, type PluginConfig } from "../config.js";
import { isEmitting, startEmission, stopEmission } from "../emitter.js";
import { getStatus } from "../emitter-status.js";
import { configureHost } from "../host-settings.js";
import { destroyLifecycle, initLifecycle } from "../lifecycle.js";
import { buildPublicApi } from "../public-api.js";

const HOST = "https://api.host.example";
const THIRD = "https://third.example";

let fetchMock: ReturnType<typeof vi.fn>;
let warn: ReturnType<typeof vi.fn>;
let warning: ReturnType<typeof vi.fn>;
let profile: Partial<PluginConfig>;

/** What a profile writes to share on its own, without a gesture. */
const AUTO: Partial<PluginConfig> = {
    enabled: true,
    mode: "auto",
    transport: "http",
    endpoint: `${THIRD}/positions`,
    positionSource: "watch",
    intervalMs: 1000,
    minDistanceM: 0,
};

beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    warn = vi.fn();
    warning = vi.fn();
    profile = AUTO;
    vi.stubGlobal("GeoLeaf", {
        Sync,
        Log: { warn, info: vi.fn() },
        _UINotifications: { warning },
        Config: {
            get: (key: string, fallback: unknown) =>
                key === "modules.position-share" ? profile : fallback,
        },
    });
    Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: {
            watchPosition: (ok: (p: unknown) => void) => {
                setTimeout(
                    () =>
                        ok({
                            coords: { latitude: 4.9, longitude: -52.3, accuracy: 5 },
                            timestamp: Date.now(),
                        }),
                    10
                );
                return 1;
            },
            clearWatch: () => undefined,
        },
    });
    initLifecycle();
});

afterEach(() => {
    destroyLifecycle();
    configureHost({ autoStart: true });
    Sync.setWriteOrigins(null);
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

/** The application boots, and a few periods pass. */
async function boot(ms = 3500): Promise<void> {
    document.dispatchEvent(new CustomEvent("geoleaf:app:ready"));
    await vi.advanceTimersByTimeAsync(ms);
}

const said = () => warn.mock.calls.flat().map(String);

describe("@security the origins the host lists", () => {
    it("a profile alone sends no position to an origin outside the list", async () => {
        Sync.setWriteOrigins([HOST]);
        await boot();
        expect(fetchMock).not.toHaveBeenCalled();
        expect(isEmitting()).toBe(false);
        expect(said().join(" ")).toContain(THIRD);
    });

    it("tells the user who pressed the button", () => {
        Sync.setWriteOrigins([HOST]);
        expect(startEmission(undefined, { fromUser: true })).toBe(false);
        expect(said().join(" ")).toContain("setWriteOrigins");
        expect(warning).toHaveBeenCalledOnce();
    });

    it("is judged at each send: a list set while sharing stops it", async () => {
        await boot();
        const before = fetchMock.mock.calls.length;
        expect(before).toBeGreaterThan(0);
        Sync.setWriteOrigins([HOST]);
        await vi.advanceTimersByTimeAsync(5000);
        expect(fetchMock).toHaveBeenCalledTimes(before);
        expect(getStatus()).toMatchObject({ state: "stopped", reason: "origin-refused" });
    });

    it("sends to a listed origin, without following a redirection", async () => {
        Sync.setWriteOrigins([THIRD]);
        await boot();
        expect(fetchMock.mock.calls[0]?.[0]).toBe(`${THIRD}/positions`);
        expect((fetchMock.mock.calls[0]?.[1] as RequestInit).redirect).toBe("error");
        expect(said().join(" ")).not.toContain("setWriteOrigins");
    });

    it("without a list, says once that the position leaves the page's origin", async () => {
        const endpoint = "https://said-once.example/p";
        profile = { ...AUTO, endpoint };
        await boot();
        stopEmission();
        startEmission();
        await vi.advanceTimersByTimeAsync(2000);
        expect(fetchMock.mock.calls.length).toBeGreaterThan(2);
        const lines = said().filter((line) => line.includes("https://said-once.example"));
        expect(lines).toHaveLength(1);
        expect(lines[0]).toContain("setWriteOrigins");
    });
});

describe("@security how often a position leaves", () => {
    it.each([
        [1, 1000],
        [999, 1000],
        [1000, 1000],
        [45000, 45000],
        [0, 30000],
        [-5, 30000],
        [Number.NaN, 30000],
        [Number.POSITIVE_INFINITY, 30000],
        ["10", 30000],
        [null, 30000],
        // Past what a timer holds, the browser would fire it without waiting.
        [2 ** 40, 2 ** 31 - 1],
    ])("an interval of %s is read as %s", (declared, read) => {
        profile = { ...AUTO, intervalMs: declared as number };
        expect(getPluginConfig().intervalMs).toBe(read);
    });

    it("sends about once a second at most", async () => {
        profile = { ...AUTO, intervalMs: 1 };
        await boot(3500);
        expect(fetchMock.mock.calls.length).toBeGreaterThan(0);
        expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(4);
    });
});

describe("@security the host's code keeps the sharing from starting by itself", () => {
    it.each(["watch", "control"] as const)("whatever the profile says (%s)", async (source) => {
        profile = { ...AUTO, positionSource: source };
        buildPublicApi().configure({ autoStart: false });
        await boot(12000);
        expect(fetchMock).not.toHaveBeenCalled();
        expect(isEmitting()).toBe(false);
    });

    it("said after the start, it stops what started by itself", async () => {
        document.dispatchEvent(new CustomEvent("geoleaf:app:ready"));
        expect(isEmitting()).toBe(true);
        buildPublicApi().configure({ autoStart: false });
        expect(isEmitting()).toBe(false);
        await vi.advanceTimersByTimeAsync(5000);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("leaves the button, and a sharing the user started", async () => {
        buildPublicApi().configure({ autoStart: false });
        await boot();
        expect(startEmission(undefined, { fromUser: true })).toBe(true);
        buildPublicApi().configure({ autoStart: false });
        expect(isEmitting()).toBe(true);
    });

    it("refuses a value that is not a boolean", () => {
        expect(() => configureHost({ autoStart: "no" as never })).toThrow(TypeError);
    });
});
