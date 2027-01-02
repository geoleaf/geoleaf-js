/*!
 * @geoleaf-plugins/geocoding — Registry
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 *
 * Singleton registry that manages the geocoding control lifecycle.
 *
 * Lifecycle:
 * 1. `GeocodingRegistry.init()` is called by `entry.ts` at plugin load time.
 * 2. It subscribes to `geoleaf:map:ready` to mount the DOM control when the map is available.
 * 3. When a user selects a result, a feature found by the `layers` provider is shown on its map
 *    (`GeoLeaf.Layers.reveal`), anything else flown to or fitted by the map adapter, and a
 *    `geoleaf:geocoding:result` CustomEvent is dispatched on `document`.
 *
 * Config is read lazily from `modules.geocoding.*` via {@link getPluginConfig}
 * so profile hot-reload is supported without re-initialising the registry
 * (Plugin Contract v1, INV-CONFIG).
 */

import type { GeocodingResult } from "./types.js";
import type { IGeocodingProvider } from "./provider.js";
import { createProvider } from "./provider-registry.js";
import { askProvider } from "./bounded-search.js";
import { mountGeocodingControl, type GeocodingControlHandle } from "./control.js";
import { DEFAULTS, getPluginConfig, type ResolvedGeocodingConfig } from "./config.js";

/**
 * Minimal map-adapter surface this registry drives. Kept local (a structural
 * subset of the full `IMapAdapter`) so geocoding stays decoupled from the
 * MapLibre adapter package.
 */
interface GeocodingMapAdapter {
    fitBounds(
        bounds: { north: number; south: number; east: number; west: number },
        options?: { padding?: { x: number; y: number }; animate?: boolean }
    ): void;
    flyTo(center: { lat: number; lng: number }, zoom?: number): void;
    getContainer?(): HTMLElement | null;
}

/** Structural view of the runtime global host used by this module. */
interface GeocodingGlobalHost {
    GeoLeaf?: {
        Core?: { getMap?(): GeocodingMapAdapter | null };
        getAllMaps?(): GeocodingMapAdapter[];
        Layers?: {
            focus?(layerId: string, id: string | number): boolean;
            reveal?(match: GeocodingResult): Promise<boolean>;
        };
    };
}

const _g: GeocodingGlobalHost = (
    typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : {}
) as GeocodingGlobalHost;

// ── Module-level state ────────────────────────────────────────────────────────

let _initialized = false;
let _control: GeocodingControlHandle | null = null;

// ── Private helpers ───────────────────────────────────────────────────────────

/**
 * Reads the geocoding config from the `modules.geocoding.*` namespace.
 * Returns defaults (disabled) when config is unavailable.
 * @internal
 */
function _getConfig(): ResolvedGeocodingConfig {
    try {
        return getPluginConfig();
    } catch {
        return DEFAULTS;
    }
}

/**
 * Dispatches `geoleaf:geocoding:result` on `document`.
 * Payload matches `GeocodingResult` minus the `raw` field.
 * @internal
 */
function _dispatchResult(result: GeocodingResult): void {
    document.dispatchEvent(
        new CustomEvent("geoleaf:geocoding:result", {
            bubbles: true,
            detail: {
                label: result.label,
                lat: result.lat,
                lng: result.lng,
                bounds: result.bounds ?? null,
            },
        })
    );
}

/** Shows a feature found by the `layers` provider; `false` for an address. @internal */
function _showFeature(result: GeocodingResult): boolean {
    const { layerId, featureId } = result;
    const layers = _g.GeoLeaf?.Layers;
    if (!layerId || !layers) return false;
    if (!layers.reveal) return !!featureId && layers.focus?.(layerId, featureId) === true;
    // Never rejects, and frames the place itself: asked is enough.
    void layers.reveal(result);
    return true;
}

/**
 * Handles a user-selected result: navigates the map and dispatches the event.
 * A feature found by the `layers` provider is REVEALED — framed, its theme opened when it is on
 * another one, and selected, through `GeoLeaf.Layers.reveal`, or `focus` on an older core. Anything else uses `fitBounds` when the result has a bounding box,
 * `flyTo` otherwise; so does a feature the core could not focus (no id, or an older core).
 * @internal
 */
function _onSelect(result: GeocodingResult, flyToZoom: number): void {
    if (_showFeature(result)) {
        _dispatchResult(result);
        return;
    }
    // GeoLeaf.getMap(id) requires an explicit id — use Core.getMap() instead.
    const adapter = _g.GeoLeaf?.Core?.getMap?.() ?? _g.GeoLeaf?.getAllMaps?.()[0] ?? null;
    if (adapter) {
        if (result.bounds) {
            adapter.fitBounds(result.bounds, { padding: { x: 40, y: 40 }, animate: true });
        } else {
            adapter.flyTo({ lat: result.lat, lng: result.lng }, flyToZoom);
        }
    }
    _dispatchResult(result);
}

