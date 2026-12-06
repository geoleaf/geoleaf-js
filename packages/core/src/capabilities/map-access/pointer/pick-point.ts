/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Keyboard pointer — the three ways a tool asks for positions: one point, an extent, a run of
 * points. All three go through the same pointer (`keyboard-pointer.ts`), so a keyboard user
 * learns one set of keys for every tool.
 *
 * Without a map, each answers "nothing" (`null`, or a session that never starts) rather than
 * throwing: a caller keeps its pointer path and decides what to say.
 */

import type { GeoLeafBounds, GeoLeafLatLng } from "../../../contracts/map-adapter.types.js";
import { announce } from "../../../kernel/shared/index.js";
import { handleFocusTrap } from "../../../utils/controls/focus-trap.js";
import { getLabel } from "../../../utils/i18n/i18n.js";
import { getMapAdapter } from "../map-ref.js";
import { runPointer, type PointerRun } from "./keyboard-pointer.js";

/** Options of {@link pickPoint} and {@link pickExtent}. */
export interface PickOptions {
    /** What is asked, said as the panel's title. Defaults to a generic sentence. */
    readonly prompt?: string;
    /** Where the focus goes once done. Defaults to the element focused at the call. */
    readonly returnFocusTo?: HTMLElement;
}

/** Options of {@link startPointSession}. */
export interface PointSessionOptions extends PickOptions {
    /** A point was added; `index` is its rank, from 0. */
    onPoint(lngLat: GeoLeafLatLng, index: number): void;
    /** The last point was removed (Backspace or the undo button). */
    onUndo?(removed: GeoLeafLatLng): void;
    /** The user finished the run; `points` is every point still in it. */
    onFinish?(points: readonly GeoLeafLatLng[]): void;
    /** The user cancelled the run (Escape or the cancel button). */
    onCancel?(points: readonly GeoLeafLatLng[]): void;
}

/** A running session. */
export interface PointSessionHandle {
    /** The points so far. */
    points(): readonly GeoLeafLatLng[];
    /** Ends the session without calling `onFinish` or `onCancel`. */
    stop(): void;
}

/** The element focused now, when it is one the focus can come back to. */
function _currentFocus(): HTMLElement | null {
    const a = document.activeElement;
    return a instanceof HTMLElement && a !== document.body ? a : null;
}

/** A plain `{ lng, lat }`: an engine object would leak its methods to the caller. */
function _plain(ll: GeoLeafLatLng): GeoLeafLatLng {
    return { lng: ll.lng, lat: ll.lat };
}

/**
 * Asks for one point. See `MapAccessPublicApi.pickPoint`.
 */
export function pickPoint(options: PickOptions = {}): Promise<GeoLeafLatLng | null> {
    const adapter = getMapAdapter();
    if (!adapter) return Promise.resolve(null);
    return new Promise((resolve) => {
        let run: PointerRun | null = null;
        const settle = (v: GeoLeafLatLng | null): void => {
            run?.close();
            resolve(v);
        };
        run = runPointer(adapter, {
            prompt: options.prompt ?? getLabel("map_access.pointer.prompt"),
            session: false,
            returnFocusTo: options.returnFocusTo ?? _currentFocus(),
            onPick: (ll) => settle(_plain(ll)),
            onCancel: () => settle(null),
        });
    });
}

/** The smallest extent holding both corners. */
function _boundsOf(a: GeoLeafLatLng, b: GeoLeafLatLng): GeoLeafBounds {
    return {
        north: Math.max(a.lat, b.lat),
        south: Math.min(a.lat, b.lat),
        east: Math.max(a.lng, b.lng),
        west: Math.min(a.lng, b.lng),
    };
}

