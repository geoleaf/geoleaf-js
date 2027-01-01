/** socket-io-transport.test.ts — what the transport asks of the library, replaced by a double. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SocketIoTransport } from "../transports/socket-io.transport.js";

type Listener = (...args: unknown[]) => void;

/** The socket of the library: its listeners, and what was asked of it. */
class FakeSocket {
    connected = false;
    active = true;
    readonly emitted: unknown[][] = [];
    private readonly _on = new Map<string, Listener[]>();
    on(name: string, listener: Listener): void {
        this._on.set(name, [...(this._on.get(name) ?? []), listener]);
    }
    off(name: string, listener: Listener): void {
        this._on.set(
            name,
            (this._on.get(name) ?? []).filter((l) => l !== listener)
        );
    }
    fire(name: string, ...args: unknown[]): void {
        for (const listener of this._on.get(name) ?? []) listener(...args);
    }
    emit(...args: unknown[]): void {
        this.emitted.push(args);
    }
    connect = vi.fn();
    disconnect = vi.fn(() => void (this.connected = false));
    accept(): void {
        this.connected = true;
        this.fire("connect");
    }
}

const io = vi.hoisted(() => vi.fn());
vi.mock("socket.io-client", () => ({ io }));

let socket: FakeSocket;
let transport: SocketIoTransport;
beforeEach(() => {
    socket = new FakeSocket();
    io.mockReset().mockReturnValue(socket);
    transport = new SocketIoTransport();
});

async function connected(): Promise<void> {
    const ready = transport.connect({ url: "https://h" });
    socket.accept();
    await ready;
}

describe("the connection", () => {
    it("is a WebSocket only, without the reconnection of the library", async () => {
        await connected();
        expect(io).toHaveBeenCalledWith(
            "https://h",
            expect.objectContaining({
                transports: ["websocket"],
                reconnection: false,
                timeout: 10_000,
            })
        );
        expect(transport.state).toBe("connected");
    });

    it("takes the namespace, the path and the polling asked for", () => {
        const socketIo = { namespace: "sensors", path: "/live/socket.io", polling: true };
        void transport.connect({ url: "https://h/ignored", socketIo });
        expect(io).toHaveBeenCalledWith(
            "https://h/sensors",
            expect.objectContaining({
                path: "/live/socket.io",
                transports: ["polling", "websocket"],
            })
        );
    });

    it.each([
        [{ type: "jwt", token: "t" } as const, { token: "t" }],
        [
            { type: "credentials", username: "u", password: "p" } as const,
            { username: "u", password: "p" },
        ],
    ])("sends the authentication in the handshake", (auth, sent) => {
        void transport.connect({ url: "https://h", auth });
        expect(io).toHaveBeenCalledWith("https://h", expect.objectContaining({ auth: sent }));
    });
});

describe("a connection that fails", () => {
    it.each([
        { what: "a refusal", active: false, message: "not authorized", code: "AUTH_FAILED" },
        { what: "no server", active: true, message: "websocket error", code: "CONNECTION_REFUSED" },
        {
            what: "namespace",
            active: false,
            message: "Invalid namespace",
            code: "CONNECTION_REFUSED",
        },
    ])("$what", async ({ active, message, code }) => {
        const onError = vi.fn();
        transport.onError = onError;
        const ready = transport.connect({ url: "https://h" });
        socket.active = active;
        socket.fire("connect_error", new Error(message));
        await expect(ready).rejects.toMatchObject({ code });
        expect(onError).toHaveBeenCalledTimes(1);
        expect(transport.state).toBe("disconnected");
    });

    it("is told once when it is lost, and never when it was closed on purpose", async () => {
        const onDisconnected = vi.fn();
        transport.onDisconnected = onDisconnected;
        await connected();
        socket.fire("disconnect", "ping timeout");
        expect(onDisconnected.mock.calls).toEqual([["heartbeat-timeout"]]);

        await connected();
        transport.disconnect();
        socket.fire("disconnect", "io client disconnect");
        expect(onDisconnected).toHaveBeenCalledTimes(1);
    });
});

describe("the channels", () => {
    it("are the names of events, both ways", async () => {
        await connected();
        const handler = vi.fn();
        const leave = transport.subscribe("levels", handler);
        socket.fire("levels", { id: 1 }, "extra");
        transport.send("hello", { a: 1 });
        leave();
        socket.fire("levels", { id: 2 });
        expect(handler.mock.calls).toEqual([[{ id: 1 }]]);
        expect(socket.emitted).toEqual([["hello", { a: 1 }]]);
    });

    it("refuse a name the library keeps, and throw when not connected", async () => {
        expect(() => transport.send("hello", 1)).toThrow("not connected");
        await connected();
        const refused = vi.fn();
        transport.onChannelRefused = refused;
        const handler = vi.fn();
        transport.subscribe("disconnect", handler)();
        socket.fire("disconnect", "x");
        expect(refused).toHaveBeenCalledWith("disconnect", expect.any(String));
        expect(handler).not.toHaveBeenCalled();
    });
});