/**
 * Mounts the geocoding control when the map is ready.
 * Only runs when `modules.geocoding.enabled` is true.
 * @internal
 */
function _onMapReady(): void {
    const config = _getConfig();
    if (!config.enabled) return;

    // Core.getMap() holds the adapter created by the main init path.
    // GeoLeaf.getMap(id) requires an explicit id and returns null without one.
    const adapter = _g.GeoLeaf?.Core?.getMap?.() ?? _g.GeoLeaf?.getAllMaps?.()[0] ?? null;
    if (!adapter?.getContainer?.()) return;

    // Tear down any previously mounted control (e.g. after config reload)
    _control?.destroy();

    // Resolved at EACH search, not once here: a provider registered after the map is ready,
    // or a profile reloaded since, must be the one asked.
    const provider: IGeocodingProvider = {
        search: (query, limit, signal) =>
            askProvider(createProvider(_getConfig()), {
                query,
                limit,
                ...(signal && { cancelled: signal }),
            }),
    };
    const flyToZoom = config.flyToZoom;

    _control = mountGeocodingControl(provider, config, (result) => {
        _onSelect(result, flyToZoom);
    });
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Singleton Geocoding registry.
 * Exposed through the plugin facade (`public-api.ts`).
 */
export const GeocodingRegistry = {
    /**
     * Subscribes to `geoleaf:map:ready` and prepares the control.
     * Idempotent — safe to call multiple times.
     *
     * ⚠️ The subscription alone is NOT enough, and the gap was silent. Until
     * 08/08/2026 this method only added the listener: loaded after `geoleaf:map:ready` had
     * already fired, the plugin posted a listener for an event that would never come again,
     * and the search bar never mounted. No error, no warning — `isEnabled()` even returned
     * `true`, so every observable said the capability was on.
     *
     * The primary fix lives in the app (`beforeBoot` preloads this plugin when the profile
     * enables it, so the listener is in place before the map exists). This fallback closes
     * the ordering hole itself: whatever loads the plugin, and whenever, the control mounts
     * if the map is already there. A fix that lives only in the caller leaves the trap armed
     * for the next caller.
     */
    init(): void {
        if (_initialized) return;
        _initialized = true;
        document.addEventListener("geoleaf:map:ready", _onMapReady);
        // Late load — the map may already be ready, in which case the event is behind us.
        // `_onMapReady` re-reads the adapter and returns early when there is no container,
        // so calling it here is safe when the map does not exist yet.
        const adapter = _g.GeoLeaf?.Core?.getMap?.() ?? _g.GeoLeaf?.getAllMaps?.()?.[0] ?? null;
        if (adapter?.getContainer?.()) _onMapReady();
    },

    /**
     * Returns `true` when `modules.geocoding.enabled` is set in the active profile.
     */
    isEnabled(): boolean {
        return _getConfig().enabled === true;
    },

    /**
     * Programmatically searches the configured provider(s) without requiring the UI control.
     * Useful for scripts or integration tests.
     *
     * @param query - Text to search: an address, a place name, a feature reference.
     * @param limit - Maximum number of results. Defaults to `resultLimit`.
     * @returns The results, empty when nothing is found or when a service fails. Each service has
     *   8 seconds to answer. Never rejects.
     */
    async search(query: string, limit?: number): Promise<GeocodingResult[]> {
        const trimmed = query.trim();
        if (trimmed.length === 0) return [];
        const config = _getConfig();
        return askProvider(createProvider(config), {
            query: trimmed,
            limit: limit ?? config.resultLimit,
        });
    },

    /**
     * Programmatically selects a result — shows a feature found by `layers`, flies to or
     * fits anything else — and dispatches `geoleaf:geocoding:result`.
     *
     * @param result - A `GeocodingResult` obtained from `.search()`.
     */
    selectResult(result: GeocodingResult): void {
        const config = _getConfig();
        _onSelect(result, config.flyToZoom);
    },

    /** Puts the focus in the search field. Nothing until the search is mounted. */
    open(): void {
        _control?.focus();
    },

    /**
     * Unmounts the geocoding control and cleans up all its listeners.
     *
     * The control is mounted again by the next `geoleaf:map:ready`: the subscription `init()`
     * made is kept for the life of the page, and calling `init()` again does nothing.
     */
    destroy(): void {
        _control?.destroy();
        _control = null;
    },
};
