/*!
 * @geoleaf-plugins/position-share — Where the position comes from
 *
 * Two sources behind one shape. `control` reads the core's geolocation control, as the plugin
 * always did — and starts it, when the user asks, by a click that also centres the map. `watch`
 * runs a `navigator.geolocation` watch of the plugin's own, started and stopped with the
 * emission, for a host that does not want sharing to touch the control or the map.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getGeoLeaf } from "@geoleaf/host-runtime";

import type { PositionSource } from "./config.js";
import { ensureWatch } from "./gps-watch.js";

/** One fix, as a source reports it. */
interface Fix {
    lat: number;
    lng: number;
    accuracy?: number;
    timestamp?: number;
}

/** A source of fixes, started and stopped with the emission. */
export interface FixSource {
    /** Starts the source. `fromUser`: the start comes from the user's gesture. */
    start(fromUser: boolean): void;
    /** Stops the source. Idempotent. */
    stop(): void;
    /** The last fix, or `null` when there is none. */
    read(): Fix | null;
}

/** The slice of `GeoLeaf.Geolocation` this module reads — late, never imported. */
interface GeolocationSurface {
    getState?: () => { active: boolean; userPosition: Fix | null };
}

/** `GeolocationPositionError.PERMISSION_DENIED`, written as its value: jsdom has no constant. */
const PERMISSION_DENIED = 1;

/** A fix older than this is not reused by the browser: a shared position must be fresh. */
const WATCH_MAX_AGE_MS = 10_000;

/** The core's geolocation control — the source of every release before 1.2.0. */
function controlSource(): FixSource {
    return {
        // The button asks for the GPS itself: without a watch running, there is no fix to send.
        // `auto` asks for it at boot (`lifecycle.ts`).
        start: (fromUser) => {
            if (fromUser) ensureWatch();
        },
        stop: () => undefined,
        read: () => {
            const geo = getGeoLeaf()?.Geolocation as GeolocationSurface | undefined;
            const state = geo?.getState?.();
            if (!state || state.active !== true || state.userPosition == null) return null;
            return state.userPosition;
        },
    };
}

/** A `navigator.geolocation` watch of the plugin's own. */
function watchSource(onDenied: () => void): FixSource {
    let id: number | null = null;
    let fix: Fix | null = null;
    return {
        start: () => {
            if (id !== null || typeof navigator === "undefined" || !navigator.geolocation) return;
            id = navigator.geolocation.watchPosition(
                (pos) => {
                    fix = {
                        lat: pos.coords.latitude,
                        lng: pos.coords.longitude,
                        accuracy: pos.coords.accuracy,
                        timestamp: pos.timestamp,
                    };
                },
                (err) => {
                    // A refusal is the user's decision: the emitter stops, and says why. Any
                    // other error (no signal, timeout) leaves it waiting for the next fix.
                    if (err.code === PERMISSION_DENIED) onDenied();
                },
                { enableHighAccuracy: true, maximumAge: WATCH_MAX_AGE_MS }
            );
        },
        stop: () => {
            if (id !== null && typeof navigator !== "undefined") {
                navigator.geolocation?.clearWatch(id);
            }
            id = null;
            fix = null;
        },
        read: () => fix,
    };
}

/**
 * Whether the browser offers the geolocation API — what the `watch` source needs, in place of
 * the core's geolocation capability.
 *
 * @returns `true` when `navigator.geolocation` exists.
 */
export function hasBrowserGeolocation(): boolean {
    return typeof navigator !== "undefined" && navigator.geolocation !== undefined;
}

/**
 * Builds the source the profile names.
 *
 * 🛑 **`watch` touches neither the control nor the map.** The control's click starts the core's
 * watch AND centres the map on the user; a host that shares a position without moving the map
 * the user is reading uses `watch`. Its fixes are its own: the user who stops the control does
 * not stop the sharing, and the reverse.
 *
 * @param kind - `"control"` (default) or `"watch"`.
 * @param onDenied - Called when the `watch` source meets a refused permission.
 * @returns A source, not started.
 */
export function createFixSource(kind: PositionSource | undefined, onDenied: () => void): FixSource {
    return kind === "watch" ? watchSource(onDenied) : controlSource();
}
