/** mqtt-transport.test.ts — what the transport asks of the library, replaced by a double. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { dropReport } from "../drop-report.js";
import { MqttTransport } from "../transports/mqtt.transport.js";
import type { TransportConfig } from "../transports/i-ws-transport.js";

type Listener = (...args: unknown[]) => void;
type Answer = (error: Error | null, granted?: { topic: string; qos: number }[]) => void;

/** The client of the library: its listeners, and what was asked of it. */
class FakeClient {
    connected = false;
    readonly asked: unknown[][] = [];
    private readonly _on = new Map<string, Listener>();
    answer: Answer = () => undefined;
    on(name: string, listener: Listener): void {
        this._on.set(name, listener);
    }
    fire(name: string, ...args: unknown[]): void {
        this._on.get(name)?.(...args);
    }
    message(topic: string, text: string): void {
        this.fire("message", topic, Buffer.from(text));
    }
    subscribe(topic: string, options: { qos: number }, answer: Answer): void {
        this.asked.push(["subscribe", topic, options.qos]);
        this.answer = answer;
    }
    unsubscribe(topic: string): void {
        this.asked.push(["unsubscribe", topic]);
    }
    publish(topic: string, text: string, options: { qos: number }): void {
        this.asked.push(["publish", topic, text, options.qos]);
    }
    end = vi.fn(() => void (this.connected = false));
    accept(): void {
        this.connected = true;
        this.fire("connect");
    }
}

const open = vi.hoisted(() => vi.fn());
vi.mock("mqtt", () => ({ default: { connect: open } }));

let client: FakeClient;
let transport: MqttTransport;
beforeEach(() => {
    client = new FakeClient();
    open.mockReset().mockReturnValue(client);
    transport = new MqttTransport(dropReport);
});

async function connected(config: Partial<TransportConfig> = {}): Promise<void> {
    const ready = transport.connect({ url: "wss://h/mqtt", ...config });
    client.accept();
    await ready;
}
const optionsOf = (call: number): Record<string, unknown> => open.mock.calls[call]?.[1];

describe("the connection", () => {
    it("leaves the reconnection, the queue and the timers of the library off", async () => {
        await connected();
        expect(optionsOf(0)).toMatchObject({
            reconnectPeriod: 0,
            connectTimeout: 10_000,
            queueQoSZero: false,
            resubscribe: false,
            timerVariant: "native",
            keepalive: 60,
            protocolVersion: 4,
        });
    });

    it("has a name drawn at random, unless the server imposes one", () => {
        void transport.connect({ url: "wss://h" });
        void new MqttTransport(dropReport).connect({ url: "wss://h" });
        void new MqttTransport(dropReport).connect({
            url: "wss://h",
            mqtt: { clientId: "gate-3" },
        });
        expect(optionsOf(0)["clientId"]).toMatch(/^gl-[0-9a-f]{16}$/);
        expect(optionsOf(1)["clientId"]).not.toBe(optionsOf(0)["clientId"]);
        expect(optionsOf(2)["clientId"]).toBe("gate-3");
    });

    it("sends a token as the password, and the pace of the heartbeat", () => {
        void transport.connect({
            url: "wss://h",
            auth: { type: "jwt", token: "t" },
            keepAliveMs: 15_000,
        });
        expect(optionsOf(0)).toMatchObject({ username: "jwt", password: "t", keepalive: 15 });
        void new MqttTransport(dropReport).connect({
            url: "wss://h",
            auth: { type: "credentials", username: "u", password: "p" },
        });
        expect(optionsOf(1)).toMatchObject({ username: "u", password: "p" });
    });

    it.each([
        [4, "AUTH_FAILED"],
        [5, "AUTH_FAILED"],
        [135, "AUTH_FAILED"],
        [3, "CONNECTION_REFUSED"],
    ])("refused with the code %i", async (number, code) => {
        const onError = vi.fn();
        transport.onError = onError;
        const ready = transport.connect({ url: "wss://h" });
        client.fire("error", Object.assign(new Error("Connection refused"), { code: number }));
        client.fire("close");
        await expect(ready).rejects.toMatchObject({ code, transport: "mqtt" });
        expect(onError).toHaveBeenCalledTimes(1);
        expect(client.end).toHaveBeenCalledWith(true);
    });

    it("says once that it is lost, and why when no answer came to its heartbeat", async () => {
        const onDisconnected = vi.fn();
        transport.onDisconnected = onDisconnected;
        await connected();
        client.fire("error", new Error("Keepalive timeout"));
        client.fire("close");
        client.fire("close");
        expect(onDisconnected.mock.calls).toEqual([["heartbeat-timeout"]]);
        await connected();
        transport.disconnect();
        client.fire("close");
        expect(onDisconnected).toHaveBeenCalledTimes(1);
    });
});

