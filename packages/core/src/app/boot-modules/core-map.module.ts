/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * CoreMapModule — `ICoreModule` wrapper for the runtime core.
 *
 * Owns map creation (#3 permalink, #5 GeoLeaf.init). Stores cross-module state on
 * `GeoLeaf._app` for UIModule to consume.
 *
 * The behaviour lives in {@link CoreMapLifecycle}: this file is registry glue, like the
 * other 18 `ICoreModule` wrappers. Until 25/07/2026 it was the exception — `init()` carried
 * ~148 lines orchestrating seven responsibilities under a `complexity` /
 * `max-lines-per-function` disable, the only such disable among the 19 wrappers. The
 * extraction is graph-preserving on purpose: `id` and `dependencies` are unchanged, so
 * the boot graph and `boot-sequence-order` are untouched.
 */

import type { ILifecycleModule } from "../../contracts/core-module.contract.ts";
import type { IMapAdapter } from "../../contracts/map-adapter.contract.ts";
import type { IGeoLeafConfig } from "../../contracts/config.contract.ts";
import { CoreMapLifecycle } from "./core-map-lifecycle.js";
import { SignalledBootFailure } from "../boot-failure.js";

/**
 * Represents the GeoLeaf runtime core: logging, error classes, constants,
 * utilities, AND the MapLibre map instance. Must init after `security`
 * (sanitization) and `config` (profile data).
 */
export class CoreMapModule implements ILifecycleModule {
    readonly id = "core-map" as const;
    // `security` pruned with SecurityModule (facade-only, ordered by the ESM chain).
    readonly dependencies = ["config"] as const;

    /**
     * Creates the map, or fails the boot.
     *
     * @param adapter - The boot-created map adapter, forwarded to {@link CoreMapLifecycle.init}.
     * @param config - The merged runtime config.
     * @throws {SignalledBootFailure} When no map could be built: the boot failure is already
     *   signalled, and the throw makes the registry skip every module that depends on the map.
     */
    init(adapter: IMapAdapter, config: IGeoLeafConfig): void {
        if (CoreMapLifecycle.init(adapter, config)) return;
        throw new SignalledBootFailure("core-map: no map was built — the boot has failed");
    }

    destroy(): void {
        CoreMapLifecycle._reset();
    }
}
