/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * UIModule — `ICoreModule` wrapper for the UI subsystem.
 *
 * Owns full UI + feature orchestration (#10→#23) including
 * initBasemaps, initGeoJSON (kept here to guarantee
 * they precede setupReveal / `geoleaf:app:ready`). To be split into dedicated
 * feature modules once RevealModule exists.
 */

import type { ILifecycleModule } from "../../contracts/core-module.contract.ts";
import type { IMapAdapter, GeoLeafBounds } from "../../contracts/map-adapter.contract.ts";
import type { IGeoLeafConfig } from "../../contracts/config.contract.ts";
import { LayerManager } from "../../kernel/layer-manager/layer-manager-api.js";
import { resetBasemaps } from "../../kernel/basemaps/facade.js";
import { Log } from "../../utils/log/index.js";
import { ensureGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { initBasemaps, initGeoJSON, initUIPanels } from "../init-features.js";
import { setupDeferredUIPanels } from "../init-deferred-ui.js";
import { isCapabilityServed } from "../capability-presence.js";
import { setupReveal } from "../init-reveal.js";
import {
    asFn,
    asGeoLeafConfig,
    member,
    perfWindow,
    type AppNamespace,
    type PermalinkRuntimeConfig,
    type RevealPadding,
} from "../app-types.js";

/**
 * What the map module left for the reveal: the extent the map started on, the room kept
 * around it and the ceiling on its zoom — each `null` when the start view declares none.
 */
function readStartFraming(app: AppNamespace): {
    startBounds: GeoLeafBounds | null;
    profilePadding: RevealPadding | null;
    startMaxZoom: number | null;
} {
    return {
        startBounds: (app._startBounds ?? null) as GeoLeafBounds | null,
        profilePadding: (app._profilePadding ?? null) as RevealPadding | null,
        startMaxZoom: (app._startMaxZoom ?? null) as number | null,
    };
}

/** What the steps of the UI boot share: the namespace, the configuration, the map, the log. */
interface UiWiring {
    GeoLeaf: ReturnType<typeof ensureGeoLeaf>;
    cfg: ReturnType<typeof asGeoLeafConfig>;
    map: IMapAdapter;
    AppLog: AppNamespace["AppLog"];
}

/** Builds the UI subsystem in the page's main container, or in the map's own target. */
function _initUiSubsystem({ GeoLeaf, cfg, map, AppLog }: UiWiring): void {
    const uiInit = asFn(member(GeoLeaf.UI, "init"));
    if (!uiInit) return;
    // `cfg.ui.theme` is read by `UI.init()` → `_initThemeControl()`, not here — see #11.
    const mapTarget = (cfg.map && (cfg.map.target || cfg.map.id)) || "geoleaf-map";
    try {
        const mapContainer =
            document.querySelector(".gl-main") || document.getElementById(mapTarget);
        uiInit.call(GeoLeaf.UI, { map, mapContainer, config: cfg });
    } catch (e) {
        AppLog.warn("GeoLeaf.UI.init() threw an error:", e);
    }
}

/** Hides the host page's filter toggle and panel when the filter cannot serve them. */
function _hideUnservedFilter(cfg: UiWiring["cfg"]): void {
    if (isCapabilityServed("filter", cfg)) return;
    for (const id of ["gl-filter-toggle", "gl-filter-panel"]) {
        const element = document.getElementById(id);
        if (element) element.style.display = "none";
    }
}

/** Initialises the offline cache button, when the storage plugin posted one. */
function _initCacheButton({ GeoLeaf, cfg, map, AppLog }: UiWiring): void {
    const cacheButtonTarget = member(GeoLeaf.UI, "CacheButton");
    const cacheButtonInit = asFn(member(cacheButtonTarget, "init"));
    if (!cacheButtonInit) return;
    try {
        cacheButtonInit.call(cacheButtonTarget, map, cfg);
        AppLog.log("Cache button initialized.");
    } catch (e) {
        AppLog.warn("Error during cache button initialization:", e);
    }
}

/**
 * Represents the GeoLeaf UI subsystem plus all feature module orchestration.
 * Runs after `config`, `core-map` (map available), `shared` (i18n ready) and `geojson`
 * (F0/S8: layers loaded by GeoJSONModule.init() before the theme applier at #20 runs —
 * makes the registry-order guarantee explicit rather than relying on registration order).
 */
export class UIModule implements ILifecycleModule {
    readonly id = "ui" as const;
    readonly dependencies = ["config", "core-map", "shared", "geojson"] as const;

    /**
     * What `init()` wired for this boot and `destroy()` unwires: the reveal, the deferred panels
     * and the layer-manager pipeline each hand back their teardown. The module instance outlives
     * the application — it is registered once per bundle —, so these go with each boot.
     */
    private _teardowns: Array<() => void> = [];

    async init(_adapter: IMapAdapter, config: IGeoLeafConfig): Promise<void> {
        // (Phase A posts the UI facades at import — `globals.ui.ts`. What follows builds the
        // actual DOM and wires the features: it needs the map, so it stays here.)
        const GeoLeaf = ensureGeoLeaf();
        const _app = (GeoLeaf._app ?? {}) as AppNamespace;
        const AppLog = _app.AppLog;
        const cfg = asGeoLeafConfig(config);
        const _pm = (name: string) =>
            perfWindow().__GEOLEAF_PERF__ ? performance?.mark?.(name) : undefined;

        // Recover cross-module state stored by CoreMapModule.init().
        const map = (_app._currentMap ?? null) as IMapAdapter | null;
        if (!map) {
            AppLog.error("[UIModule] Map not available — skipping UI init.");
            return;
        }
        const wiring: UiWiring = { GeoLeaf, cfg, map, AppLog };
        const { startBounds, profilePadding, startMaxZoom } = readStartFraming(_app);
        const _permalinkCfg = (_app._permalinkCfg ?? {}) as PermalinkRuntimeConfig;

        // #10 — Notification system: relocated to the in-core `toast-renderer`
        //        capability (S7). Its lifecycle (container + registerRenderer + boot
        //        toasts) is driven by `ToastRendererModule` via the registry.

        // #11 — Theme: nothing to do here.
        //
        // This step used to call `GeoLeaf.setTheme(cfg.ui.theme)`. That was BOTH redundant
        // and destructive:
        //  · redundant — `UI.init()` at #12 runs `_initThemeControl()`, which applies the
        //    theme with the right precedence (stored user choice → profile `ui.theme` →
        //    system `prefers-color-scheme`);
        //  · destructive — `GeoLeaf.setTheme()` is the PUBLIC, explicit entry point, so it
        //    persists to `localStorage`. Calling it at boot rewrote `geoleaf_theme` with
        //    the profile's theme on every load, wiping the user's chosen theme. No theme
        //    ever survived a reload.
        //
        // The boot applies a theme, it never chooses one. `GeoLeaf.setTheme()` keeps
        // persisting — that is correct for an explicit integrator/user call.

        // #12 — UI subsystem init.
        _initUiSubsystem(wiring);

        // #13 — Filter panel. Owned by the in-core `filter` capability, which mounts
        // and wires the panel on `geoleaf:app:ready` (capabilities/filter/lifecycle.ts).
        // Here we only hide the structural toggle/panel when the filter cannot serve them —
        // switched off, or not in the bundle at all: the toggle is written by the host page,
        // and only the filter's stylesheet styles it.
        _hideUnservedFilter(cfg);

        // #14 — Mobile toolbar + desktop side-panel.
        initUIPanels(wiring);

        // #15 — (removed, S5) Await of the secondary-module chunks. See CoreMapModule #6:
        // the chunk it waited on was EMPTY, so this awaited nothing at every boot.

        // #16 — Offline cache button (Storage plugin).
        _initCacheButton(wiring);

        // #17 — Basemaps.
        _pm("geoleaf:init:basemaps:start");
        initBasemaps(wiring);
        _pm("geoleaf:init:basemaps:end");

        // #20 — GeoJSON layers + ThemeSelector.
        // Kept in UIModule — same ordering constraint as #18.
        _pm("geoleaf:init:geojson:start");
        this._keep(initGeoJSON({ ...wiring, _app }));
        _pm("geoleaf:init:geojson:end");

        // #21 — Branding overlay: relocated to the in-core `branding` capability
        //        (`BrandingModule`, gated on `modules.branding.enabled`). Its lifecycle
        //        mounts the overlay via the registry with the boot-created map adapter.

        // #22 — Non-critical panels deferred to post-reveal.
        this._keep(setupDeferredUIPanels({ ...wiring, _pm }));

        // #23 — Loader reveal + permalink apply. Wires the reveal, it does not reveal:
        // `geoleaf:app:ready` fires after every module's init() — from theme-engine's
        // `geoleaf:theme:applied`, or from the boot once `registry.init()` has returned (a
        // profile without a default theme). Revealing here fired it before the capabilities
        // the registry runs after `ui` had subscribed.
        this._keep(
            setupReveal({
                GeoLeaf,
                map,
                AppLog,
                startBounds,
                profilePadding,
                startMaxZoom,
                permalinkCfg: _permalinkCfg,
            })
        );

        AppLog.info("Application initialized, loading layers in the background.");
    }

    /**
     * Unwires what `init()` wired, when the application is unmounted (`ModuleRegistry.destroy()`,
     * which only `GeoLeaf.mount()`'s teardown calls). Runs while the map is still alive: the
     * permalink detaches its `moveend` from it, and the basemap registry forgets it — without
     * that, the next map got no basemap at all. The panels and the toolbar are torn down after,
     * with the map, by the lifecycle seam `Core.destroy()` runs.
     */
    destroy(): void {
        const teardowns = this._teardowns;
        this._teardowns = [];
        for (const teardown of teardowns) {
            try {
                teardown();
            } catch (e) {
                Log.warn("[UIModule] teardown failed:", e);
            }
        }
        const permalink = ensureGeoLeaf().Permalink;
        try {
            asFn(member(permalink, "stopSync"))?.call(permalink);
        } catch (e) {
            Log.warn("[UIModule] Permalink.stopSync failed:", e);
        }
        resetBasemaps();
        LayerManager._reset();
    }

    /** Keeps a teardown `init()` got back — a stand-in that returns none is tolerated. */
    private _keep(teardown: unknown): void {
        if (typeof teardown === "function") this._teardowns.push(teardown as () => void);
    }
}
