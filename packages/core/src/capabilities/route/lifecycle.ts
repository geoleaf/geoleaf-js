/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Route capability — lifecycle / event wiring.
 *
 * Subscribes to the core layer / map events and (re)applies endpoint markers as
 * bound polyline layers appear: `geoleaf:layer:added` fires per layer;
 * `geoleaf:map:ready` triggers a one-shot sweep so layers present before the
 * capability initialised are decorated too. Mirrors the taxonomy capability.
 *
 * The listeners are registered during the synchronous `registry.init()` (via
 * `RouteModule.init`), before the map's async `load` fires `geoleaf:map:ready`,
 * so the initial sweep is caught.
 */

import { getRouteConfig } from "./config.js";
import { applyToLayer, clearEndpoints, followsFilter, followVisibility } from "./apply.js";
import type { RouteMapAdapter } from "./types.js";
import { Core } from "../../api/geoleaf.core.js";
import { Layers } from "../../api/geoleaf.layers.js";
import { setLayerDecorations, whenAppReady } from "../../kernel/shared/index.js";

/** Detail payload of `geoleaf:layer:added` (mirrors the core contract). */
interface LayerAddedDetail {
    layerId: string;
    sourceId: string;
    geometryTypes: readonly string[];
}

/** Reads the active MapLibre adapter via the canonical `Core.getMap()`. */
function getAdapter(): RouteMapAdapter | null {
    return Core.getMap() ?? null;
}

/** Decorates a single layer when it is added, if bound and route is enabled. */
function onLayerAdded(e: Event): void {
    const detail = (e as CustomEvent<LayerAddedDetail>).detail;
    if (!detail || typeof detail.layerId !== "string") return;
    const layerId = detail.layerId;
    const geometryTypes = detail.geometryTypes ?? [];
    // `geoleaf:layer:added` is dispatched by the adapter *while* building the layer
    // (maplibre-layer-builders), i.e. BEFORE the loader writes the layer's features
    // into the `Layers` seam (single-layer.ts stores them right after the synchronous
    // `addGeoJSONLayer` returns). Endpoint derivation reads those features, so defer
    // to a microtask: by then the store is populated and a layer loaded AFTER boot
    // (theme switch / manual enable) gets its endpoints too — not only the boot-time
    // layers caught by the `geoleaf:map:ready` sweep.
    //
    // 🛑 A microtask is NOT enough: the loader awaits the style between adding the layer and
    // storing its features, so the microtask read an empty store and a layer loaded after boot
    // lost its endpoints. Its features are waited for, at widening intervals, for a few seconds.
    queueMicrotask(() => decorateWhenStored(layerId, geometryTypes, 0));
}

/** Waits between two reads of a layer's features, ms — about three seconds in all. */
const STORE_WAITS_MS = [0, 50, 100, 200, 400, 800, 1600] as const;

/**
 * Decorates `layerId` once its features are in the store — or gives up, silently: a line layer
 * with no feature has no endpoint to draw.
 *
 * @param layerId - The layer just added.
 * @param geometryTypes - Its geometry types, as `geoleaf:layer:added` announced them.
 * @param attempt - How many reads were made already.
 */
function decorateWhenStored(
    layerId: string,
    geometryTypes: readonly string[],
    attempt: number
): void {
    const config = getRouteConfig();
    if (!config.enabled || !_started) return;
    const adapter = getAdapter();
    if (!adapter) return;
    if (Layers.getFeatures(layerId).length > 0) {
        applyToLayer(adapter, config, layerId, geometryTypes);
        return;
    }
    const wait = STORE_WAITS_MS[attempt];
    if (wait === undefined) return;
    setTimeout(() => decorateWhenStored(layerId, geometryTypes, attempt + 1), wait);
}

/** `geoleaf:layer:toggle` — the endpoint markers follow their layer's visibility. */
function onLayerToggle(e: Event): void {
    const detail = (e as CustomEvent<{ layerId?: string; visible?: boolean }>).detail;
    if (!detail || typeof detail.layerId !== "string") return;
    const adapter = getAdapter();
    if (adapter) followVisibility(adapter, detail.layerId, detail.visible === true);
}

/** Re-applies endpoint markers across every currently-registered layer. */
function sweep(): void {
    decorateLayers(() => true, false);
}

/** `geoleaf:filters:applied` — a line the filter hides takes its endpoint markers with it. */
function onFiltersApplied(): void {
    decorateLayers(followsFilter, true);
}

function decorateLayers(concerns: (layerId: string) => boolean, isFilterPass: boolean): void {
    const config = getRouteConfig();
    if (!config.enabled) return;
    const adapter = getAdapter();
    const registry = adapter?.getLayerRegistry?.();
    if (!adapter || !registry) return;
    for (const layerId of registry.getAllLayerIds()) {
        if (!concerns(layerId)) continue;
        const geom = registry.getGeometryTypes(layerId);
        applyToLayer(adapter, config, layerId, geom ? Array.from(geom) : [], isFilterPass);
    }
}

let _started = false;

/** Idempotent event wiring for the Route capability. Safe to call repeatedly. */
export const RouteLifecycle = {
    init(): void {
        if (_started || typeof document === "undefined") return;
        _started = true;
        document.addEventListener("geoleaf:layer:added", onLayerAdded);
        document.addEventListener("geoleaf:layer:toggle", onLayerToggle);
        document.addEventListener("geoleaf:filters:applied", onFiltersApplied);
        document.addEventListener("geoleaf:map:ready", sweep);
        // ⚠️ The sweep that decorates the boot's layers is THIS one. `geoleaf:map:ready` fires on
        // the engine's `load`, before the layers are loaded, and the `layer:added` path runs
        // before the layer's features reach the store. Until 3.20.6 the boot dispatched
        // `geoleaf:map:ready` a second time at the reveal, and that duplicate is what decorated
        // the layers; announced once per map since, the route lost its markers — measured, no
        // spec covered it. `geoleaf:app:ready` comes after every layer of the boot.
        whenAppReady(sweep);
    },

    /** Detaches listeners and clears derived endpoint layers (destroy / test). */
    _reset(): void {
        // `_started` resets whatever the teardown throws: left `true`, the next `init()` —
        // an application mounted again — would return at once, and this capability would
        // never come back.
        try {
            if (typeof document !== "undefined") {
                document.removeEventListener("geoleaf:layer:added", onLayerAdded);
                document.removeEventListener("geoleaf:layer:toggle", onLayerToggle);
                document.removeEventListener("geoleaf:filters:applied", onFiltersApplied);
                document.removeEventListener("geoleaf:map:ready", sweep);
                document.removeEventListener("geoleaf:app:ready", sweep);
            }
            const adapter = getAdapter();
            const registry = adapter?.getLayerRegistry?.();
            if (adapter && registry) {
                for (const layerId of registry.getAllLayerIds()) {
                    clearEndpoints(adapter, layerId);
                    setLayerDecorations(layerId, []);
                }
            }
        } finally {
            _started = false;
        }
    },
};