describe("the channels", () => {
    it("take the quality of service asked for, by default or by topic", async () => {
        await connected({ mqtt: { qos: 1, qosByTopic: { "pumps/#": 2 } } });
        transport.subscribe("levels", vi.fn());
        transport.subscribe("pumps/#", vi.fn())();
        transport.send("orders", { open: true });
        expect(client.asked).toEqual([
            ["subscribe", "levels", 1],
            ["subscribe", "pumps/#", 2],
            ["unsubscribe", "pumps/#"],
            ["publish", "orders", '{"open":true}', 1],
        ]);
        expect(() => transport.send("pumps/+", 1)).toThrow("wildcard");
    });

    it("say where a message comes from, and let an unreadable one through as text", async () => {
        await connected();
        const handler = vi.fn();
        transport.subscribe("levels/+", handler);
        client.message("levels/12", '{"m":3}');
        client.message("levels/13", "{broken");
        client.message("other/13", "1");
        expect(handler.mock.calls).toEqual([
            [{ m: 3 }, "levels/12"],
            ["{broken", "levels/13"],
        ]);
    });

    it("give a message once to each receiver, sent once or once per subscription", async () => {
        await connected();
        const all = vi.fn();
        const one = vi.fn();
        transport.subscribe("s/#", all);
        transport.subscribe("s/12", one);
        client.message("s/12", "1");
        client.message("s/12", "1");
        client.message("s/12", "2");
        client.message("s/13", "1");
        client.message("s/13", "1");
        expect(all.mock.calls.map(([v]) => v)).toEqual([1, 2, 1, 1]);
        expect(one.mock.calls.map(([v]) => v)).toEqual([1, 2]);
    });

    it("set a message over the ceiling aside before reading it", async () => {
        await connected({ maxMessageBytes: 10 });
        const handler = vi.fn();
        transport.subscribe("levels", handler);
        transport.subscribe("#", vi.fn());
        const missed: unknown[] = [];
        const hear = (e: Event): unknown => missed.push((e as CustomEvent<unknown>).detail);
        document.addEventListener("geoleaf:ws:message-dropped", hear);
        client.message("levels", JSON.stringify("é".repeat(5)));
        document.removeEventListener("geoleaf:ws:message-dropped", hear);
        client.message("levels", JSON.stringify("12345678"));
        expect(handler.mock.calls.map(([v]) => v)).toEqual(["12345678"]);
        // By the name each subscriber gave: a layer knows its own, not the topic.
        const detail = { transport: "mqtt", maxMessageBytes: 10 };
        expect(missed).toEqual([
            { ...detail, channel: "levels" },
            { ...detail, channel: "#" },
        ]);
    });

    it("name the one the server refuses, and go on", async () => {
        const refused = vi.fn();
        transport.onChannelRefused = refused;
        await connected();
        transport.subscribe("secret", vi.fn());
        client.answer(null, [{ topic: "secret", qos: 128 }]);
        transport.subscribe("open", vi.fn());
        client.answer(null, [{ topic: "open", qos: 0 }]);
        expect(refused.mock.calls).toEqual([["secret", expect.any(String)]]);
        expect(transport.state).toBe("connected");
    });
});
