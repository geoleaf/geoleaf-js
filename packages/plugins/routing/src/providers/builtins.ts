/*!
 * @geoleaf-plugins/routing — Built-in provider registration
 *
 * Registers the engines this package ships with. Imported for its side effect by `entry.ts`.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { registerProvider } from "../provider.js";
import { getPluginConfig } from "../config.js";
import { createValhallaProvider } from "./valhalla.js";
import { createOsrmProvider } from "./osrm.js";
import { DEFAULT_TIMEOUT_MS, IGN_ATTRIBUTION, BROUTER_ATTRIBUTION } from "./http.js";
import type { IRouteProvider, RouteProviderFactory } from "../model.js";

/**
 * ## Why registration is a side effect and not a call the host must remember
 *
 * The registry exists so an integrator can plug an engine this package does not know. Those it
 * DOES know must not need that door: a plugin whose built-ins only work if the host calls a setup
 * function has a configuration that silently does nothing until someone reads the README.
 *
 * ⚠️ Registering here rather than in `entry.ts` keeps the entry a list of steps. It also means an
 * integrator overriding `valhalla` with their own instance must register AFTER importing the
 * plugin — which is the documented order, and the same one `position-share` uses for transports.
 */
/**
 * The configured timeout, read at CONSTRUCTION and not at module load.
 *
 * ⚠️ The difference matters: this module is imported at plugin load, before `GeoLeaf.boot()` has
 * necessarily merged the profile. Reading the configuration here, at the top level, would freeze
 * whatever the defaults were — and an integrator's `timeoutMs` would be silently ignored, with a
 * plugin that works and a setting that does nothing.
 *
 * @returns The timeout in milliseconds.
 */
function timeoutMs(): number {
    const v = getPluginConfig().timeoutMs;
    // A non-positive or non-finite value falls back rather than being honoured: `0` would abort
    // every request before it left, which is indistinguishable from an engine that never answers.
    return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : DEFAULT_TIMEOUT_MS;
}

registerProvider("valhalla", (endpoint, { query }) =>
    createValhallaProvider(endpoint, timeoutMs(), query)
);
registerProvider("osrm", (endpoint, { query }) => createOsrmProvider(endpoint, timeoutMs(), query));

/** What builds an adapter once its code is here. */
type Create = (
    endpoint: string,
    timeoutMs: number,
    query: Readonly<Record<string, string>>
) => IRouteProvider;

/**
 * An engine whose code is fetched at its first computation: a page that does not use it pays
 * nothing for it.
 *
 * Its credit is known at once, because `getProvider()` answers without computing anything.
 *
 * @param id Provider identifier.
 * @param attribution The credit its data requires.
 * @param load Fetches what builds the adapter.
 * @returns The factory to register.
 */
function onDemand(
    id: string,
    attribution: string,
    load: () => Promise<Create>
): RouteProviderFactory {
    return (endpoint, { query }) => {
        const timeout = timeoutMs();
        return {
            id,
            attribution,
            async route(request) {
                let create: Create;
                try {
                    create = await load();
                } catch {
                    // The file did not come: the user's situation is the one of an engine that
                    // cannot be reached. The next computation asks for it again.
                    return { ok: false, reason: "network" };
                }
                return create(endpoint, timeout, query).route(request);
            },
        };
    };
}

registerProvider(
    "ign",
    onDemand("ign", IGN_ATTRIBUTION, async () => (await import("./ign.js")).createIgnProvider)
);
registerProvider(
    "brouter",
    onDemand(
        "brouter",
        BROUTER_ATTRIBUTION,
        async () => (await import("./brouter.js")).createBrouterProvider
    )
);
