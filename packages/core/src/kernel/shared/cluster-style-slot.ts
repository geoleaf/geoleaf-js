/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * How a cluster is drawn when nobody says otherwise, and the slot the cluster capability fills
 * with what the profile says (`modules.cluster.style`).
 *
 * A layer loaded from the profile carries its own resolved style in its options. But a clustered
 * layer can also be created straight through the adapter — a plugin reading a file does — and
 * the adapter imports no capability. It reads this slot instead, so such a layer is drawn as the
 * profile asks, like every other.
 *
 * The built-in style lives here, and nowhere else: the capability advertises and applies this
 * very object, and the adapter falls back to it in a build that leaves the capability out.
 *
 * Lives in `kernel/shared/` because the capability reaches it through the barrel (R.8); the
 * adapter imports this file directly.
 */

import type { ResolvedClusterStyle } from "../../contracts/map-adapter.types.js";

/**
 * The built-in cluster style.
 *
 * @returns A new object at each call: a caller may keep or change it.
 */
export function defaultClusterStyle(): ResolvedClusterStyle {
    return {
        steps: [
            { from: 0, fillColor: "#51bbd6", radius: 18 },
            { from: 100, fillColor: "#f1f075", radius: 24 },
            { from: 750, fillColor: "#f28cb1", radius: 32 },
        ],
        fillOpacity: 1,
        blur: 0,
        color: "#ffffff",
        weight: 2,
        opacity: 1,
        label: {
            color: "#333333",
            font: { sizePt: 9 },
            buffer: { enabled: false, color: "#ffffff", sizePx: 2 },
        },
    };
}

let _read: (() => ResolvedClusterStyle) | null = null;

/**
 * Fills the slot. Called by the cluster capability's installer.
 *
 * @param read - Returns the profile's cluster style. Called at each layer creation, so it
 *   follows a change of profile.
 */
export function provideClusterStyle(read: () => ResolvedClusterStyle): void {
    _read = read;
}

/**
 * The style of a clustered layer whose options carry none.
 *
 * @returns The profile's cluster style, or the built-in one without the capability.
 */
export function currentClusterStyle(): ResolvedClusterStyle {
    return _read?.() ?? defaultClusterStyle();
}
