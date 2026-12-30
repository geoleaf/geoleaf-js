/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * A style document's `proportional` block, resolved where the style meets its layer's data.
 *
 * The block declares proportional symbols: one circle per feature, sized by a numeric field.
 * Its scale needs the value drawn at the largest radius — declared (`maxValue`), or the largest
 * value loaded. Like a graduated style's bounds (`style-classes.ts`, whose two entry points call
 * this module), it is computed when the style is applied, and kept while the map is read.
 *
 * The resolved block rides inside the document's `style` (at its root when it has none): every
 * path that hands a style to the adapter — the first load, the style selector, the theme
 * applier — copies that object into what the adapter receives, so none of them has to know the
 * block exists.
 *
 * Needs no capability: the scale is a maximum, and the circles are drawn by the adapter.
 */

import { datedFields } from "../../shared/index.js";
import type {
    ProportionalDeclaration,
    ResolvedProportional,
} from "../../../contracts/map-adapter.types.js";
import { getLog } from "../../../utils/general/di-accessors.js";
import { isUnsafeKey } from "../../../utils/general/object-path-guard.js";
import { recordResolvedProportional } from "../../shared/proportional-slot.js";

type StyleDoc = Record<string, unknown>;

const _HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
/** Bounds of the declared radii, in pixels — the schema's. */
const MAX_RADIUS_RANGE = [2, 80] as const;
const MAX_STROKE_WIDTH = 10;

