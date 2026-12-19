/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Cluster capability — how a cluster is drawn.
 *
 * Reads a declared `style` block (`modules.cluster.style`, or a layer's `clustering.style`) over
 * the style it overrides, key by key. The schema closes the block, but a style may reach the map
 * without being validated: every value is checked again here, and a wrong one is said in the
 * console and left out — the level below then applies.
 */

import type {
    ClusterLabelStyle,
    ClusterStep,
    ClusterStyle,
    ResolvedClusterStyle,
} from "../../contracts/map-adapter.types.js";
import { getLog } from "../../utils/general/di-accessors.js";

const _HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Wrong keys already said: the module's style is read again at each layer. */
const _said = new Set<string>();

type Check = (value: unknown) => boolean;

const _hex: Check = (v) => typeof v === "string" && _HEX.test(v);
const _bool: Check = (v) => typeof v === "boolean";
const _between =
    (min: number, max: number): Check =>
    (v) =>
        typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

function _warn(where: string, key: string): void {
    const message =
        `[GeoLeaf.Cluster] ${where}: "${key}" is invalid — ignored, the level below applies ` +
        "(the module for a layer, the built-in style for the module).";
    if (_said.has(message)) return;
    _said.add(message);
    getLog().warn?.(message);
}

/** The block as an object to read keys from; an empty one when it is absent or not an object. */
function _block(value: unknown, where: string, key: string): Record<string, unknown> {
    if (value === undefined) return {};
    if (value && typeof value === "object" && !Array.isArray(value)) {
        return value as Record<string, unknown>;
    }
    _warn(where, key);
    return {};
}

function _validStep(value: unknown, index: number, previous: unknown): boolean {
    const step = value as Partial<ClusterStep> | null;
    if (!step || typeof step !== "object") return false;
    const from = step.from;
    const ordered = index === 0 ? from === 0 : (from as number) > (previous as ClusterStep).from;
    return (
        Number.isInteger(from) &&
        ordered &&
        _hex(step.fillColor) &&
        _between(2, 80)(step.radius) &&
        (step.color === undefined || _hex(step.color))
    );
}

/** A step list is right as a whole or not at all: the engine refuses an unordered one. */
const _steps: Check = (v) =>
    Array.isArray(v) && v.length > 0 && v.every((step, i) => _validStep(step, i, v[i - 1]));

/**
 * Reads a declared cluster style over the one it overrides.
 *
 * Each key is taken alone, the three parts of `label` included; `steps` is replaced as a whole.
 * The nearest level wins: a `color` declared here without `steps` of its own also replaces the
 * colours the steps below carry.
 *
 * @param declared - The `style` block, as written in the profile.
 * @param base - The style it overrides, complete.
 * @param where - Where the block was read, for the console.
 * @returns A complete style; `base` is not changed.
 * @example
 * resolveClusterStyle({ weight: 6 }, defaultClusterStyle(), "modules.cluster.style").weight; // 6
 */
export function resolveClusterStyle(
    declared: unknown,
    base: ResolvedClusterStyle,
    where: string
): ResolvedClusterStyle {
    const style = _block(declared, where, "style") as ClusterStyle;
    const label = _block(style.label, where, "label") as ClusterLabelStyle;
    const font = _block(label.font, where, "label.font") as NonNullable<ClusterLabelStyle["font"]>;
    const buffer = _block(label.buffer, where, "label.buffer") as NonNullable<
        ClusterLabelStyle["buffer"]
    >;
    const pick = <T>(value: T | undefined, below: T, key: string, check: Check): T => {
        if (value === undefined) return below;
        if (check(value)) return value;
        _warn(where, key);
        return below;
    };

    const steps = pick(style.steps, base.steps, "steps", _steps);
    const color = pick(style.color, base.color, "color", _hex);
    // The steps come from the level below and the colour from this one: this one wins.
    const recoloured = steps === base.steps && style.color !== undefined && _hex(style.color);
    return {
        steps: steps.map((step) => (recoloured ? { ...step, color } : { ...step })),
        fillOpacity: pick(style.fillOpacity, base.fillOpacity, "fillOpacity", _between(0, 1)),
        blur: pick(style.blur, base.blur, "blur", _between(0, 1)),
        color,
        weight: pick(style.weight, base.weight, "weight", _between(0, 30)),
        opacity: pick(style.opacity, base.opacity, "opacity", _between(0, 1)),
        label: {
            color: pick(label.color, base.label.color, "label.color", _hex),
            font: {
                sizePt: pick(
                    font.sizePt,
                    base.label.font.sizePt,
                    "label.font.sizePt",
                    _between(1, 72)
                ),
            },
            buffer: {
                enabled: pick(
                    buffer.enabled,
                    base.label.buffer.enabled,
                    "label.buffer.enabled",
                    _bool
                ),
                color: pick(buffer.color, base.label.buffer.color, "label.buffer.color", _hex),
                sizePx: pick(
                    buffer.sizePx,
                    base.label.buffer.sizePx,
                    "label.buffer.sizePx",
                    _between(0, 10)
                ),
            },
        },
    };
}
