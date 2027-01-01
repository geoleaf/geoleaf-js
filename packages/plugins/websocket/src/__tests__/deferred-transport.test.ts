/**
 * deferred-transport.test.ts — a transport fetched on demand: what happens before it is there,
 * when it cannot be fetched, and when nobody wants it any more.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildPublicApi } from "../public-api.js";
import { registerTransport } from "../transports/transport-registry.js";
import { MockTransport } from "../../test-utils/mock-transport.js";

const api = buildPublicApi();
const config = { transport: "late", url: "wss://x", reconnect: { initialDelayMs: 5 } };
let failed: unknown[] = [];
const keep = (e: Event): void => void failed.push(e instanceof CustomEvent ? e.detail : null);

beforeEach(() => {
    failed = [];
    document.addEventListener("geoleaf:ws:failed", keep);
});
afterEach(() => {
    api.destroy();
    document.removeEventListener("geoleaf:ws:failed", keep);
});

describe("a transport whose factory answers with a promise", () => {
    it("connects once it is there, with the channels asked for meanwhile", async () => {
        const inner = new MockTransport();
        registerTransport("late", () => Promise.resolve(inner));
        const received = vi.fn();
        const ready = api.init(config);
        expect(api.state).toBe("connecting");
        api.subscribe("levels", received);
        api.send("hello", 1);
        await ready;
        expect(api.state).toBe("connected");
        inner.simulateMessage("levels", { id: 1 });
        expect(received).toHaveBeenCalledWith({ id: 1 });
        expect(inner.sentMessages).toEqual([{ channel: "hello", payload: 1 }]);
    });

    it("opens nothing when the plugin is stopped during the download", async () => {
        const inner = new MockTransport();
        const connect = vi.spyOn(inner, "connect");
        let arrive: (t: MockTransport) => void = () => undefined;
        registerTransport("late", () => new Promise<MockTransport>((r) => (arrive = r)));
        const ready = api.init(config);
        api.destroy();
        arrive(inner);
        await ready;
        expect(connect).not.toHaveBeenCalled();
        expect(api.state).toBe("disconnected");
    });

    it("asks again after a download that failed, and says so when it gives up", async () => {
        const inner = new MockTransport();
        const load = vi
            .fn<() => Promise<MockTransport>>()
            .mockRejectedValueOnce(new Error("offline"))
            .mockResolvedValue(inner);
        registerTransport("late", load);
        await api.init(config);
        expect(api.state).toBe("reconnecting");
        await vi.waitFor(() => expect(api.state).toBe("connected"));
        expect(load).toHaveBeenCalledTimes(2);

        registerTransport("late", () => Promise.reject(new Error("offline")));
        await api.init({ ...config, reconnect: { initialDelayMs: 1, maxRetries: 1 } });
        await vi.waitFor(() => expect(api.state).toBe("failed"));
        expect(failed).toHaveLength(1);
    });
});
