/*!
 * @geoleaf-plugins/editor — Drawing with the keyboard
 * © 2026 Mattieu Pottier — MIT License
 *
 * The creation tools, offered to the keyboard through the core's pointer (`map-access`): a
 * reticle moved by the arrows, typed coordinates, or a click — one panel for all three.
 *
 * - **Point** takes one point.
 * - **Line, polyline and polygon** take a run of points: each point is a vertex, Backspace
 *   removes the last one, « Finish » closes the shape. The shape is drawn as it grows — from
 *   two vertices for a line, three for a polygon — since the core's pointer draws nothing.
 *   A run finished short, or cancelled, leaves nothing behind.
 *
 * A finished shape enters the same creation flow as a traced one: the drawing engine's
 * « finish » is played for it, which records the creation, opens the attribute form, and
 * keeps the draft until the form saves or cancels.
 *
 * A keyboard run draws once and gives the tool back, the focus returning to its button.
 * https://geoleaf.dev
 */
import type { GeoJSONStoreFeatures, GeoJSONStoreGeometries } from "terra-draw";
import type { EditorTool } from "../types.js";
import type { TerraDrawAdapterCallbacks, TerraDrawAdapterInstance } from "./terra-draw-adapter.js";
import { geometryTypeForMode, getModeNameForTool } from "./mode-names.js";
import { setKeyboardSketching } from "./sketch-state.js";
import { _getLabel } from "../internal.js";

/** A point from the core's pointer, in decimal degrees. */
export interface PointerLatLng {
    readonly lng: number;
    readonly lat: number;
}

/**
 * What the keyboard runs call of the core's pointer — `getMapAccess()` answers it.
 *
 * ⚠️ Written here, not imported: host-runtime is private, and a type of it named in an
 * exported signature would reach the published declarations, where it cannot resolve.
 */
export interface KeyboardPointer {
    pickPoint(options: {
        prompt?: string;
        returnFocusTo?: HTMLElement;
    }): Promise<PointerLatLng | null>;
    startPointSession(options: {
        prompt?: string;
        returnFocusTo?: HTMLElement;
        onPoint(lngLat: PointerLatLng, index: number): void;
        onUndo?(removed: PointerLatLng): void;
        onFinish?(points: readonly PointerLatLng[]): void;
        onCancel?(points: readonly PointerLatLng[]): void;
    }): Promise<{ stop(): void }>;
}

/** The drawing engine's precision: it refuses a coordinate with more decimals. */
const _FACTOR = 10 ** 9;

/** `[lng, lat]`, rounded to what the drawing engine accepts. */
export function toEngineCoord(p: PointerLatLng): [number, number] {
    return [Math.round(p.lng * _FACTOR) / _FACTOR, Math.round(p.lat * _FACTOR) / _FACTOR];
}

/** Whether `tool` draws with the keyboard: the four creation tools. */
export function drawsWithKeyboard(tool: EditorTool | null): boolean {
    return tool === "point" || tool === "line" || tool === "polyline" || tool === "polygon";
}

/** The geometry of `coords` for the tool's mode, or `null` while too short to draw. */
function _geometry(polygon: boolean, coords: [number, number][]): GeoJSONStoreGeometries | null {
    if (polygon) {
        if (coords.length < 3) return null;
        const first = coords[0] as [number, number];
        return { type: "Polygon", coordinates: [[...coords, first]] };
    }
    return coords.length < 2 ? null : { type: "LineString", coordinates: coords };
}

/** The run under way, to be ended when another tool is armed. */
let _end: (() => void) | null = null;

/** Ends the keyboard run under way, if any, drawing nothing. Idempotent. */
export function stopKeyboardDraw(): void {
    _end?.();
}

/**
 * Draws one shape with `tool`, through the core's pointer.
 *
 * @param access - The core's map access, from `getMapAccess()`.
 * @param adapter - The drawing engine, started.
 * @param callbacks - The engine's live callbacks: their « finish » opens the creation flow.
 * @param tool - A creation tool — see {@link drawsWithKeyboard}.
 * @param done - Called once, when the run ends: drawn, cancelled or replaced.
 * @param returnFocusTo - Where the focus goes once done; the tool's button.
 */
export function drawWithKeyboard(
    access: KeyboardPointer,
    adapter: TerraDrawAdapterInstance,
    callbacks: TerraDrawAdapterCallbacks,
    tool: EditorTool,
    done: () => void,
    returnFocusTo?: HTMLElement
): void {
    stopKeyboardDraw();
    const mode = getModeNameForTool(tool) ?? tool;
    const polygon = tool === "polygon";
    const coords: [number, number][] = [];
    let id: string | null = null;
    let handle: { stop(): void } | null = null;
    let live = true;

    const end = (keep: boolean): void => {
        if (!live) return;
        live = false;
        _end = null;
        setKeyboardSketching(false);
        handle?.stop();
        if (!keep && id && adapter.getFeature(id)) adapter.removeFeatures([id]);
        done();
        // The creation flow comes after `done`: it opens a form, and the tool is given back.
        if (keep && id) callbacks.onFinish(id, geometryTypeForMode(mode), "draw");
    };
    _end = () => end(false);

    /** Draws the shape as it stands, adding it on the first valid geometry. */
    const redraw = (): void => {
        setKeyboardSketching(coords.length > 0);
        const geometry = _geometry(polygon, coords);
        if (!geometry) {
            if (id && adapter.getFeature(id)) adapter.removeFeatures([id]);
            id = null;
        } else if (id) {
            adapter.updateFeatureGeometry(id, geometry);
        } else {
            id = adapter.addFeature(_feature(geometry, mode));
        }
    };

    const prompt = _getLabel(`editor.tool.${tool}.label`);
    const focus = returnFocusTo ? { returnFocusTo } : {};

    if (tool === "point") {
        void access
            .pickPoint({ prompt, ...focus })
            .then((p) => {
                if (live && p) {
                    id = adapter.addFeature(
                        _feature({ type: "Point", coordinates: toEngineCoord(p) }, mode)
                    );
                }
                end(id !== null);
            })
            .catch(() => end(false));
        return;
    }

    void access
        .startPointSession({
            prompt,
            ...focus,
            onPoint: (p) => {
                if (!live) return;
                coords.push(toEngineCoord(p));
                redraw();
            },
            onUndo: () => {
                if (!live) return;
                coords.pop();
                redraw();
            },
            onFinish: () => end(id !== null),
            onCancel: () => end(false),
        })
        .then((h) => {
            handle = h;
            if (!live) h.stop();
        })
        .catch(() => end(false));
}

/** A feature the drawing engine accepts: its mode named in its properties. */
function _feature(geometry: GeoJSONStoreGeometries, mode: string): GeoJSONStoreFeatures {
    return { type: "Feature", geometry, properties: { mode } };
}
