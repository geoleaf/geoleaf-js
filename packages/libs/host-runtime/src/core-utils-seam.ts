/*!
 * @geoleaf/host-runtime — pure core utilities, shared
 * © 2026 Mattieu Pottier — MIT License
 *
 * Consolidated at STRUCT S2 (F3) from `plugin-table`'s repatriated copies
 * (`utils/object-utils.ts`, `utils/dom-security.ts` — X2e).
 * https://geoleaf.dev
 */

/**
 * The three PURE utilities plugins kept re-copying from the core.
 *
 * ⚠️ Unlike its sibling `*-seam.ts` modules, this file is NOT an accessor: there is no
 * `globalThis.GeoLeaf` lookup and nothing is resolved at call time. These are real
 * implementations, and they are therefore genuine TWINS of the core's own
 * (`utils/general/object-utils.ts`, `kernel/security/dom-security.ts` — ce second a rejoint
 * `kernel/security/` au STRUCT S6) — measured
 * byte-identical after normalization at S2. That is exactly why they are pinned in
 * `scripts/verify-seam-drift.cjs`: the core cannot import this package (bundle
 * contract), so nothing but the pin re-confronts the two sides when one changes.
 *
 * They are duplicated rather than accessed because they are needed BEFORE boot and in
 * unit tests with no core at all, and because routing a pure `path.split(".")` through
 * the global namespace would buy nothing.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

/** The drawing primitives an icon may be made of. */
const SVG_SHAPE_TAG = /^(path|line|circle|ellipse|rect|polygon|polyline)$/;

/** The attributes a shape may carry: its geometry and its paint, nothing that runs or fetches. */
const SVG_SHAPE_ATTRIBUTES: ReadonlySet<string> = new Set(
    (
        "d points x y x1 y1 x2 y2 cx cy r rx ry width height transform opacity vector-effect " +
        "fill fill-opacity fill-rule stroke stroke-dasharray stroke-dashoffset stroke-linecap " +
        "stroke-linejoin stroke-miterlimit stroke-opacity stroke-width"
    ).split(" ")
);

/** One shape of an icon: an SVG drawing primitive and its attributes. */
export type SvgShape = readonly [tag: string, attributes: Readonly<Record<string, string>>];

/** Declarative overrides for {@link createSVGIcon}. */
export interface IconOptions {
    viewBox?: string;
    fill?: string;
    stroke?: string;
    strokeWidth?: string | number;
    strokeLinecap?: string;
    strokeLinejoin?: string;
}

/**
 * Retrieves a nested value from an object via a dotted property path
 * (e.g. `"properties.name"`). Returns `null` when the path is absent, when a segment
 * resolves to `null`/`undefined`, or when the input is not an object.
 *
 * @param obj Source object.
 * @param path Dotted property path.
 */
export function getNestedValue<T = unknown>(
    obj: object | null | undefined,
    path: string
): T | null {
    if (!obj || typeof obj !== "object") {
        return null;
    }
    if (!path || typeof path !== "string") {
        return null;
    }
    const keys = path.split(".");
    let result: unknown = obj;
    for (const key of keys) {
        if (result == null) {
            return null;
        }
        result = (result as Record<string, unknown>)[key];
    }
    return result !== undefined ? (result as T) : null;
}

/** The `<svg>` root every icon of this factory shares: stroked, decorative, optionally sized. */
function _iconRoot(width: number | null, height: number | null, options: IconOptions): SVGElement {
    const svg = document.createElementNS(SVG_NS, "svg");
    const attributes: Record<string, string> = {
        viewBox: options.viewBox ?? "0 0 24 24",
        fill: options.fill ?? "none",
        stroke: options.stroke ?? "currentColor",
        "stroke-width": String(options.strokeWidth ?? "2"),
        "stroke-linecap": options.strokeLinecap ?? "round",
        "stroke-linejoin": options.strokeLinejoin ?? "round",
        // Decorative: every icon built here sits in a control that carries its own name, and
        // an icon left in the accessibility tree is an image with no alternative (RGAA 1.2.4).
        "aria-hidden": "true",
        focusable: "false",
    };
    // A `null` size leaves the icon to its stylesheet.
    if (width !== null) attributes.width = String(width);
    if (height !== null) attributes.height = String(height);
    for (const [name, value] of Object.entries(attributes)) svg.setAttribute(name, value);
    return svg;
}

/**
 * Builds a stroked SVG icon from path data, hidden from assistive technologies
 * (`aria-hidden="true"`): it decorates a control that carries its own name.
 *
 * @security Assembled node-by-node through `createElementNS` — never `innerHTML`, so a
 * path string can never introduce markup.
 * @param width - Width attribute, or `null` to leave the size to the stylesheet.
 * @param height - Height attribute, or `null`.
 * @param pathData - The `d` of the icon's single path.
 * @param options - Overrides of the default stroke style and view box.
 * @returns The `<svg>` element.
 */
export function createSVGIcon(
    width: number | null,
    height: number | null,
    pathData: string,
    options: IconOptions = {}
): SVGElement {
    const svg = _iconRoot(width, height, options);
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", pathData);
    svg.appendChild(path);
    return svg;
}

/**
 * Builds the same icon from a list of shapes, for a drawing whose shapes carry attributes
 * of their own (a filled dot beside stroked lines).
 *
 * @security Drawing primitives only: a shape list can never introduce a `script`, a
 * `foreignObject` or a `use` pointing elsewhere — any other tag is skipped. Attributes are
 * filtered the same way: geometry and paint are written, any other name (`onclick`, `style`,
 * `href`…) is skipped.
 * @param width - Width attribute, or `null` to leave the size to the stylesheet.
 * @param height - Height attribute, or `null`.
 * @param shapes - The shapes, in paint order.
 * @param options - Overrides of the default stroke style and view box.
 * @returns The `<svg>` element.
 */
export function createShapesIcon(
    width: number | null,
    height: number | null,
    shapes: readonly SvgShape[],
    options: IconOptions = {}
): SVGElement {
    const svg = _iconRoot(width, height, options);
    for (const [tag, attributes] of shapes) {
        if (!SVG_SHAPE_TAG.test(tag)) continue;
        const shape = document.createElementNS(SVG_NS, tag);
        for (const [name, value] of Object.entries(attributes)) {
            if (SVG_SHAPE_ATTRIBUTES.has(name)) shape.setAttribute(name, value);
        }
        svg.appendChild(shape);
    }
    return svg;
}

/**
 * Empties an element's content.
 *
 * @security Writes `textContent`, never `innerHTML` — the emptied content can never be
 * re-interpreted as markup. Tolerates `null`/`undefined` and non-nodes so callers do
 * not have to guard.
 */
export function clearElementFast(element: HTMLElement | null | undefined): void {
    if (!element || !element.nodeType) return;
    element.textContent = "";
}
