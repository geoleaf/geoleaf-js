/*!
 * @geoleaf-plugins/measure — The kinds the keyboard measures
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Which kinds run through the core's pointer. Apart from the runs themselves, which the options of
 * the tool must not import: they are drawn by what the options start.
 */
import type { MeasureToolId } from "../types.js";

/** The tools a keyboard run can drive. GPS is not one: it measures by moving, not by pointing. */
export type KeyboardMeasureType = "distance" | "polygon" | "rect" | "circle" | "annotation-tooltip";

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
