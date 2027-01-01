/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * transport-registry.ts — Factory registry for IWsTransport implementations.
 *
 * Built-in transports: "native-ws" (NativeWsTransport), and "socket.io" and "mqtt", whose code
 * and library are fetched when a configuration names them.
 * Consumers may register custom transports via registerTransport().
 * Unknown keys at create() time throw a WsConfigError with code INVALID_TRANSPORT.
 */

import type { IWsTransport } from "./i-ws-transport.js";
import { WsConfigError } from "../config.js";
import { DeferredTransport } from "./deferred-transport.js";
import { NativeWsTransport } from "./native-ws.transport.js";

/** Factory function signature for transport constructors: at once, or after a download. */
type TransportFactory = () => IWsTransport | Promise<IWsTransport>;

const _registry: Map<string, TransportFactory> = new Map();

/**
 * Register a custom transport under the given key.
 * Overwrites any existing registration for that key.
 * @param key - The transport identifier (used in WsPluginConfig.transport).
 * @param factory - Returns a fresh IWsTransport instance, or a promise of one: asked again at
 *   the next attempt when the promise fails.
 */
export function registerTransport(key: string, factory: TransportFactory): void {
    _registry.set(key, factory);
}

/**
 * Create a transport instance for the given key.
 * Throws WsConfigError(INVALID_TRANSPORT) if the key is not registered.
 */
export function createTransport(key: string): IWsTransport {
    const factory = _registry.get(key);
    if (!factory) {
        throw new WsConfigError(
            "INVALID_TRANSPORT",
            `Unknown transport: "${key}". Register it via registerTransport() before calling init().`,
            key
        );
    }
    const made = factory();
    return made instanceof Promise ? new DeferredTransport(key, async () => factory(), made) : made;
}

// ─── Register the built-in transports ─────────────────────────────────────────
// The factories are registered at module evaluation time.

registerTransport("native-ws", () => new NativeWsTransport());
registerTransport("socket.io", async () => {
    const { SocketIoTransport } = await import("./socket-io.transport.js");
    return new SocketIoTransport();
});
registerTransport("mqtt", async () => {
    const { MqttTransport } = await import("./mqtt.transport.js");
    return new MqttTransport();
});
