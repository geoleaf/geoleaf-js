/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `route` capability.
 *
 * Registered by the preset loop (`presets/apply-preset.ts`), whatever the profile says, so that
 * `GeoLeaf.Introspection.getAllCapabilities()` and `getCapabilitySchema('route')`
 * work at runtime.
 *
 * Config gate: `modules.route.enabled`. `enableWhenAbsent: true` (opt-OUT at the
 * gate): the module is registered, and its gate is evaluated at the
 * module's `init()` on the MERGED config (`presets/apply-preset.ts` → `gatedModule`).
 * The opt-in decision is enforced in `RouteLifecycle` (`config.enabled` on the merged
 * config): the module is always mounted but does nothing unless a profile sets
 * `modules.route.enabled: true`, so the visible default stays "no endpoints".
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

/** In-core capability declaration for the Route (itinerary endpoints) subsystem. */
export const ROUTE_CAPABILITY: ICapabilityDeclaration = {
    id: "route",
    label: "Route",
    description:
        "Itinerary decoration: derives start / end endpoint markers for bound polyline layers.",
    gate: { configPath: "modules.route.enabled", enableWhenAbsent: true },
    configSchema: {
        enabled: {
            type: "boolean",
            default: false,
            description: "Enable itinerary endpoint decoration globally.",
        },
        layers: {
            type: "object",
            default: {},
            description:
                "Per-layer bindings, keyed by GeoLeaf layer id: " +
                "`{ start?, via?, end?, showStart?, showVia?, showEnd? }` (start/via/end = circle-marker style " +
                "overrides — radius, color, fillColor, fillOpacity, weight). Opaque subtree: " +
                "the keys are the profile's own layer ids. WITHOUT it the capability is inert " +
                "even when `enabled` is true — `resolveLayerBinding` returns null for every " +
                "layer (resolver.ts), so no endpoint marker is ever drawn.",
        },
    },
    // No loader: route is inline (light). Gated via isEnabled().
};