function _num(value: unknown, min: number, max: number): value is number {
    return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

/** Bounds of the zoom steps: their number, and the map's zooms. */
const ZOOM_STEPS_RANGE = [2, 8] as const;
const ZOOM_RANGE = [0, 24] as const;

/**
 * `radiusByZoom` is absent, or two to eight steps with zooms strictly increasing and radii in
 * the declared bounds.
 */
function _zoomStepsValid(steps: unknown): boolean {
    if (steps === undefined) return true;
    if (!Array.isArray(steps)) return false;
    if (steps.length < ZOOM_STEPS_RANGE[0] || steps.length > ZOOM_STEPS_RANGE[1]) return false;
    let previous = -Infinity;
    for (const step of steps as unknown[]) {
        const z = (step as { zoom?: unknown } | null)?.zoom;
        const r = (step as { maxRadius?: unknown } | null)?.maxRadius;
        if (!_num(z, ...ZOOM_RANGE) || !_num(r, ...MAX_RADIUS_RANGE) || z <= previous) return false;
        previous = z;
    }
    return true;
}

/** The smallest radius the largest circle takes: `maxRadius`, or the smallest step's. */
function _smallestMaxRadius(v: Partial<ProportionalDeclaration>): number {
    const steps = v.radiusByZoom;
    if (!steps || steps.length === 0) return v.maxRadius as number;
    return Math.min(...steps.map((s) => s.maxRadius));
}

/** Each optional key is absent, or right. */
function _optionalKeysValid(v: Partial<ProportionalDeclaration>): boolean {
    const hexOk = (c: unknown) => c === undefined || (typeof c === "string" && _HEX.test(c));
    if (!_zoomStepsValid(v.radiusByZoom)) return false;
    return (
        (v.minRadius === undefined || _num(v.minRadius, 0, _smallestMaxRadius(v))) &&
        (v.maxValue === undefined || _num(v.maxValue, Number.MIN_VALUE, Infinity)) &&
        (v.fillOpacity === undefined || _num(v.fillOpacity, 0, 1)) &&
        (v.strokeWidth === undefined || _num(v.strokeWidth, 0, MAX_STROKE_WIDTH)) &&
        hexOk(v.fillColor) &&
        hexOk(v.strokeColor)
    );
}

/**
 * Reads a style's `proportional` block, as declared. The schema closes it, but a style may reach
 * the map without being validated: every key is checked again here.
 *
 * @param value - The block.
 * @returns The declaration, or `null` when a key is missing or wrong.
 */
function parseProportional(value: unknown): ProportionalDeclaration | null {
    const v = value as Partial<ProportionalDeclaration> | null;
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    if (typeof v.field !== "string" || v.field.length === 0 || isUnsafeKey(v.field)) return null;
    if (!_num(v.maxRadius, ...MAX_RADIUS_RANGE)) return null;
    return _optionalKeysValid(v) ? (v as ProportionalDeclaration) : null;
}

/** What was loaded of a layer. */
interface LoadedLayer {
    readonly features: readonly unknown[];
    /** The layer's definition: a value that changes with the date is scaled on every date. */
    readonly def?: unknown;
}

/** Largest finite positive value among the features and `fields`, or `null` when none has one. */
function _maxValue(features: readonly unknown[], fields: readonly string[]): number | null {
    const each = fields.map((field) => _maxOf(features, field)).filter((max) => max !== null);
    return each.length > 0 ? each.reduce((a, b) => Math.max(a, b)) : null;
}

function _maxOf(features: readonly unknown[], field: string): number | null {
    let max: number | null = null;
    for (const f of features) {
        const props = (f as { properties?: Record<string, unknown> } | null)?.properties;
        const raw = props && Object.hasOwn(props, field) ? props[field] : undefined;
        const n = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
        if (typeof n === "number" && Number.isFinite(n) && n > 0 && (max === null || n > max)) {
            max = n;
        }
    }
    return max;
}

/**
 * Resolves a `proportional` block on a layer's features: the declaration, with the value its
 * largest circle stands for.
 *
 * @param layerId - The layer's id, for the console.
 * @param block - The style's `proportional` block.
 * @param loaded - What was loaded of the layer.
 * @returns The resolved block, or `null` when it is invalid or no feature has a positive value
 *   (both said in the console) — the layer is then drawn without circles.
 */
function resolveProportional(
    layerId: string,
    block: unknown,
    loaded: LoadedLayer
): ResolvedProportional | null {
    const decl = parseProportional(block);
    if (!decl) {
        getLog().warn(
            `[GeoLeaf.GeoJSON] Layer "${layerId}": the style's "proportional" block is invalid — ` +
                "the layer is drawn without proportional symbols."
        );
        return null;
    }
    const maxValue =
        decl.maxValue ?? _maxValue(loaded.features, datedFields(decl.field, loaded.def));
    if (maxValue === null) {
        getLog().warn(
            `[GeoLeaf.GeoJSON] Layer "${layerId}": no feature has a positive number in ` +
                `"${decl.field}" — no proportional symbol is drawn.`
        );
        return null;
    }
    return { ...decl, maxValue };
}

/**
 * A copy of a style document whose `style` — or its root, for a document without one — carries
 * its resolved `proportional` block; the document itself when it declares none, or when the
 * block cannot be resolved (said).
 *
 * @param layerId - The layer's id.
 * @param styleDoc - The style document, as read (or as the classes left it).
 * @param loaded - What was loaded of the layer.
 * @returns The document to draw.
 * @example
 * const drawn = withStyleProportional("population", doc, { features });
 * drawn?.style; // → { …doc.style, proportional: { field, maxRadius, maxValue, … } }
 */
export function withStyleProportional(
    layerId: string,
    styleDoc: StyleDoc | null,
    loaded: LoadedLayer
): StyleDoc | null {
    if (!styleDoc || styleDoc.proportional === undefined) return styleDoc;
    const resolved = resolveProportional(layerId, styleDoc.proportional, loaded);
    if (!resolved) return styleDoc;
    recordResolvedProportional(layerId, styleDoc.proportional, resolved);
    const style = styleDoc.style as Record<string, unknown> | undefined;
    // A document without `style` is read at its root by the paths that hand it on: there,
    // the resolved block — a superset of the declared one — takes the declared one's place.
    if (!style || typeof style !== "object") return { ...styleDoc, proportional: resolved };
    return { ...styleDoc, style: { ...style, proportional: resolved } };
}
