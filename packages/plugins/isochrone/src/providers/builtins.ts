/*!
 * @geoleaf-plugins/isochrone — Built-in provider registration
 *
 * Registers the engines this package ships with. Imported for its side effect by `entry.ts`.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * ## Why registration is a side effect and not a call the host must remember
 *
 * The registry exists so an integrator can plug an engine this package does not know. Those
 * it DOES know must not need that door: a plugin whose built-ins only work once the host calls
 * a setup function has a configuration that silently does nothing until someone reads the
 * README.
 *
 * ⚠️ Registering here rather than in `entry.ts` keeps the entry a list of steps. It also means
 * an integrator replacing `valhalla` with their own adapter must register AFTER the plugin has
 * loaded — the same name registered twice keeps the second.
 *
 * @sideEffectGraft packages/plugins/isochrone/src/entry.ts
 */

import type { IsochroneProviderFactory } from "../model.js";
import { registerProvider } from "../provider.js";
import { IGN_ATTRIBUTION, IGN_LIMITS } from "./http.js";
import { createValhallaProvider } from "./valhalla.js";

registerProvider("valhalla", createValhallaProvider);

// Its code is fetched at its first computation: a page that does not use it pays nothing for it.
// Its credit and its limits are known at once, because both are read before any computation.
registerProvider("ign", (endpoint, options) => ({
    id: "ign",
    attribution: IGN_ATTRIBUTION,
    limits: IGN_LIMITS,
    async isochrone(request) {
        let create: IsochroneProviderFactory;
        try {
            create = (await import("./ign.js")).createIgnProvider;
        } catch {
            // The file did not come: the user's situation is the one of an engine that cannot be
            // reached. The next computation asks for it again.
            return { ok: false, reason: "network" };
        }
        return create(endpoint, options).isochrone(request);
    },
}));
