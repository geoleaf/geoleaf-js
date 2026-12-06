/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Map-access capability — lifecycle.
 *
 * Listens to `geoleaf:toolbar:action` for {@link MAP_ACCESS_ACTION} and toggles the entity
 * list. The list module is loaded on the first action (`import()`), so the boot payload
 * carries only this listener.
 *
 * It also watches the view's orientation: the first time the map turns or tilts, the compass
 * module is loaded and mounted (a north-up, flat map needs no way back, so most sessions never
 * load it).
 *
 * And it points the map at its detailed description — that same list — through a short hidden
 * text the canvas references (`map-description.ts`).
 *
 * `init()` is idempotent; `_reset()` detaches the listeners, closes an open list and removes the
 * compass and the description.
 */

import type { IMapAdapter } from "../../contracts/map-adapter.contract.js";
import type { GeoLeafRawEventMap } from "../../contracts/event-bus.contract.js";
import { registerLifecycleTeardown, whenAppReady } from "../../kernel/shared/index.js";
import { Log } from "../../utils/log/index.js";
import { getMapAccessConfig } from "./config.js";
import { setMapAdapter } from "./map-ref.js";
import { describeMap } from "./map-description.js";

/** The toolbar action that opens the entity list. */
export const MAP_ACCESS_ACTION = "map-access";

let _started = false;
/** Removes the compass, once mounted. */
let _unmountCompass: (() => void) | null = null;
/** Stops watching the orientation, while the compass is not mounted yet. */
let _stopWatching: (() => void) | null = null;
/** Takes the map's description away, once laid. */
let _undescribe: (() => void) | null = null;

/** Loads the list module and toggles the list, the trigger receiving the focus back. */
function _toggleList(trigger: HTMLElement | null): void {
    import("./panel/feature-list.js")
        .then((m) => m.toggleFeatureList(trigger))
        .catch((err: unknown) => Log.error("[GeoLeaf.MapAccess] list failed to load:", err));
}

function _onToolbarAction(e: Event): void {
    const detail = (e as CustomEvent<GeoLeafRawEventMap["geoleaf:toolbar:action"]>).detail;
    if (detail?.action !== MAP_ACCESS_ACTION) return;
    if (!getMapAccessConfig().enabled) return;
    _toggleList(detail.element ?? null);
}

/**
 * Mounts the compass the first time the view turns or tilts — at once when the profile
 * starts the map turned. An adapter without `getBearing` has no orientation to watch.
 */
function _watchOrientation(adapter: IMapAdapter): void {
    if (!adapter.getBearing || !adapter.resetNorthPitch) return;
    let loading = false;
    const check = (): void => {
        if (loading || !_started) return;
        const bearing = adapter.getBearing?.() ?? 0;
        const pitch = adapter.getPitch?.() ?? 0;
        if (bearing === 0 && pitch === 0) return;
        loading = true;
        _stopWatching?.();
        import("./compass/view-compass.js")
            .then((m) => {
                if (_started) _unmountCompass = m.mountCompass(adapter);
            })
            .catch((err: unknown) => Log.error("[GeoLeaf.MapAccess] compass failed to load:", err));
    };
    adapter.on("rotate", check);
    adapter.on("pitch", check);
    _stopWatching = () => {
        _stopWatching = null;
        try {
            adapter.off("rotate", check);
            adapter.off("pitch", check);
        } catch {
            // A destroy run before this teardown already took the map, and its listeners with
            // it: the adapter refuses the call, and there is nothing left to detach.
        }
    };
    whenAppReady(check);
}

/** Stops watching and removes the compass. */
function _dropCompass(): void {
    _stopWatching?.();
    _unmountCompass?.();
    _unmountCompass = null;
}

/** Closes an open list, if its module was ever loaded. */
function _closeIfLoaded(): void {
    import("./panel/feature-list.js").then((m) => m.closeFeatureList()).catch(() => undefined);
}

/** What `Core.destroy()` runs for this capability: the listener and the map go. */
function _disarmOnDestroy(): void {
    // Stopped first: a step below that throws must not leave the capability started, or a check
    // still to run in the current `app:ready` dispatch reads the destroyed map.
    _started = false;
    try {
        if (typeof document !== "undefined") {
            document.removeEventListener("geoleaf:toolbar:action", _onToolbarAction);
        }
        _dropCompass();
        _undescribe?.();
        _undescribe = null;
    } finally {
        setMapAdapter(null);
    }
}

/** Idempotent lifecycle of the map-access capability. */
export const MapAccessLifecycle = {
    /** Records the map adapter, listens for the toolbar action and watches the orientation. */
    init(adapter: IMapAdapter): void {
        if (_started || typeof document === "undefined") return;
        _started = true;
        setMapAdapter(adapter);
        document.addEventListener("geoleaf:toolbar:action", _onToolbarAction);
        // The map points to the list only when the list can be opened.
        if (getMapAccessConfig().enabled) _undescribe = describeMap(adapter);
        _watchOrientation(adapter);
        registerLifecycleTeardown(_disarmOnDestroy);
    },

    /** Registry destroy / test seam: detaches the listeners, closes the list, drops the compass. */
    _reset(): void {
        try {
            if (typeof document !== "undefined") {
                document.removeEventListener("geoleaf:toolbar:action", _onToolbarAction);
            }
            _closeIfLoaded();
            _dropCompass();
            _undescribe?.();
            _undescribe = null;
        } finally {
            setMapAdapter(null);
            _started = false;
        }
    },
};
