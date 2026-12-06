/*!
 * @geoleaf-plugins/measure — Measuring with the keyboard
 * © 2026 Mattieu Pottier — MIT License
 *
 * The click and drag tools, offered to the keyboard through the core's pointer (`map-access`):
 * a reticle moved by the arrows, typed coordinates, or a click — one panel for all three.
 *
 * - **Distance and polygon** take a run of points: each point is a vertex, Backspace removes the
 *   last one, « Finish » closes the measure. A polygon needs three vertices, a distance two; a
 *   run finished with fewer is dropped, as a cancelled one is.
 * - **Rectangle and circle** take two points — two opposite corners, a centre and a point of the
 *   edge — in place of the press, drag and release the pointer needs. The run stops itself on
 *   the second point.
 * - **The tooltip annotation** takes one point.
 *
 * A keyboard run measures once and gives the tool back: the button's state goes off, the focus
 * returns to it. The pointer tools stay armed for the next measure; a keyboard user starts the
 * next one from the button.
 * https://geoleaf.dev
 */
import {
    addVertex,
    cancelSession,
    closeAsPolygon,
    finishSession,
    removeLastVertex,
    startSession,
} from "../measure-engine.js";
import { createOverlay } from "../annotation-overlays.js";
import { _getLabel } from "../internal.js";
import type { MeasureToolId } from "../types.js";
import { commitCircle } from "./tool-circle.js";
import { commitRect } from "./tool-rect.js";

/** A point from the core's pointer, in decimal degrees. */
interface PointerLatLng {
    readonly lng: number;
    readonly lat: number;
}

/** A run of points under way: what the core's pointer hands back. */
interface PointerSession {
    stop(): void;
}

/**
 * What this module calls of the core's pointer — `getMapAccess()` answers it.
 *
 * ⚠️ Written here, not imported: host-runtime is private, and a type of it named in this
 * module's exported signature would reach the published declarations, where it cannot resolve.
 */
interface KeyboardPointer {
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
    }): Promise<PointerSession>;
}

/** The tools a keyboard run can drive. GPS is not one: it measures by moving, not by pointing. */
type KeyboardMeasureType = "distance" | "polygon" | "rect" | "circle" | "annotation-tooltip";

const KEYBOARD_TYPES: ReadonlySet<string> = new Set<KeyboardMeasureType>([
    "distance",
    "polygon",
    "rect",
    "circle",
    "annotation-tooltip",
]);

/** Whether `type` has a keyboard run. */
export function measuresWithKeyboard(type: MeasureToolId | null): type is KeyboardMeasureType {
    return type !== null && KEYBOARD_TYPES.has(type);
}

/**
 * The pointer panel's title. A tool's own name says enough for a run of points or one point;
 * the rectangle and the circle say what their two points are.
 */
const _PROMPTS: Readonly<Record<KeyboardMeasureType, string>> = {
    distance: "measure.tool.distance",
    polygon: "measure.tool.polygon",
    rect: "measure.keyboard.prompt.rect",
    circle: "measure.keyboard.prompt.circle",
    "annotation-tooltip": "measure.tool.annotationTooltip",
};

/** The run under way, to be ended when another tool is armed. */
let _end: (() => void) | null = null;

/** `[lng, lat]` from the pointer's `{ lng, lat }`. */
function _coord(p: PointerLatLng): [number, number] {
    return [p.lng, p.lat];
}

/**
 * Ends the keyboard run under way, if any, without measuring. Idempotent.
 */
export function stopKeyboardMeasure(): void {
    _end?.();
}

/**
 * Measures once with `type`, through the core's pointer.
 *
 * @param access - The core's map access, from `getMapAccess()`.
 * @param type - The tool.
 * @param done - Called once, when the run ends — measured, cancelled or replaced.
 * @param returnFocusTo - Where the focus goes once done; the tool's button.
 */
export function measureWithKeyboard(
    access: KeyboardPointer,
    type: KeyboardMeasureType,
    done: () => void,
    returnFocusTo?: HTMLElement
): void {
    stopKeyboardMeasure();
    let live = true;
    let handle: PointerSession | null = null;
    const end = (): void => {
        if (!live) return;
        live = false;
        _end = null;
        handle?.stop();
        if (type === "distance" || type === "polygon") cancelSession();
        done();
    };
    _end = end;
    const prompt = _getLabel(_PROMPTS[type]);
    const focus = returnFocusTo ? { returnFocusTo } : {};

    if (type === "annotation-tooltip") {
        void access
            .pickPoint({ prompt, ...focus })
            .then((p) => {
                if (live && p) createOverlay(_coord(p));
                end();
            })
            .catch(end);
        return;
    }

    if (type === "rect" || type === "circle") {
        let first: [number, number] | null = null;
        void access
            .startPointSession({
                prompt,
                ...focus,
                onPoint: (p) => {
                    if (!live) return;
                    if (!first) {
                        first = _coord(p);
                        return;
                    }
                    (type === "rect" ? commitRect : commitCircle)(first, _coord(p));
                    end();
                },
                onUndo: () => void (first = null),
                onFinish: end,
                onCancel: end,
            })
            .then((h) => {
                handle = h;
                if (!live) h.stop();
            })
            .catch(end);
        return;
    }

    const polygon = type === "polygon";
    startSession(polygon ? "polygon" : "line");
    void access
        .startPointSession({
            prompt,
            ...focus,
            onPoint: (p) => {
                if (live) addVertex(_coord(p));
            },
            onUndo: () => {
                if (live) removeLastVertex();
            },
            onFinish: (points) => {
                if (!live) return;
                if (points.length >= (polygon ? 3 : 2)) {
                    if (polygon) closeAsPolygon();
                    finishSession();
                }
                end();
            },
            onCancel: end,
        })
        .then((h) => {
            handle = h;
            if (!live) h.stop();
        })
        .catch(end);
}
