/**
 * unsettled-server.test.ts — what a server, a broker or a profile the application does not control
 * may make the plugin do: reconnect forever, travel in clear, evict a subscriber, fill the memory.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropReport } from "../drop-report.js";
import { buildPublicApi, type GeoLeafWsApi } from "../public-api.js";
import { validateConfig, type WsPluginConfig } from "../config.js";
import { NativeWsTransport } from "../transports/native-ws.transport.js";
import { registerTransport } from "../transports/transport-registry.js";
import { MockTransport } from "../../test-utils/mock-transport.js";

let transport: MockTransport;
registerTransport("unsettled", () => (transport = new MockTransport()));

const CONFIG: WsPluginConfig = {
    transport: "unsettled",
    url: "wss://test.example.com",
    reconnect: { initialDelayMs: 1000, maxDelayMs: 30_000, maxRetries: 3 },
};

let api: GeoLeafWsApi;
/** Every event of the plugin heard during a test, by name. */
let heard: Array<{ type: string; detail: Record<string, unknown> }>;
const NAMES = [
    "reconnecting",
    "failed",
    "channel-refused",
    "channel-unsubscribed",
    "message-dropped",
];
const hear = (e: Event): void => {
    const detail = (e as CustomEvent<Record<string, unknown>>).detail;
    heard.push({ type: e.type.replace("geoleaf:ws:", ""), detail });
};
const named = (type: string): Record<string, unknown>[] =>
    heard.filter((e) => e.type === type).map((e) => e.detail);

beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    api = buildPublicApi();
    heard = [];
    for (const name of NAMES) document.addEventListener(`geoleaf:ws:${name}`, hear);
});

