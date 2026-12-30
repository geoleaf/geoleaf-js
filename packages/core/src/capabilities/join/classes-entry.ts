/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Root of the join capability's SECOND lazy chunk — graduated styles: class bounds computed on a
 * numeric field, turned into style rules.
 *
 * Apart from the join engine on purpose: a graduated style is worth as much on a field the
 * GeoJSON already carries as on a joined one, and must not load the table reader and its CSV
 * parser for it. Reached only through `loadClassesEngine` (`join-capability.ts`), the first time
 * a style declares `classes` or `GeoLeaf.Join.classify` is called.
 */

import type { ClassesDeclaration, RepresentationWarning } from "../../contracts/join.contract.js";
import { dispatchGeoLeafEvent } from "../../kernel/events/index.js";
import { datedFields, registerLifecycleTeardown } from "../../kernel/shared/index.js";
import { isUnsafeKey } from "../../utils/general/object-path-guard.js";
import { Log } from "../../utils/log/index.js";
import {
    CLASS_METHODS,
    MAX_CLASSES,
    MIN_CLASSES,
    computeClasses,
    type ClassBreaks,
    type ClassMethod,
} from "./class-breaks.js";
import { buildClassRules, type ResolvedClasses } from "./class-rules.js";
import { recordRepresentationWarning } from "./report-store.js";

const _HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function _isHex(value: unknown): value is string {
    return typeof value === "string" && _HEX.test(value);
}

function _validCount(value: unknown): value is number {
    return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= MIN_CLASSES &&
        value <= MAX_CLASSES
    );
}

/**
 * Reads a style's `classes` block, as declared. The schema closes it, but a style may reach the
 * map without being validated: every key is checked again here.
 *
 * @param value - The block.
 * @returns The declaration, or `null` when a key is missing or wrong.
 */
function parseClassesDeclaration(value: unknown): ClassesDeclaration | null {
    const v = value as Partial<ClassesDeclaration> | null;
    if (!v || typeof v !== "object") return null;
    if (typeof v.field !== "string" || v.field.length === 0 || isUnsafeKey(v.field)) return null;
    if (!CLASS_METHODS.includes(v.method as ClassMethod) || !_validCount(v.count)) return null;
    if (!Array.isArray(v.colors) || v.colors.length === 0 || !v.colors.every(_isHex)) return null;
    if (v.noDataColor !== undefined && !_isHex(v.noDataColor)) return null;
    return {
        field: v.field,
        method: v.method as ClassMethod,
        count: v.count,
        colors: [...v.colors],
        ...(v.noDataColor !== undefined && { noDataColor: v.noDataColor }),
        ...(typeof v.decimals === "number" && { decimals: v.decimals }),
    };
}

function _fieldValues(features: readonly unknown[], field: string): unknown[] {
    const out: unknown[] = [];
    for (const f of features) {
        const props = (f as { properties?: Record<string, unknown> | null } | null)?.properties;
        out.push(props && Object.hasOwn(props, field) ? props[field] : null);
    }
    return out;
}

/**
 * What a graduated style on a JOINED field tells about its own reading: classes on a raw count
 * make large areas look important because they are large; a joined field with no `kind` leaves
 * that question unanswered. A field the GeoJSON carries declares nothing — nothing to say.
 */
function _representationWarning(
    field: string,
    def: Record<string, unknown>
): RepresentationWarning | null {
    const fields = (def.join as { fields?: Record<string, { kind?: unknown }> } | undefined)
        ?.fields;
    if (!fields || typeof fields !== "object" || !Object.hasOwn(fields, field)) return null;
    const kind = fields[field]?.kind;
    if (kind === "count") return { code: "count-field", field };
    if (kind === undefined) return { code: "kind-missing", field };
    return null;
}

const _ADVICE: Record<RepresentationWarning["code"], string> = {
    "count-field":
        "classes on a raw count make large areas look important because they are large — map " +
        "a rate (per inhabitant, per km²), or show the count with proportional symbols: the " +
        'style\'s "proportional" block, which can stand beside classes on a rate',
    "kind-missing":
        'the joined field declares no "kind": say whether it is a "rate" or a "count", so a ' +
        "map of raw counts can be told apart",
};

/** One console line of a resolution, kept until the resolution is said. */
interface ConsoleLine {
    readonly level: "warn" | "info";
    readonly text: string;
}

/** What each layer's last resolution said — the same resolution is not said twice. */
const _lastSaid = new Map<string, string>();

/**
 * Says a resolution's console lines, unless the layer's previous resolution said exactly the same.
 *
 * A style is resolved more than once for one state: at the first load, then when the theme is
 * applied. Each time wrote the same lines, so every warning read twice. A resolution that says
 * something else (another style, other bounds) is said in full.
 */