/** The extent chooser: "the current view" first, then "two corners", then cancel. */
function _chooseExtentMode(
    container: HTMLElement,
    prompt: string
): Promise<"view" | "corners" | null> {
    return new Promise((resolve) => {
        const root = document.createElement("section");
        root.className = "gl-map-pointer gl-map-pointer--chooser";
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-labelledby", "gl-map-extent-title");
        const title = document.createElement("h2");
        title.id = "gl-map-extent-title";
        title.className = "gl-map-pointer__title";
        title.textContent = prompt;
        const actions = document.createElement("div");
        actions.className = "gl-map-pointer__actions";
        const choices: Array<["view" | "corners" | null, string]> = [
            ["view", "map_access.extent.current_view"],
            ["corners", "map_access.extent.two_corners"],
            [null, "map_access.pointer.cancel"],
        ];
        const done = (v: "view" | "corners" | null): void => {
            root.remove();
            resolve(v);
        };
        for (const [value, key] of choices) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = value ? "gl-map-pointer__validate" : "gl-map-pointer__cancel";
            b.textContent = getLabel(key);
            b.addEventListener("click", () => done(value));
            actions.appendChild(b);
        }
        root.addEventListener("keydown", (e) => {
            if (e.key === "Tab") handleFocusTrap(root, e);
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                done(null);
            }
        });
        root.append(title, actions);
        container.appendChild(root);
        (actions.firstElementChild as HTMLElement).focus();
    });
}

/**
 * Asks for an extent. See `MapAccessPublicApi.pickExtent`.
 */
export async function pickExtent(options: PickOptions = {}): Promise<GeoLeafBounds | null> {
    const adapter = getMapAdapter();
    if (!adapter) return null;
    const returnFocusTo = options.returnFocusTo ?? _currentFocus();
    const prompt = options.prompt ?? getLabel("map_access.extent.prompt");
    const mode = await _chooseExtentMode(adapter.getContainer(), prompt);
    let result: GeoLeafBounds | null = null;
    if (mode === "view") {
        const b = adapter.getBounds();
        result = { north: b.north, south: b.south, east: b.east, west: b.west };
    } else if (mode === "corners") {
        const first = await pickPoint({ prompt: getLabel("map_access.extent.first_corner") });
        const second = first
            ? await pickPoint({ prompt: getLabel("map_access.extent.second_corner") })
            : null;
        result = first && second ? _boundsOf(first, second) : null;
    }
    if (returnFocusTo?.isConnected) returnFocusTo.focus();
    return result;
}

/** "No point", "1 point", "N points". */
function _countText(n: number): string {
    if (n === 0) return getLabel("map_access.pointer.points.none");
    if (n === 1) return getLabel("map_access.pointer.points.one");
    return getLabel("map_access.pointer.points", String(n));
}

/**
 * Asks for a run of points. See `MapAccessPublicApi.startPointSession`.
 */
export function startPointSession(options: PointSessionOptions): PointSessionHandle {
    const points: GeoLeafLatLng[] = [];
    const adapter = getMapAdapter();
    if (!adapter) return { points: () => [], stop: () => undefined };

    let run: PointerRun | null = null;
    const update = (): void => run?.setCount(_countText(points.length));
    run = runPointer(adapter, {
        prompt: options.prompt ?? getLabel("map_access.pointer.prompt.session"),
        session: true,
        returnFocusTo: options.returnFocusTo ?? _currentFocus(),
        onPick: (ll) => {
            const p = _plain(ll);
            points.push(p);
            update();
            announce(getLabel("map_access.pointer.added", String(points.length)), {
                key: "map-access:pointer",
            });
            options.onPoint(p, points.length - 1);
        },
        onUndo: () => {
            const removed = points.pop();
            if (!removed) return false;
            update();
            options.onUndo?.(removed);
            return true;
        },
        onFinish: () => {
            run?.close();
            options.onFinish?.([...points]);
        },
        onCancel: () => {
            run?.close();
            options.onCancel?.([...points]);
        },
    });
    update();
    return { points: () => [...points], stop: () => run?.close() };
}
