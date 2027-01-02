/*!
 * @geoleaf/mcp — what the SVG of a drawing is made of
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The names `svg-check.ts` accepts: everything else is refused. They are those of a still or
 * animated drawing, as the editors people draw icons with write them. What is missing is missing on
 * purpose: `script`, `foreignObject`, `handler`, `font-face-uri`, and every attribute that runs
 * something or opens an address other than `href`, which is judged apart.
 */

const words = (...lists: string[]): ReadonlySet<string> => new Set(lists.join(" ").split(" "));

/** The namespace of a drawing. */
export const SVG_NS = "http://www.w3.org/2000/svg";
/** The namespace of the former `xlink:href`. */
export const XLINK_NS = "http://www.w3.org/1999/xlink";
/** The namespace of `xml:space` and `xml:lang`, bound without a declaration. */
export const XML_NS = "http://www.w3.org/XML/1998/namespace";

/** The elements of a drawing, in the SVG namespace. */
export const ELEMENTS: ReadonlySet<string> = words(
    "svg g defs symbol use path rect circle ellipse line polyline polygon text tspan textPath title",
    "desc metadata a image marker pattern mask clipPath linearGradient radialGradient stop switch",
    "style filter feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix",
    "feDiffuseLighting feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB",
    "feFuncG feFuncR feGaussianBlur feImage feMerge feMergeNode feMorphology feOffset fePointLight",
    "feSpecularLighting feSpotLight feTile feTurbulence animate animateMotion animateTransform mpath",
    "set view flowRoot flowRegion flowPara flowSpan meshgradient meshrow meshpatch font font-face font-face-src font-face-name glyph missing-glyph hkern vkern"
);

/** The elements that hold text alone: a browser reading the file as HTML would read more there. */
export const TEXT_ONLY: ReadonlySet<string> = new Set(["title", "desc", "style"]);

/** The elements that change an attribute of another one as time passes. */
export const ANIMATIONS: ReadonlySet<string> = words("animate animateTransform set");

/** Free text, which no browser reads as an address nor as a style. */
export const FREE_TEXT: ReadonlySet<string> = words(
    "id class lang role tabindex unicode glyph-name systemLanguage requiredFeatures",
    "requiredExtensions panose-1 version baseProfile focusable"
);

/** The attributes of a drawing, without a prefix; `href` and `style` are judged apart. */
const ATTRIBUTES: ReadonlySet<string> = words(
    "x y x1 y1 x2 y2 cx cy r rx ry fx fy fr dx dy z d points width height viewBox",
    "preserveAspectRatio transform gradientTransform patternTransform gradientUnits patternUnits",
    "patternContentUnits spreadMethod offset pathLength rotate startOffset textLength lengthAdjust",
    "method spacing side markerWidth markerHeight markerUnits refX refY orient maskUnits",
    "maskContentUnits clipPathUnits viewTarget zoomAndPan contentScriptType contentStyleType type media",
    // Filters.
    "filterUnits primitiveUnits filterRes in in2 result mode operator k1 k2 k3 k4 values",
    "stdDeviation edgeMode order kernelMatrix divisor bias targetX targetY kernelUnitLength",
    "preserveAlpha surfaceScale diffuseConstant specularConstant specularExponent scale",
    "xChannelSelector yChannelSelector radius azimuth elevation pointsAtX pointsAtY pointsAtZ",
    "limitingConeAngle baseFrequency numOctaves seed stitchTiles tableValues slope intercept",
    "amplitude exponent",
    // Animations.
    "attributeName attributeType begin dur end min max restart repeatCount repeatDur fill calcMode",
    "keyTimes keySplines keyPoints from to by additive accumulate path origin",
    // Fonts drawn in the file.
    "horiz-origin-x horiz-origin-y horiz-adv-x vert-origin-x vert-origin-y vert-adv-y",
    "units-per-em ascent descent cap-height x-height alphabetic bbox underline-position",
    "underline-thickness strikethrough-position strikethrough-thickness unicode-range name",
    "arabic-form orientation u1 u2 g1 g2 k accent-height overline-position overline-thickness",
    // Presentation.
    "alignment-baseline baseline-shift clip clip-path clip-rule color color-interpolation",
    "color-interpolation-filters color-profile color-rendering cursor direction display",
    "dominant-baseline enable-background fill-opacity fill-rule filter flood-color flood-opacity",
    "font font-family font-size font-size-adjust font-stretch font-style font-variant font-weight",
    "glyph-orientation-horizontal glyph-orientation-vertical image-rendering isolation kerning",
    "letter-spacing lighting-color line-height marker marker-end marker-mid marker-start mask",
    "mask-type mix-blend-mode opacity overflow paint-order pointer-events shape-rendering",
    "solid-color solid-opacity stop-color stop-opacity stroke stroke-dasharray stroke-dashoffset",
    "stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity stroke-width text-anchor",
    "text-align text-decoration text-overflow text-rendering transform-origin unicode-bidi",
    "vector-effect viewport-fill viewport-fill-opacity visibility white-space word-spacing",
    "writing-mode"
);

