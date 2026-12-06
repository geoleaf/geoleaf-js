/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `map-access` capability — keyboard access to the
 * map.
 *
 * A pointer user reads the map by looking at it and designates a place by clicking it. This
 * capability gives the same two things to a keyboard and screen-reader user: a list of the
 * entities drawn in the view (each one opens its info surface), and a keyboard pointer that
 * designates a point or an extent — by moving the map under a crosshair, or by typing
 * coordinates or an address.
 *
 * Config gate: `modules.map-access.enabled`. Opt-out (`enableWhenAbsent: true`): a profile
 * that says nothing is accessible; switching it off is a decision the profile writes.
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

/** In-core capability declaration for keyboard access to the map. */
export const MAP_ACCESS_CAPABILITY: ICapabilityDeclaration = {
    id: "map-access",
    label: "Map access",
    description:
        "Keyboard access to the map: list of the rendered entities, keyboard pointer, coordinate or address entry.",
    gate: {
        configPath: "modules.map-access.enabled",
        enableWhenAbsent: true,
    },
    configSchema: {
        enabled: {
            type: "boolean",
            default: true,
            description: "Offer keyboard access to the map (opt-out).",
        },
        maxListed: {
            type: "number",
            default: 200,
            description: "Most entities the list shows at once; beyond, it asks to zoom in.",
        },
        panStepPx: {
            type: "number",
            default: 100,
            description: "Pixels the keyboard pointer moves the map per arrow key (×4 with Shift).",
        },
    },
    // No loader: inline. The list panel and the pointer load on first use.
};