function _sayOnce(layerId: string, lines: readonly ConsoleLine[]): void {
    const key = lines.map((l) => `${l.level}:${l.text}`).join("\n");
    if (_lastSaid.get(layerId) === key) return;
    _lastSaid.set(layerId, key);
    for (const line of lines) Log[line.level](line.text);
}

/**
 * How long a field without a number is left to be written before it is said.
 *
 * It may be COMPUTED once the layer is on the map — how many points each zone holds —, and the
 * style is resolved again when it is. Said at once, the warning blamed a map that came out right.
 */
const NO_NUMBER_DELAY_MS = 10_000;

/** Layers whose classified field carried no number, until that is said or a number comes. */
const _numberless = new Map<string, ReturnType<typeof setTimeout>>();

/** A new resolution of the layer: what the previous one was about to say no longer holds. */
function _forgetNumberless(layerId: string): void {
    clearTimeout(_numberless.get(layerId));
    _numberless.delete(layerId);
}

registerLifecycleTeardown(() => {
    for (const layerId of [..._numberless.keys()]) _forgetNumberless(layerId);
});

/** Says, unless the layer is resolved again meanwhile, that no feature has a number to classify. */
function _sayNumberlessLater(layerId: string, field: string): void {
    _numberless.set(
        layerId,
        setTimeout(() => {
            _numberless.delete(layerId);
            Log.warn(`[GeoLeaf.Join] layer "${layerId}": no feature has a number in "${field}"`);
        }, NO_NUMBER_DELAY_MS)
    );
}

/** Carries the representation warning into the layer's join report, and returns its console line. */
function _representationLine(
    layerId: string,
    field: string,
    def: Record<string, unknown>
): ConsoleLine | null {
    const warning = _representationWarning(field, def);
    const amended = recordRepresentationWarning(layerId, warning);
    if (amended) dispatchGeoLeafEvent("geoleaf:join:report", amended);
    return warning
        ? {
              level: "warn",
              text: `[GeoLeaf.Join] layer "${layerId}", field "${field}": ${_ADVICE[warning.code]}`,
          }
        : null;
}

/**
 * Resolves a style's `classes` block on a layer's features: the bounds, then the rules.
 *
 * @param layerId - The layer's id, for the console.
 * @param classes - The style's `classes` block.
 * @param features - The layer's loaded features.
 * @param def - The layer's definition: its `join` block tells what a joined field counts, and a
 *   classified raw count is said (console, join report) — never blocked.
 * @returns The rules and the legend title, or `null` when the block is invalid (said).
 * @example
 * resolveStyleClasses("unemployment", style.classes, features, layerDef)?.rules.length; // → 6
 */
export function resolveStyleClasses(
    layerId: string,
    classes: unknown,
    features: readonly unknown[],
    def: Record<string, unknown> = {}
): ResolvedClasses | null {
    const decl = parseClassesDeclaration(classes);
    if (!decl) {
        Log.warn(
            `[GeoLeaf.Join] layer "${layerId}": the style's "classes" block is invalid — the ` +
                "layer is drawn with the style's default"
        );
        return null;
    }
    _forgetNumberless(layerId);
    const lines: ConsoleLine[] = [];
    const representation = _representationLine(layerId, decl.field, def);
    if (representation) lines.push(representation);
    const values = datedFields(decl.field, def).flatMap((field) => _fieldValues(features, field));
    const breaks = computeClasses(values, decl.method, decl.count);
    if (!breaks) {
        _sayNumberlessLater(layerId, decl.field);
    } else if (breaks.merged) {
        const drawn = breaks.breaks.length - 1;
        lines.push({
            level: "info",
            text:
                `[GeoLeaf.Join] layer "${layerId}": ${drawn} ${drawn === 1 ? "class" : "classes"} ` +
                `instead of ${decl.count} — "${decl.field}" has too few distinct values`,
        });
    }
    _sayOnce(layerId, lines);
    return buildClassRules(decl, breaks);
}

/**
 * Class bounds of a list of values — what `GeoLeaf.Join.classify` answers.
 *
 * @param values - The values; only finite numbers are classified.
 * @param options - The method and the number of classes.
 * @returns The bounds, or `null` when no value is a number; an invalid method or count is a
 *   `RangeError` raised by the computation.
 * @example
 * classify([3, 8, 12, 40], { method: "equal", count: 2 })?.breaks; // → [3, 21.5, 40]
 */
export function classify(
    values: readonly unknown[],
    options: { method: ClassMethod; count: number }
): ClassBreaks | null {
    return computeClasses(values, options.method, options.count);
}