afterEach(() => {
    api.destroy();
    for (const name of NAMES) document.removeEventListener(`geoleaf:ws:${name}`, hear);
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("a server that accepts, then closes", () => {
    it("is given up after the retries allowed, each waiting longer than the one before", async () => {
        await api.init(CONFIG);
        for (let i = 0; i < 20; i++) {
            transport.simulateDisconnect("closed");
            await vi.advanceTimersByTimeAsync(30_000 - 1);
        }
        expect(api.state).toBe("failed");
        const delays = named("reconnecting").map((d) => Number(d["nextDelayMs"]));
        expect(delays).toHaveLength(3);
        expect(delays[1]).toBeGreaterThan(delays[0] ?? Infinity);
        expect(delays[2]).toBeGreaterThan(delays[1] ?? Infinity);
    });

    async function giveUp(): Promise<void> {
        await api.init(CONFIG);
        for (let i = 0; i < 4; i++) {
            transport.simulateDisconnect("closed");
            await vi.advanceTimersByTimeAsync(29_000);
        }
        expect(api.state).toBe("failed");
    }

    it("is tried again, all its retries given back, when the network returns", async () => {
        await giveUp();
        window.dispatchEvent(new Event("online"));
        await vi.advanceTimersByTimeAsync(0);
        expect(api.state).toBe("connected");
        transport.simulateDisconnect("closed");
        expect(named("reconnecting").at(-1)?.["attempt"]).toBe(1);
    });

    it("witness: is left alone by the network once the application is done with it", async () => {
        await giveUp();
        api.destroy();
        window.dispatchEvent(new Event("online"));
        await vi.advanceTimersByTimeAsync(0);
        expect(api.state).toBe("disconnected");
    });

    it("witness: a refused credential is not presented again because the network returns", async () => {
        await api.init(CONFIG);
        transport.onError?.({ code: "AUTH_FAILED", message: "no", transport: "unsettled" });
        await vi.advanceTimersByTimeAsync(0);
        expect(api.state).toBe("failed");
        window.dispatchEvent(new Event("online"));
        await vi.advanceTimersByTimeAsync(0);
        expect(api.state).toBe("failed");
    });

    it("witness: a connection held for 30 seconds gives its retries back", async () => {
        await api.init(CONFIG);
        for (let i = 0; i < 5; i++) {
            await vi.advanceTimersByTimeAsync(30_000);
            transport.simulateDisconnect("closed");
            await vi.advanceTimersByTimeAsync(1000);
        }
        expect(api.state).toBe("connected");
        expect(named("reconnecting").map((d) => d["attempt"])).toEqual([1, 1, 1, 1, 1]);
    });

    it("is not called by every client at the same moment", async () => {
        const delays = new Set<unknown>();
        for (const draw of [0, 0.25, 0.5, 0.999]) {
            vi.spyOn(Math, "random").mockReturnValue(draw);
            await api.init(CONFIG);
            transport.simulateDisconnect("closed");
            delays.add(named("reconnecting").at(-1)?.["nextDelayMs"]);
        }
        expect(delays).toEqual(new Set([500, 625, 750, 999]));
    });
});

describe("a credential over an address in clear", () => {
    const auth = { type: "credentials", username: "u", password: "p" } as const;
    const check =
        (url: string, extra: Partial<WsPluginConfig> = {}) =>
        () =>
            validateConfig({ transport: "mqtt", url, ...extra });

    it.each([
        "ws://broker.example",
        " ws://broker.example",
        "ws://localhost.example",
        "ws://10.0.0.4",
    ])("refuses %s on a page that is not in https", (url) => {
        expect(location.protocol).toBe("http:");
        expect(check(url, { auth })).toThrow(/clear/);
    });

    it("refuses http:// for Socket.IO, and a token alone", () => {
        const jwt = { type: "jwt", token: "t" } as const;
        const config = { transport: "socket.io", url: "http://live.example", auth: jwt };
        expect(() => validateConfig(config)).toThrow(/clear/);
    });

    it.each(["ws://u:p@broker.example", "ws://broker.example/?access_token=t"])(
        "refuses a credential written in the address itself",
        (url) => {
            expect(check(url)).toThrow(/clear/);
            expect(check(url)).not.toThrow(/access_token|u:p/);
        }
    );

    it.each(["ws://localhost:9001", "ws://127.0.0.1", "ws://[::1]:9001", "ws://mqtt.localhost"])(
        "witness: accepts the machine itself, %s",
        (url) => {
            expect(check(url, { auth })).not.toThrow();
        }
    );

    it("witness: accepts an encrypted address with a credential, and a clear one without", () => {
        expect(check("wss://broker.example", { auth })).not.toThrow();
        expect(check("ws://broker.example")).not.toThrow();
    });
});

describe("several subscribers on one channel", () => {
    it("serves each of them, and removing one leaves the others", async () => {
        await api.init(CONFIG);
        const host = vi.fn();
        const layer = vi.fn();
        api.subscribe("alarms", host);
        const leave = api.subscribe("alarms", layer, { fromProfile: true });
        transport.simulateMessage("alarms", 1);
        expect([host.mock.calls, layer.mock.calls]).toEqual([[[1]], [[1]]]);

        leave();
        leave();
        transport.simulateMessage("alarms", 2);
        expect(host).toHaveBeenLastCalledWith(2);
        expect(layer).toHaveBeenCalledTimes(1);
        expect(named("channel-unsubscribed")).toEqual([]);
        expect(api.getSubscriptions()).toEqual(["alarms"]);
    });

    it("unsubscribing by name drops the application's own, not a layer's", async () => {
        await api.init(CONFIG);
        const host = vi.fn();
        const layer = vi.fn();
        api.subscribe("alarms", host);
        const leave = api.subscribe("alarms", layer, { fromProfile: true });
        api.unsubscribe("alarms");
        transport.simulateMessage("alarms", 1);
        expect(host).not.toHaveBeenCalled();
        expect(layer).toHaveBeenCalledTimes(1);
        leave();
        expect(named("channel-unsubscribed")).toEqual([{ channel: "alarms" }]);
        expect(transport.subscriptions.size).toBe(0);
    });

    it("keeps them all through a reconnection, each served once", async () => {
        await api.init(CONFIG);
        const one = vi.fn();
        const two = vi.fn();
        api.subscribe("alarms", one);
        api.subscribe("alarms", two);
        transport.simulateDisconnect("closed");
        await vi.advanceTimersByTimeAsync(1000);
        transport.simulateMessage("alarms", 1);
        expect([one.mock.calls.length, two.mock.calls.length]).toEqual([1, 1]);
        expect(api.getMetrics().messagesReceived).toBe(1);
    });

    it("a handler that throws does not deprive the next one", async () => {
        await api.init(CONFIG);
        const next = vi.fn();
        api.subscribe("alarms", () => {
            throw new Error("broken handler");
        });
        api.subscribe("alarms", next);
        transport.simulateMessage("alarms", 1);
        expect(next).toHaveBeenCalledTimes(1);
    });
});

describe("a wildcard written in a profile", () => {
    const WILDCARDS = ["#", "sensors/#", "+/level", "sensors/+", "$share/g/sensors"];

    it.each(WILDCARDS)("refuses %s, and says it", async (channel) => {
        await api.init(CONFIG);
        api.subscribe(channel, vi.fn(), { fromProfile: true })();
        expect(api.getSubscriptions()).toEqual([]);
        expect(transport.subscriptions.size).toBe(0);
        expect(named("channel-refused")).toEqual([
            expect.objectContaining({
                channel,
                message: expect.stringContaining("allowProfileWildcards") as unknown,
            }),
        ]);
    });

    it("refuses at init() the one a layer asked for before it", async () => {
        const host = vi.fn();
        api.subscribe("#", vi.fn(), { fromProfile: true });
        api.subscribe("#", host);
        await api.init(CONFIG);
        expect(named("channel-refused")).toHaveLength(1);
        transport.simulateMessage("#", 1);
        expect(host).toHaveBeenCalledTimes(1);
    });

    it("witness: the application subscribes to wildcards, and may let its profile do so", async () => {
        await api.init(CONFIG);
        api.subscribe("sensors/#", vi.fn());
        api.subscribe("level+1#a", vi.fn(), { fromProfile: true });
        expect(api.getSubscriptions()).toEqual(["sensors/#", "level+1#a"]);
        await api.init({ ...CONFIG, allowProfileWildcards: true });
        api.subscribe("#", vi.fn(), { fromProfile: true });
        expect(api.getSubscriptions()).toEqual(["#"]);
        expect(named("channel-refused")).toEqual([]);
    });
});

describe("a message larger than the ceiling", () => {
    class FakeSocket {
        static readonly CLOSING = 2;
        static readonly OPEN = 1;
        static last: FakeSocket;
        readonly readyState = 1;
        onopen: (() => void) | null = null;
        onmessage: ((e: { data: unknown }) => void) | null = null;
        constructor() {
            FakeSocket.last = this;
            queueMicrotask(() => this.onopen?.());
        }
        close(): void {}
        send(): void {}
    }
    let socketOwner: NativeWsTransport | undefined;
    const frame = (text: string): string => JSON.stringify({ channel: "c", payload: text });

    async function open(maxMessageBytes?: number): Promise<(text: string) => unknown[]> {
        vi.stubGlobal("WebSocket", FakeSocket);
        const native = (socketOwner = new NativeWsTransport(dropReport));
        await native.connect({
            url: "wss://h",
            ...(maxMessageBytes !== undefined && { maxMessageBytes }),
        });
        const got: unknown[] = [];
        native.subscribe("c", (payload) => got.push(payload));
        return (text) => {
            FakeSocket.last.onmessage?.({ data: frame(text) });
            return got.splice(0);
        };
    }

    it("is set aside before it is read, and the next one is served", async () => {
        const receive = await open();
        const parse = vi.spyOn(JSON, "parse");
        expect(receive("x".repeat(32 * 1024 * 1024))).toEqual([]);
        expect(parse).not.toHaveBeenCalled();
        expect(receive("ok")).toEqual(["ok"]);
    });

    it("witness: 31 MiB are read when nothing is configured", async () => {
        const receive = await open();
        expect(receive("x".repeat(31 * 1024 * 1024))).toHaveLength(1);
    });

    it.each([
        ["first", (p: string) => `{"channel":"c","payload":${p}}`, ["c"]],
        ["after a scalar", (p: string) => `{"v":1, "channel" : "c","payload":${p}}`, ["c"]],
        ["last", (p: string) => `{"payload":${p},"channel":"c"}`, ["c"]],
        ["last, beside another", (p: string) => `{"payload":{"channel":"z","p":${p}}}`, ["c", "d"]],
        ["nowhere to be seen", (p: string) => `{"payload":${p}}`, ["c", "d"]],
    ])("names the channel that missed it, written %s", async (_where, write, channels) => {
        await open(100);
        const other = vi.fn();
        socketOwner?.subscribe("d", other);
        FakeSocket.last.onmessage?.({ data: write(JSON.stringify("x".repeat(3000))) });
        expect(named("message-dropped").map((d) => d["channel"])).toEqual(channels);
    });

    it("counts bytes, not characters", async () => {
        const receive = await open(100);
        expect(receive("x".repeat(60))).toHaveLength(1);
        expect(receive("é".repeat(60))).toEqual([]);
    });

    it("is said once a minute, not once a message", async () => {
        const warn = vi.fn();
        vi.stubGlobal("GeoLeaf", { Log: { warn } });
        const receive = await open(50);
        for (let i = 0; i < 100; i++) receive("x".repeat(60));
        expect(warn).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(60_001);
        receive("x".repeat(60));
        expect(warn).toHaveBeenCalledTimes(2);
    });
});

describe("the built-in transport, whose code comes with the first connection", () => {
    class Server {
        static readonly CLOSING = 2;
        static readonly OPEN = 1;
        static opened: Server[] = [];
        readonly readyState = 1;
        readonly sent: string[] = [];
        onopen: (() => void) | null = null;
        onmessage: ((e: { data: unknown }) => void) | null = null;
        constructor() {
            Server.opened.push(this);
            // A message may follow the opening at once.
            queueMicrotask(() => {
                this.onopen?.();
                this.onmessage?.({ data: JSON.stringify({ channel: "late", payload: 1 }) });
            });
        }
        close(): void {}
        send(text: string): void {
            this.sent.push(text);
        }
    }
    const native: WsPluginConfig = { transport: "native-ws", url: "wss://h.example" };

    beforeEach(() => {
        Server.opened = [];
        vi.stubGlobal("WebSocket", Server);
    });

    it("keeps what is subscribed and sent before it is there", async () => {
        const early = vi.fn();
        const late = vi.fn();
        api.subscribe("early", early);
        const ready = api.init(native);
        expect(api.state).toBe("connecting");
        expect(Server.opened).toHaveLength(0);
        api.subscribe("late", late);
        api.send("out", 2);
        await ready;
        expect(api.state).toBe("connected");
        expect(late).toHaveBeenCalledWith(1);
        expect(Server.opened[0]?.sent).toEqual([JSON.stringify({ channel: "out", payload: 2 })]);
        Server.opened[0]?.onmessage?.({ data: '{"channel":"early","payload":3}' });
        expect(early).toHaveBeenCalledWith(3);
    });

    it("opens nothing when the application gives up meanwhile", async () => {
        const ready = api.init(native);
        api.destroy();
        await ready;
        expect(Server.opened).toHaveLength(0);
        expect(api.state).toBe("disconnected");
    });

    it("witness: a refused configuration is refused before any code is asked for", async () => {
        const refused = api.init({ ...native, url: "ws://h.example/?token=t" });
        await expect(refused).rejects.toThrow(/clear/);
        expect(api.state).toBe("disconnected");
    });
});
