/**
 * websocket-source.test.ts — tests for WebSocketSource (GeoLeaf.Ws bridge).
 * The websocket plugin (GeoLeaf.Ws) is mocked on globalThis.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { WebSocketSource } from "../sources/websocket-source.js";

type GLGlobal = { GeoLeaf?: { Ws?: { subscribe?: unknown } } };

describe("WebSocketSource", () => {
    beforeEach(() => {
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
        delete (globalThis as GLGlobal).GeoLeaf;
    });

    it("subscribes to the channel and forwards data to the handler", () => {
        let captured: ((d: unknown) => void) | undefined;
        const unsubscribe = vi.fn();
        const subscribe = vi.fn((_ch: string, cb: (d: unknown) => void) => {
            captured = cb;
            return unsubscribe;
        });
        (globalThis as GLGlobal).GeoLeaf = { Ws: { subscribe } };

        const handler = vi.fn();
        const src = new WebSocketSource("vehicles");
        src.onData(handler);
        src.start();

        expect(subscribe).toHaveBeenCalledWith("vehicles", expect.any(Function), {
            fromProfile: true,
        });
        captured?.({ id: 1 });
        expect(handler).toHaveBeenCalledWith({ id: 1 });

        src.stop();
        expect(unsubscribe).toHaveBeenCalledTimes(1);
    });

    it("logs an error when the websocket plugin is not loaded", () => {
        const err = vi.spyOn(console, "error").mockImplementation(() => {});
        delete (globalThis as GLGlobal).GeoLeaf;
        const src = new WebSocketSource("vehicles");
        src.onData(vi.fn());
        src.start();
        expect(err).toHaveBeenCalled();
    });

    it("logs an error when GeoLeaf.Ws.subscribe is not a function", () => {
        const err = vi.spyOn(console, "error").mockImplementation(() => {});
        (globalThis as GLGlobal).GeoLeaf = { Ws: { subscribe: 42 } };
        const src = new WebSocketSource("vehicles");
        src.onData(vi.fn());
        src.start();
        expect(err).toHaveBeenCalled();
    });

    it("does nothing when no handler is registered", () => {
        const subscribe = vi.fn();
        (globalThis as GLGlobal).GeoLeaf = { Ws: { subscribe } };
        const src = new WebSocketSource("vehicles");
        src.start();
        expect(subscribe).not.toHaveBeenCalled();
    });

    it("stop() is a no-op when never started", () => {
        const src = new WebSocketSource("vehicles");
        expect(() => src.stop()).not.toThrow();
    });

    describe("outage", () => {
        const says = (name: string, detail: unknown = {}) =>
            document.dispatchEvent(new CustomEvent(`geoleaf:ws:${name}`, { detail }));

        function channel(state = "connected") {
            let send: (data: unknown) => void = () => undefined;
            const subscribe = vi.fn((_name: string, handler: typeof send) => {
                send = handler;
                return vi.fn();
            });
            const Ws = { subscribe, state };
            (globalThis as GLGlobal).GeoLeaf = { Ws };
            const outage = vi.fn();
            const recovery = vi.fn();
            const src = new WebSocketSource("vehicles");
            src.onData(vi.fn());
            src.onOutage(outage);
            src.onRecovery(recovery);
            src.start();
            return { src, outage, recovery, send: (data: unknown) => send(data) };
        }

        it("a connection cut and found again says nothing", () => {
            const { src, outage } = channel();
            says("reconnecting", { attempt: 1, nextDelayMs: 1000 });
            says("connected");
            says("reconnecting", { attempt: 1, nextDelayMs: 1000 });
            expect(outage).not.toHaveBeenCalled();
            src.stop();
        });

        it("🛑 says a first reconnection that stays without an answer, and not one that succeeds", () => {
            vi.useFakeTimers();
            const { src, outage } = channel();
            says("reconnecting", { attempt: 1 });
            vi.advanceTimersByTime(2_000);
            says("connected");
            vi.advanceTimersByTime(10_000);
            expect(outage).not.toHaveBeenCalled();
            says("reconnecting", { attempt: 1 });
            vi.advanceTimersByTime(3_000);
            expect(outage).toHaveBeenCalledTimes(1);
            says("connected");
            says("reconnecting", { attempt: 1 });
            src.stop();
            vi.advanceTimersByTime(10_000);
            expect(outage).toHaveBeenCalledTimes(1);
            vi.useRealTimers();
        });

        it("🛑 says an outage is over when the connection is back, or the layer stopped", () => {
            const { src, recovery } = channel();
            says("connected");
            expect(recovery).not.toHaveBeenCalled();
            says("failed");
            says("connected");
            expect(recovery).toHaveBeenCalledTimes(1);
            says("failed");
            src.stop();
            expect(recovery).toHaveBeenCalledTimes(2);
        });

        it("🛑 is reported once per outage, when a reconnection fails", () => {
            const { src, outage } = channel();
            for (let attempt = 1; attempt < 6; attempt++) says("reconnecting", { attempt });
            says("failed");
            expect(outage).toHaveBeenCalledTimes(1);
            says("connected");
            says("reconnecting", { attempt: 2 });
            expect(outage).toHaveBeenCalledTimes(2);
            src.stop();
            says("failed");
            expect(outage).toHaveBeenCalledTimes(2);
        });

        it("🛑 is reported when the server refuses this channel, and no other", () => {
            const { src, outage } = channel();
            says("channel-refused", { channel: "boats" });
            expect(outage).not.toHaveBeenCalled();
            says("channel-refused", { channel: "vehicles" });
            says("channel-refused", { channel: "vehicles" });
            expect(outage).toHaveBeenCalledTimes(1);
            src.stop();
            says("channel-refused", { channel: "vehicles" });
            expect(outage).toHaveBeenCalledTimes(1);
        });

        it("a channel refused stays out when the connection comes back, until it is heard", () => {
            const { src, outage, recovery, send } = channel();
            says("channel-refused", { channel: "vehicles" });
            says("connected");
            says("reconnecting", { attempt: 1 });
            says("connected");
            expect(outage).toHaveBeenCalledTimes(1);
            expect(recovery).not.toHaveBeenCalled();
            send({});
            expect(recovery).toHaveBeenCalledTimes(1);
            src.stop();
        });

        it("a refusal is forgotten by a layer stopped and started again", () => {
            const { src, recovery } = channel();
            says("channel-refused", { channel: "vehicles" });
            src.stop();
            src.start();
            says("failed");
            says("connected");
            expect(recovery).toHaveBeenCalledTimes(2);
            src.stop();
        });

        it("says each time a message of this channel was set aside, and when one is read", () => {
            const { src, outage, recovery, send } = channel();
            says("message-dropped", { channel: "boats" });
            expect(outage).not.toHaveBeenCalled();
            for (let round = 1; round < 3; round++) {
                says("message-dropped", { channel: "vehicles" });
                says("message-dropped", { channel: "vehicles" });
                expect(outage).toHaveBeenCalledTimes(round);
                send({});
                expect(recovery).toHaveBeenCalledTimes(round);
            }
            src.stop();
            says("message-dropped", { channel: "vehicles" });
            expect(outage).toHaveBeenCalledTimes(2);
        });

        it("🛑 is reported for a layer opened after the attempts were over", () => {
            const { src, outage } = channel("failed");
            expect(outage).toHaveBeenCalledTimes(1);
            src.stop();
        });

        it("is left to the device when it has no network", () => {
            vi.stubGlobal("navigator", { onLine: false });
            const { src, outage } = channel();
            says("reconnecting", { attempt: 4 });
            window.dispatchEvent(new Event("online"));
            expect(outage).not.toHaveBeenCalled();
            src.stop();
            vi.unstubAllGlobals();
        });
    });
});
