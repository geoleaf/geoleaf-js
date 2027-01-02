/*!
 * @geoleaf-plugins/position-share — Public API facade
 * © 2026 Mattieu Pottier — MIT License
 *
 * Façade only: exposes the plugin's public surface (INV-FACADE). Methods are
 * thin wrappers that delegate to internal modules — no business logic here.
 * https://geoleaf.dev
 */
import { getPluginConfig, type PluginConfig } from "./config.js";
import { getClientId, clearClientId } from "./client-id.js";
import { startEmission, stopEmission, toggleEmission, isEmitting } from "./emitter.js";
import { getStatus, type EmitterStatus } from "./emitter-status.js";
import type { HostSettings } from "./host-settings.js";
import { applyHostSettings } from "./lifecycle.js";
import { showOthers } from "./receive.js";
import { registerTransport, registeredTransports } from "./transports/registry.js";
import type { PositionTransportFactory } from "./transports/registry.js";

/** The object mounted on `GeoLeaf.PositionShare`. */
export interface PositionSharePublicApi {
    /** The merged `modules.position-share` configuration. */
    getConfig(): PluginConfig;
    /**
     * Sets what only the host's code decides, never a profile: `autoStart: false` keeps the
     * sharing from starting by itself, and stops one that did; `showBadge: false` hides the
     * « sharing » badge whatever the mode, and `clientIdLifetimeMs` says how long this browser
     * keeps the same identifier (thirty days by default). Members left out keep their value.
     * Throws a `TypeError` on a malformed member.
     */
    configure(settings: HostSettings): void;
    /**
     * The identifier labelling every sample this browser emits — minted and kept on first call,
     * even when the profile sends none (`sendClientId: false`): call it only to read it. Replaced
     * by a new one once it has lived its time (see `configure`).
     */
    getClientId(): string;
    /**
     * Forgets the identifier (storage + cache) — the right-to-erasure primitive (RGPD art. 17).
     * An emitter that was sending under it stops, with the reason `identifier-cleared`.
     */
    clearClientId(): void;
    /** Starts emitting. Returns `false` when configuration forbids or prevents it. */
    start(): boolean;
    /** Stops emitting. Idempotent. */
    stop(): void;
    /** Flips emission; returns the state after the call. */
    toggle(): boolean;
    /** Whether the emission loop is running. */
    isEmitting(): boolean;
    /**
     * The emitter's state — `idle`, `waiting`, `sending`, `hidden` or `stopped` with its reason —
     * and the time of the last sample the server accepted. Each change is also dispatched as
     * `geoleaf:position-share:status`.
     */
    getStatus(): EmitterStatus;
    /** Shows or hides the other users, by delegating to the `realtime-layer` plugin. */
    showOthers(visible: boolean): boolean;
    /** Registers a transport factory under `key`. Must run before the first send. */
    registerTransport(key: string, factory: PositionTransportFactory): void;
    /** The transport keys currently registered. */
    listTransports(): string[];
}

/**
 * Builds the object mounted on `GeoLeaf.PositionShare`.
 *
 * @returns The plugin's public surface.
 */
export function buildPublicApi(): PositionSharePublicApi {
    return {
        getConfig: (): PluginConfig => getPluginConfig(),
        configure: (settings: HostSettings): void => applyHostSettings(settings),
        getClientId: (): string => getClientId(),
        clearClientId: (): void => clearClientId(),
        start: (): boolean => startEmission(),
        stop: (): void => stopEmission(),
        toggle: (): boolean => toggleEmission(),
        isEmitting: (): boolean => isEmitting(),
        getStatus: (): EmitterStatus => getStatus(),
        showOthers: (visible: boolean): boolean => showOthers(visible),
        registerTransport: (key: string, factory: PositionTransportFactory): void =>
            registerTransport(key, factory),
        listTransports: (): string[] => registeredTransports(),
    };
}
