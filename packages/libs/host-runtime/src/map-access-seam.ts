/*!
 * @geoleaf/host-runtime — keyboard map access seam
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The core's `map-access` capability, as a plugin reaches it: open an entity's info surface by
 * its identifier, ask the user for a point, a run of points or an extent with the keyboard as
 * well as the pointer.
 *
 * The capability is what makes a plugin's map gesture keyboard-operable — a table row that opens
 * its entity, a print extent chosen without dragging. A plugin that redeclared its shape beside
 * the core would drift from it unseen; this module is the ONE declaration a plugin imports.
 *
 * ⚠️ It mirrors `MapAccessPublicApi` (`packages/core/src/capabilities/map-access/public-api.ts`)
 * and does not import it: this package imports nothing from `@geoleaf/core`, not even a type
 * (see `index.ts`). The member names are held against the core's by a guard of the core
 * (`map-access-seam-mirror.guard.test.ts`).
 *
 * ⚠️ The capability is mounted by the full manifest only. Absent or switched off by the profile,
 * {@link getMapAccess} answers `null` and the plugin keeps its pointer gesture — and says so
 * once in the console (`warnCapabilityMissing`).
 */

import { getGeoLeaf } from "./host.js";
import { isCapabilityOn } from "./capability-seam.js";

/** The capability's id, as its installer declares it. */
export const MAP_ACCESS_CAPABILITY = "map-access";

/** A point, in decimal degrees. */
export interface MapAccessLatLng {
    readonly lng: number;
    readonly lat: number;
}

/** An extent, in decimal degrees. */
export interface MapAccessBounds {
    readonly north: number;
    readonly south: number;
    readonly east: number;
    readonly west: number;
}

/** Options of {@link MapAccessSeam.pickPoint} and {@link MapAccessSeam.pickExtent}. */
export interface MapAccessPickOptions {
    /** What is asked, said as the panel's title. */
    readonly prompt?: string;
    /** Where the focus goes once done. Defaults to the element focused at the call. */
    readonly returnFocusTo?: HTMLElement;
}

/** Options of {@link MapAccessSeam.startPointSession}. */
export interface MapAccessPointSessionOptions extends MapAccessPickOptions {
    /** A point was added; `index` is its rank, from 0. */
    onPoint(lngLat: MapAccessLatLng, index: number): void;
    /** The last point was removed (Backspace or the undo button). */
    onUndo?(removed: MapAccessLatLng): void;
    /** The user finished the run; `points` is every point still in it. */
    onFinish?(points: readonly MapAccessLatLng[]): void;
    /** The user cancelled the run (Escape or the cancel button). */
    onCancel?(points: readonly MapAccessLatLng[]): void;
}

/** A running point session, as {@link MapAccessSeam.startPointSession} resolves it. */
export interface MapAccessPointSession {
    /** The points so far. */
    points(): readonly MapAccessLatLng[];
    /** Ends the session without calling `onFinish` or `onCancel`. */
    stop(): void;
}

/** What `GeoLeaf.MapAccess` exposes — the members a plugin calls. */
export interface MapAccessSeam {
    /** `false` when the profile sets `modules.map-access.enabled: false`. */
    isEnabled(): boolean;
    /**
     * Opens an entity's info surface as a click on it would.
     * @returns `false` when the entity does not exist or the info surface is off.
     */
    openFeature(
        layerId: string,
        featureId: string | number,
        options?: {
            readonly returnFocusTo?: HTMLElement;
            /** The entity itself, used when the layer knows none under `featureId`. */
            readonly feature?: {
                readonly type: "Feature";
                readonly geometry: unknown;
                readonly properties: Record<string, unknown> | null;
                readonly id?: string | number;
            };
        }
    ): boolean;
    /** One point, from the keyboard pointer, typed coordinates or a click; `null` if cancelled. */
    pickPoint(options?: MapAccessPickOptions): Promise<MapAccessLatLng | null>;
    /** The current view (offered first) or two corners; `null` if cancelled. */
    pickExtent(options?: MapAccessPickOptions): Promise<MapAccessBounds | null>;
    /**
     * A run of points — a line, a polygon, a measurement — from the keyboard pointer, typed
     * coordinates or clicks, until the user finishes or cancels. A caller that needs a fixed
     * number of points (two corners) calls `stop()` on the handle once it has them.
     */
    startPointSession(options: MapAccessPointSessionOptions): Promise<MapAccessPointSession>;
}

/**
 * The capability, when it can serve: embarked, switched on, and mounted on the global.
 *
 * Read at call time — a plugin may boot before the core has mounted its capabilities.
 *
 * @returns The capability's API, or `null` when it is absent, switched off, or not mounted yet.
 * @example
 * const access = getMapAccess();
 * if (access) access.openFeature("parcels", 42, { returnFocusTo: row });
 * else warnCapabilityMissing("table", MAP_ACCESS_CAPABILITY);
 */
export function getMapAccess(): MapAccessSeam | null {
    if (!isCapabilityOn(MAP_ACCESS_CAPABILITY)) return null;
    const api = getGeoLeaf()?.MapAccess as Partial<MapAccessSeam> | undefined;
    if (
        typeof api?.openFeature !== "function" ||
        typeof api.pickExtent !== "function" ||
        typeof api.pickPoint !== "function" ||
        typeof api.startPointSession !== "function"
    ) {
        return null;
    }
    if (typeof api.isEnabled === "function" && api.isEnabled() === false) return null;
    return api as MapAccessSeam;
}
