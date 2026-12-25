/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf - DOM Security Module
 *
 * @description Secure wrappers for DOM manipulation without XSS vulnerabilities
 * @version 1.2.0
 *
 * USAGE:
 * - Replaces innerHTML with secure alternatives
 * - Utilise textContent pour data non-HTML
 * - Sanitize via GeoLeaf.Security pour HTML required
 * - Creates SVG securely
 */

// ⚠️ Imports the LEAF module, not this directory's own barrel. `DOMSecurity` is re-exported
// by `./index.js` (STRUCT S6), so importing `{ Security }` from there would close the cycle
// `index.ts → dom-security.ts → index.ts`. Only `sanitizeHTML` was ever used of the facade.
import { sanitizeHTML } from "./sanitizers.js";
import { Log } from "../../utils/log/index.js";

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

/**
 * Presentation options for an SVG icon built from path data.
 *
 * Every field maps to an SVG attribute set programmatically — the icon is never assembled as
 * a markup string, which is what keeps this path free of injection.
 */
export interface SVGIconOptions {
    viewBox?: string;
    fill?: string;
    stroke?: string;
    strokeWidth?: string | number;
    strokeLinecap?: string;
    strokeLinejoin?: string;
}

/** @security Safe DOM text assignment; never interprets HTML — immune to XSS. */
function setTextContent(
    element: HTMLElement | null | undefined,
    text: string | number | null | undefined
): void {
    if (!element || !element.nodeType) {
        Log.warn("[DOMSecurity] Invalid element in setTextContent");
        return;
    }
    element.textContent = text != null ? String(text) : "";
}

/** @security Wraps innerHTML assignment through sanitizeHTML; fallback to textContent if unavailable. */
function setSafeHTML(element: HTMLElement, html: string, allowedTags?: string[]): void {
    if (!element || !element.nodeType) {
        Log.warn("[DOMSecurity] Invalid element in setSafeHTML");
        return;
    }
    if (typeof sanitizeHTML === "function") {
        sanitizeHTML(element, html, allowedTags ? { allowedTags } : {});
    } else {
        Log.warn("[DOMSecurity] sanitizeHTML unavailable, falling back to textContent");
        element.textContent = html ? String(html) : "";
    }
}

function clearElement(element: HTMLElement | null | undefined): void {
    if (!element || !element.nodeType) {
        Log.warn("[DOMSecurity] Invalid element in clearElement");
        return;
    }
    while (element.firstChild) {
        element.removeChild(element.firstChild);
    }
}

function clearElementFast(element: HTMLElement | null | undefined): void {
    if (!element || !element.nodeType) {
        Log.warn("[DOMSecurity] Invalid element in clearElementFast");
        return;
    }
    element.textContent = "";
}

/** The `<svg>` root every icon of this factory shares: stroked, decorative, optionally sized. */
function _iconRoot(
    width: number | null,
    height: number | null,
    options: SVGIconOptions
): SVGElement {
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
function createSVGIcon(
    width: number | null,
    height: number | null,
    pathData: string,
    options: SVGIconOptions = {}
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
function createShapesIcon(
    width: number | null,
    height: number | null,
    shapes: readonly SvgShape[],
    options: SVGIconOptions = {}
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

const STAR_PATH =
    "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z";

/** The `d` of each icon, on a 24 × 24 box. A path, never a character: a glyph draws nothing. */
const SVG_ICONS: Record<string, string> = {
    "chevron-down": "M6 9l6 6 6-6",
    "chevron-up": "M18 15l-6-6-6 6",
    "chevron-left": "M15 18l-6-6 6-6",
    "chevron-right": "M9 18l6-6-6-6",
    "arrow-left": "M19 12H5M12 19l-7-7 7-7",
    "arrow-right": "M5 12h14M12 5l7 7-7 7",
    close: "M18 6L6 18M6 6l12 12",
    check: "M20 6L9 17l-5-5",
    star: STAR_PATH,
    "star-empty": STAR_PATH,
    "triangle-right": "M8 5l11 7-11 7z",
    "triangle-down": "M5 8l7 11 7-11z",
    home: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
    layers: "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
    marker: "M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z",
    "map-pin": "M12 22s-8-4.5-8-11.8A8 8 0 0 1 12 2a8 8 0 0 1 8 8.2c0 7.3-8 11.8-8 11.8z",
    download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
    upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
    trash: "M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
    copy: "M8 4v12a2 2 0 002 2h8a2 2 0 002-2V7.242a2 2 0 00-.602-1.43L16.083 2.57A2 2 0 0014.685 2H10a2 2 0 00-2 2z",
    sync: "M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15",
    // Single `d` concatenating the three sub-paths of the share glyph (box + up-arrow + stem).
    share: "M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v14",
};

/** The icons drawn filled: `star` differs from `star-empty` by that alone. */
const FILLED_ICONS: ReadonlySet<string> = new Set(["star", "triangle-right", "triangle-down"]);

function getIcon(name: string, size = 18, options: SVGIconOptions = {}): SVGElement | null {
    const pathData = SVG_ICONS[name];
    if (!pathData) {
        Log.warn(`[DOMSecurity] Icon '${name}' not found`);
        return null;
    }
    const fill = FILLED_ICONS.has(name) ? { fill: "currentColor" } : {};
    return createSVGIcon(size, size, pathData, { ...fill, ...options });
}

/**
 * DOM construction helpers that cannot be made to inject markup.
 *
 * The safe counterpart to `innerHTML`: text goes in as text, attributes are vetted, and SVG
 * icons are built from path data rather than parsed from a string. This is the surface the
 * security rule points at when it forbids reaching for `innerHTML` directly.
 */
export const DOMSecurity = {
    setTextContent,
    setSafeHTML,
    clearElement,
    clearElementFast,
    createShapesIcon,
    createSVGIcon,
    getIcon,
    SVG_ICONS,
};
