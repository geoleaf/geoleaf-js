/*!
 * @geoleaf-plugins/table — Lifecycle
 * © 2026 Mattieu Pottier — MIT License
 *
 * Self-initialises the table when the map is ready. Historically the core boot
 * called `Table.init({ map })`; the plugin now owns that wiring by subscribing to
 * `geoleaf:map:ready` and reading the map adapter from `GeoLeaf.Core.getMap()`
 * (falling back to `GeoLeaf.getAllMaps()[0]`).
 *
 * `init()` builds the panel DOM and attaches the map event listeners only — the
 * highlight overlay (`addGeoJSONLayer`) is created later on user action, by which
 * point the map is fully loaded.
 *
 * `destroy()` is the other end: the application teardown (`GeoLeaf.mount()`'s `unmount()`)
 * reaches it through the module the entry registers. The `geoleaf:map:ready` subscription
 * stays for the life of the page — it is what brings an open-at-boot table back on the next map.
 * https://geoleaf.dev
 */

import { Log } from "@geoleaf/host-runtime";
import { Table } from "./table-api.js";
import { tableState } from "./table-state.js";
import { getPluginConfig } from "./config.js";
import type { TableMap } from "./types.js";

/** Structural view of the runtime host used to acquire the map adapter. */
interface TableMapHost {
    GeoLeaf?: {
        Core?: { getMap?(): TableMap | null };
        getAllMaps?(): TableMap[];
    };
}

const _g: TableMapHost = (
    typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : {}
) as TableMapHost;

let _initialized = false;

/** Acquires the active map adapter from the runtime host (null when unavailable). */
function _acquireMap(): TableMap | null {
    return _g.GeoLeaf?.Core?.getMap?.() ?? _g.GeoLeaf?.getAllMaps?.()[0] ?? null;
}

/**
 * Builds the table panel on demand (lazy). Idempotent: a no-op once the panel
 * container exists. Returns true when the table is built and usable.
 */
function ensureInitialized(): boolean {
    if (tableState._container) return true;
    if (!getPluginConfig().enabled) return false;
    const map = _acquireMap();
    if (!map) return false;
    Table.init({ map });
    return !!tableState._container;
}

/**
 * On map ready, build eagerly ONLY for a table open at boot — `defaultVisible` (init() then
 * calls show()). Otherwise stay lazy — the panel is built on the
 * first press of its function via {@link ensureInitialized}.
 */
function _openAtBoot(): void {
    if (!getPluginConfig().enabled) return;
    if (getPluginConfig().defaultVisible !== true) return;
    ensureInitialized();
}

/**
 * Mount and teardown of the table panel.
 *
 * Separated from the rendering so the panel can be rebuilt without re-registering its seams —
 * the same split the layer manager and the legend follow.
 */
export const TableLifecycle = {
    /**
     * Subscribes to the boot, so that a table that starts open mounts when the map exists.
     * Idempotent — safe to call multiple times.
     */
    init(): void {
        if (_initialized) return;
        _initialized = true;
        if (typeof document !== "undefined") {
            // The first of the two: the theme applied is what reveals the application, which
            // frames its start view then. Opened before, the table has taken its room and
            // the view is framed in the map that is left. A profile without a theme has only
            // the second. Built once, the panel is not built again by a later theme.
            document.addEventListener("geoleaf:theme:applied", _openAtBoot);
            document.addEventListener("geoleaf:map:ready", _openAtBoot);
        }
    },

    /**
     * Lazily builds the table panel (no-op if already built). Returns true when
     * the table is ready to be toggled. Called by the toolbar action handler so the
     * panel is created on the first click rather than at boot.
     */
    ensureInitialized,

    /**
     * Shows the table, building it first when nothing has yet — the menu and the public API
     * both come through here. Before the map exists there is nothing to build on: it says so.
     */
    show(): void {
        if (ensureInitialized()) Table.show();
        else Log.warn("[Table] Not shown: the table is disabled, or the map is not there yet");
    },

    /** Closes the table when it is open, otherwise shows it as {@link TableLifecycle.show} does. */
    toggle(): void {
        if (Table.isOpen()) Table.hide();
        else this.show();
    },

    /** Whether the panel exists already — before {@link ensureInitialized} builds it. */
    isBuilt: (): boolean => !!tableState._container,

    /**
     * Takes the table down with the application — see `Table.destroy()`. The next activation,
     * or the next `geoleaf:map:ready` of an open-at-boot table, builds it again.
     */
    destroy(): void {
        Table.destroy();
    },
};