const ATTRIBUTES_IN_LOWER_CASE: ReadonlySet<string> = new Set(
    [...ATTRIBUTES].map((name) => name.toLowerCase())
);

/**
 * Tells whether a name is an attribute of a drawing. Case aside: a tool that read the file as HTML
 * writes `patternunits`, which a browser ignores.
 */
export function isDrawingAttribute(name: string): boolean {
    return ATTRIBUTES_IN_LOWER_CASE.has(name.toLowerCase());
}

/**
 * The namespaces an editor keeps its own notes in, elements included: a browser gives them no
 * behaviour. Adobe declares one per product, under two roots.
 */
const EDITOR_NAMESPACES: ReadonlySet<string> = new Set([
    "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
    "http://www.w3.org/2000/01/rdf-schema#",
    "http://creativecommons.org/ns#",
    "http://web.resource.org/cc/",
    "http://purl.org/dc/elements/1.1/",
    "http://purl.org/dc/terms/",
    "http://www.inkscape.org/namespaces/inkscape",
    "http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd",
    "http://inkscape.sourceforge.net/DTD/sodipodi-0.dtd",
    "http://www.bohemiancoding.com/sketch/ns",
    "http://www.figma.com/figma/ns",
    "http://www.serif.com/",
    "http://vectornator.io",
    "https://boxy-svg.com",
    "http://svgjs.com/svgjs",
    "http://svgjs.dev/svgjs",
    "http://xml.openoffice.org/svg/export",
    "http://www.corel.com/coreldraw/odm/2003",
    "http://schemas.microsoft.com/visio/2003/SVGExtensions/",
    "http://krita.org/namespaces/svg/krita",
    "http://c2pa.org/manifest",
    "http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/",
]);

/** Tells whether the elements of a namespace are an editor's notes. */
export function isEditorNamespace(uri: string): boolean {
    return (
        EDITOR_NAMESPACES.has(uri) ||
        uri.startsWith("http://ns.adobe.com/") ||
        uri === "adobe:ns:meta/"
    );
}

/**
 * The functions a style may call, `url` aside: none of them reads an address. A style is refused
 * for any other — `image-set("…")`, `src("…")` and whatever comes next fetch without a `url`.
 */
export const STYLE_FUNCTIONS: ReadonlySet<string> = words(
    "url rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix device-cmyk icc-color calc min max",
    "clamp var env translate translatex translatey translatez translate3d rotate rotatex rotatey",
    "rotatez rotate3d scale scalex scaley scalez scale3d skew skewx skewy matrix matrix3d perspective",
    "blur brightness contrast drop-shadow grayscale hue-rotate invert opacity saturate sepia alpha",
    "linear-gradient radial-gradient conic-gradient repeating-linear-gradient",
    "repeating-radial-gradient path polygon circle ellipse inset rect cubic-bezier steps linear",
    "param format local not is where nth-child nth-last-child nth-of-type nth-last-of-type lang"
);

/** The rules a style sheet may hold besides its selectors: none of them names another sheet. */
export const STYLE_RULES: ReadonlySet<string> = words(
    "media supports keyframes -webkit-keyframes font-face"
);
