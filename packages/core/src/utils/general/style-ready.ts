/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Waiting for a map's style to be ready — the one reliable wake-up, in one place.
 *
 * MapLibre refuses `addSource` / `addLayer` while its style is not done loading, by THROWING
 * "Style is not done loading". The map is born on an inline empty style that loads
 * asynchronously, and every `setStyle` opens the same window again — so anything that builds
 * a source early, at boot or during a basemap switch, has to wait.
 *
 * 🛑 WAIT FOR THE STYLE, NOT FOR ITS TILES. The engine's refusal reads one flag, the style's own
 * `_loaded` (`Style._checkLoaded`, MapLibre 6.12 and 6.22). `isStyleLoaded()` is much stronger:
 * it is also false while ANY tile of ANY source, or the sprite, is in flight. And the engine sets
 * no deadline on a request — a tile whose server never answers stays `loading`, `isStyleLoaded()`
 * stays false, and once the other requests settle the map emits nothing more. Waiting on it left a
 * basemap switch pending for good, on a map left with no basemap at all, when a vector tile
 * server failed to answer a few concurrent requests. {@link isStyleEditable} reads the flag the
 * engine reads, and falls back on `isStyleLoaded()` for a map that does not expose it.
 *
 * ⚠️ AND A DEADLINE, AS A NET. A style whose own document never arrives keeps even that flag
 * false. {@link onStyleEditable} therefore gives up after `STYLE_READY_DEADLINE_MS` (10 s) and lets
 * its caller act anyway: replacing a stalled style is precisely what a basemap switch can do,
 * and a layer whose `addSource` is then refused fails visibly instead of never settling.
 *
 * 🛑 WAITING FOR ONE `styledata` IS NOT WAITING FOR THE STYLE. Measured on `deploy-full` /
 * `tourism` at boot (the reasoning is written out in `kernel/basemaps/registry.ts`, where it was
 * paid for): the last `styledata` lands ~140 ms BEFORE `isStyleLoaded()` flips, and none
 * follows — the flip is carried by a `sourcedata`, and `idle` may never come on a rich profile.
 * A single `once("styledata")` therefore resumes on a style still loading. The predicate is
 * re-tested on each of the three events, and the listener leaves as soon as it holds.
 *
 * @version 3.28.0
 */

import { Log } from "../log/index.js";

/**
 * The events on which the style's readiness is re-tested. Their union is what makes the
 * wake-up reliable: `styledata` for the style, `sourcedata` for the flip that is most often
 * carried by a source, `idle` as a net for a map that settles without either.
 */
const STYLE_READY_EVENTS = ["styledata", "sourcedata", "idle"] as const;

/**
 * How long a wait on the style lasts at most, in milliseconds, before its caller acts anyway.
 * Far above a style that loads (a document and its sources' metadata, well under a second on a
 * working network), far below a user giving up on a map that shows nothing.
 */
const STYLE_READY_DEADLINE_MS = 10_000;

/** The members of a map this reads — a structural view, so no engine type is imported. */
export interface StyleReadyMap {
    isStyleLoaded(): boolean | void;
    on(type: string, listener: () => void): unknown;
    off?(type: string, listener: () => void): unknown;
    /** The engine's style, read for its own `_loaded` flag only. */
    style?: { _loaded?: unknown } | null;
}

/**
 * Whether the map's style accepts `addSource` / `addLayer` now — its document loaded, whatever
 * its tiles are doing.
 *
 * Reads the flag the engine itself tests before refusing (`style._loaded`); a map that does not
 * expose it is judged by `isStyleLoaded()`, which is stronger but never wrong in this direction,
 * and a map with neither is taken as ready.
 *
 * @param map - The native map (or any object with its `isStyleLoaded` and, optionally, `style`).
 * @returns `true` when a source or a layer may be added.
 * @example
 * if (isStyleEditable(map)) map.addSource("gl-src-roads", spec);
 */
export function isStyleEditable(map: StyleReadyMap): boolean {
    const flag = map.style?._loaded;
    if (typeof flag === "boolean") return flag;
    // A structural map with neither is taken as ready, as the waits this replaces took it.
    if (typeof map.isStyleLoaded !== "function") return true;
    return map.isStyleLoaded() === true;
}

/**
 * Calls `onReady` once the style is editable ({@link isStyleEditable}), or once `deadlineMs` has
 * passed without it.
 *
 * Listens on the three events above, re-tests the predicate on each emission, and detaches
 * from all three — and clears its timer — before calling back. The call back happens INSIDE the
 * engine's emission when the style gets ready: a caller that replaces the style defers its work
 * itself (a microtask), as `setBaseLayer` does.
 *
 * @param map - The native map (or any object with its `isStyleLoaded` / `on` / `off`).
 * @param onReady - Called once; its argument is `true` when the deadline, not the style, woke it.
 * @param deadlineMs - The net, `STYLE_READY_DEADLINE_MS` (10 s) by default.
 * @returns A function that cancels the wait without calling back.
 * @example
 * const cancel = onStyleEditable(map, (late) => apply(late));
 * // …later, if the work is no longer wanted:
 * cancel();
 */
export function onStyleEditable(
    map: StyleReadyMap,
    onReady: (byDeadline: boolean) => void,
    deadlineMs: number = STYLE_READY_DEADLINE_MS
): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const detach = () => {
        if (timer !== undefined) clearTimeout(timer);
        timer = undefined;
        for (const evt of STYLE_READY_EVENTS) map.off?.(evt, onEvent);
    };
    const onEvent = () => {
        if (!isStyleEditable(map)) return;
        detach();
        onReady(false);
    };
    for (const evt of STYLE_READY_EVENTS) map.on(evt, onEvent);
    timer = setTimeout(() => {
        detach();
        onReady(true);
    }, deadlineMs);
    return detach;
}

/**
 * Resolves once the map's style accepts sources and layers ({@link isStyleEditable}) — or, as a
 * net, after `deadlineMs`, with a warning.
 *
 * Resolves at once when the style already does. It never rejects: past the deadline, the caller's
 * own `addSource` decides, and a refusal there surfaces as that caller's error.
 *
 * @param map - The native map (or any object with its `isStyleLoaded` / `on` / `off`).
 * @param deadlineMs - The net, `STYLE_READY_DEADLINE_MS` (10 s) by default.
 * @returns A promise settled when `addSource` / `addLayer` may be called, or the deadline passed.
 * @example
 * await whenStyleReady(map);
 * map.addSource("gl-src-roads", spec);
 */
export function whenStyleReady(
    map: StyleReadyMap,
    deadlineMs: number = STYLE_READY_DEADLINE_MS
): Promise<void> {
    if (isStyleEditable(map)) return Promise.resolve();
    return new Promise<void>((resolve) => {
        onStyleEditable(
            map,
            (late) => {
                if (late) {
                    Log.warn(
                        `[GeoLeaf] The map's style is still loading after ${deadlineMs} ms; going on anyway.`
                    );
                }
                resolve();
            },
            deadlineMs
        );
    });
}
