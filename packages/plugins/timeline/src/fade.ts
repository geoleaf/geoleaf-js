/*!
 * @geoleaf-plugins/timeline — Opacities
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What fades, and to how much.
 *
 * Only opacities the graphics card applies to a whole layer are touched: a value computed from each
 * feature would send the layer through its workers again at every frame. Such a line or fill fades by
 * its layer opacity; such a circle does not fade, and changes with the date.
 */

import type { EngineLayer, EngineMap } from "./engine.js";

/** One opacity of one engine layer. */
export interface Fade {
    readonly layer: string;
    readonly property: string;
    /** Its value when nothing fades; `undefined` for the engine's default, 1. */
    readonly value: unknown;
    /** Its value as a number, when it is one. */
    readonly level: number | null;
}

const OPACITIES: Readonly<Record<string, readonly string[]>> = {
    fill: ["fill-opacity"],
    line: ["line-opacity"],
    circle: ["circle-opacity", "circle-stroke-opacity"],
    raster: ["raster-opacity"],
    symbol: ["text-opacity", "icon-opacity"],
};

const PER_FEATURE =
    /"(get|has|feature-state|properties|id|geometry-type|within|distance|property|accumulated)"/;

const isPerFeature = (value: unknown): boolean =>
    typeof value === "object" && value !== null && PER_FEATURE.test(JSON.stringify(value));

const isCurve = (value: unknown): value is unknown[] =>
    Array.isArray(value) && (value[0] === "interpolate" || value[0] === "step");

function fadeOf(layer: EngineLayer, property: string): Fade | null {
    const value = layer.paint?.[property];
    if (value === undefined || typeof value === "number") {
        return { layer: layer.id, property, value, level: value ?? 1 };
    }
    if (isCurve(value) && !isPerFeature(value)) {
        return { layer: layer.id, property, value, level: null };
    }
    const whole = `${layer.type}-layer-opacity`;
    if (property !== `${layer.type}-opacity` || !["fill", "line"].includes(layer.type)) return null;
    const own = layer.paint?.[whole];
    if (own !== undefined && typeof own !== "number") return null;
    return { layer: layer.id, property: whole, value: own, level: null };
}

/**
 * The opacities that fade a layer.
 *
 * @param layer - The engine layer.
 * @returns Them, or `null` when it does not fade: a label, a volume, a circle whose opacity
 *   depends on the feature.
 */
export function fadesOf(layer: EngineLayer): Fade[] | null {
    const isLabel = layer.type === "symbol" && !layer.id.endsWith("cluster-count");
    const properties = isLabel ? undefined : OPACITIES[layer.type];
    if (!properties || layer.id.endsWith("-hit")) return null;
    const fades = properties.map((property) => fadeOf(layer, property));
    return fades.every((fade) => fade !== null) ? fades : null;
}

/** An opacity value times a share: a number, or a curve by zoom, whose outputs are what scales. */
function scaled(value: unknown, share: number): unknown {
    if (!isCurve(value)) return (typeof value === "number" ? value : 1) * share;
    // ["interpolate", kind, input, z, out, z, out…] and ["step", input, out, z, out…].
    const first = value[0] === "step" ? 2 : 4;
    return value.map((item, i) =>
        i < first || (i - first) % 2 === 1
            ? item
            : typeof item === "number"
              ? item * share
              : ["*", share, item]
    );
}

/**
 * Draws a layer at a share of its own opacity, at once.
 *
 * @param map - The map.
 * @param fade - The opacity.
 * @param share - From 0, hidden, to 1, as declared.
 */
export function drawAt(map: EngineMap, fade: Fade, share: number): void {
    if (map.getLayer(fade.layer) === undefined) return;
    map.setPaintProperty(fade.layer, fade.property, scaled(fade.value, share));
}

/**
 * Takes the engine's own transition off an opacity, so that a value set is a value drawn.
 *
 * @param map - The map.
 * @param fade - The opacity.
 */
export function cutTransition(map: EngineMap, fade: Fade): void {
    if (map.getLayer(fade.layer) === undefined) return;
    map.setPaintProperty(fade.layer, `${fade.property}-transition`, { duration: 0, delay: 0 });
}

/**
 * Gives an opacity back the value it had.
 *
 * @param map - The map.
 * @param fade - The opacity.
 */
export function restore(map: EngineMap, fade: Fade): void {
    if (map.getLayer(fade.layer) === undefined) return;
    map.setPaintProperty(fade.layer, fade.property, fade.value ?? null);
}

/** The opacity a share is computed from when none is known, and the most one may count for. */
const UNKNOWN = 0.6;
const MOST = 0.9;

/**
 * What is left of the old date while the new one comes in over it.
 *
 * Two layers half faded let the map show through: the old one has to stay longer than the new one is
 * short of, by an amount that depends on their opacity. Over the same shapes, the sum is then what a
 * single layer draws. Where shapes leave, a full layer would hold them to the last frame: its opacity
 * then counts for less, and they fade.
 *
 * @param share - The share of the new date, from 0 to 1.
 * @param level - The opacity of the layer, or `null` when it is not a number.
 * @param isSameShape - Whether both dates draw the same shapes.
 * @returns The share of the old date, from 1 to 0.
 */
export function remaining(share: number, level: number | null, isSameShape: boolean): number {
    if (share >= 1) return 0;
    const opacity = level ?? UNKNOWN;
    return (1 - share) / (1 - (isSameShape ? opacity : Math.min(opacity, MOST)) * share);
}
