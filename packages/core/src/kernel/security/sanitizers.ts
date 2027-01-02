/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description HTML/SVG sanitization, stripping, dangerous-pattern detection and safe injection.
 */

import { Log } from "../../utils/log/index.js";
import { validateUrl } from "./validators.js";
import { parseInertHtml, parseInertSvg } from "./trusted-parse.js";
import { errorMessage } from "../../utils/errors/error-message.js";
import { valueText } from "../../utils/general/value-text.js";

// ── Types ──

/**
 * How aggressively to sanitise an HTML fragment.
 *
 * ⚠️ `stripAll` and `allowedTags` are not additive: `stripAll` removes every tag and wins
 * outright, so an `allowedTags` list passed alongside it is silently ineffective.
 */
export interface SanitizeHtmlOptions {
    /** Remove all tags, keeping text only. Overrides {@link SanitizeHtmlOptions.allowedTags}. */
    stripAll?: boolean;
    /** Tag names kept; everything else is stripped. Ignored when `stripAll` is set. */
    allowedTags?: string[];
}

// ── Dangerous Pattern Detection ──

/**
 * Check whether a string contains potentially dangerous HTML patterns (XSS vectors).
 *
 * @security Detects script, iframe, object, embed, base, form, meta, link, event handlers, and dangerous protocols.
 * @param str - The value to test. Non-string values return false.
 * @returns `true` if dangerous patterns are detected, `false` otherwise.
 */
export function containsDangerousHtml(str: unknown): boolean {
    if (typeof str !== "string") return false;

    const dangerousPatterns = [
        /<script/i,
        /javascript:/i,
        /on\w+\s*=/i,
        /<iframe/i,
        /<object/i,
        /<embed/i,
        /<applet/i,
        /<meta/i,
        /<link/i,
        /vbscript:/i,
        /data:text\/html/i,
        /<base/i,
        /<form/i,
    ];

    return dangerousPatterns.some((pattern) => pattern.test(str));
}

// ── HTML Stripping ──

/**
 * Strip all HTML from a string, keeping only text content.
 *
 * @security Removes all HTML tags from untrusted strings, returning safe plain text.
 * @param html - The HTML string to strip. Non-string values return `""`.
 * @returns The plain text content without any HTML tags.
 */
export function stripHtml(html: string): string {
    if (typeof html !== "string") return "";

    const doc = parseInertHtml(html);
    doc.body.querySelectorAll("script, style").forEach((el) => el.remove());
    return doc.body.textContent ?? doc.body.innerText ?? "";
}

// ── SVG Sanitization ──

// 🛑 EVERYTHING BELOW IS AN ALLOWLIST. It was a list of what to refuse, and each form it had not
// foreseen stayed: a tab inside the scheme, `href` under another prefix, an XHTML element, a style
// sheet, markup in a `<title>`, a CDATA section that became markup once written into a page.

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** The elements kept. No style sheet, script, foreign content or animation. */
const SVG_ALLOWED_ELEMENTS: ReadonlySet<string> = new Set(
    (
        "svg g defs symbol use path rect circle ellipse line polyline polygon text tspan textPath " +
        "title desc a image marker pattern mask clipPath linearGradient radialGradient stop " +
        "switch filter feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix " +
        "feDiffuseLighting feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB " +
        "feFuncG feFuncR feGaussianBlur feImage feMerge feMergeNode feMorphology feOffset " +
        "fePointLight feSpecularLighting feSpotLight feTile feTurbulence"
    ).split(" ")
);

/** Elements whose content is text: an HTML parser reads markup inside them as HTML. */
const SVG_TEXT_ONLY: ReadonlySet<string> = new Set(["title", "desc"]);

/** Elements that may carry a raster `data:` image. */
const SVG_IMAGE_ELEMENTS: ReadonlySet<string> = new Set(["image", "feImage"]);

const SVG_ALLOWED_SCHEMES: ReadonlySet<string> = new Set(["http", "https", "mailto", "tel"]);

const XLINK_NAMESPACE = "http://www.w3.org/1999/xlink";

/** Attribute prefixes kept; `xml:base` aside, which rewrites every relative address below it. */
const SVG_ALLOWED_PREFIXES: ReadonlySet<string> = new Set(["xlink", "xml", "xmlns"]);

/**
 * Tells whether an address may stay: relative, a fragment, a known scheme, or a raster image.
 *
 * Judged without the control characters and spaces, which a browser drops from a scheme.
 */
function _isSafeSvgHref(value: string, localName: string): boolean {
    const compact = Array.from(value)
        .filter((c) => c.charCodeAt(0) > 32)
        .join("")
        .toLowerCase();
    if (
        SVG_IMAGE_ELEMENTS.has(localName) &&
        /^data:image\/(png|jpe?g|gif|webp);base64,/.test(compact)
    )
        return true;
    const scheme = /^([^/?#:]*):/.exec(compact);
    return scheme === null || SVG_ALLOWED_SCHEMES.has(scheme[1] ?? "");
}

/** Tells whether an attribute of a kept element may stay. */
function _isSafeSvgAttribute(attr: Attr, localName: string): boolean {
    const name = attr.name.toLowerCase();
    const [prefix, bare] = name.includes(":") ? name.split(":") : ["", name];
    if (prefix && !SVG_ALLOWED_PREFIXES.has(prefix)) return false;
    if (name === "xml:base" || bare?.startsWith("on")) return false;
    // The default namespace decides how the children are read; any other is inert once every
    // foreign element and prefixed attribute is gone.
    if (name === "xmlns") return attr.value === SVG_NAMESPACE;
    if (name === "xmlns:xlink") return attr.value === XLINK_NAMESPACE;
    if (bare === "href" || bare === "src") return _isSafeSvgHref(attr.value, localName);
    // A `style` that escaped the renaming (a `>` inside one of its tag's values) is not kept: the
    // output carries no `style` attribute at all, see `_hideStyleAttributes`.
    if (bare === "style" || name === SVG_STYLE_CARRIER) return false;
    return _isSafeStyleValue(attr.value);
}

/**
 * Tells whether a value may stay where CSS reads it: a reference to a paint of the same drawing
 * fetches nothing — it is how editors write a gradient — any other `url`, an `expression`, an
 * `@import` or an escape does.
 */
function _isSafeStyleValue(value: string): boolean {
    const rest = value.replace(/url\(\s*["']?#[\w-]+["']?\s*\)/gi, "");
    return !/url|expression|import|[\\@]/i.test(rest);
}

// 🛑 A `style` attribute never reaches the parser. Chromium checks each one against the page's
// `style-src` while parsing, even in a document never rendered, and reports a violation for every
// SVG an editor drew. It is renamed in the source, then its declarations are written back as the
// presentation attributes SVG reads in its place — the rendering is the same, the CSP sees nothing.

/** The attribute a `style` is renamed to before the parse; never kept in the output. */
const SVG_STYLE_CARRIER = "data-gl-svg-style";

/** The CSS properties SVG also reads as presentation attributes; any other declaration is dropped. */
const SVG_PRESENTATION_PROPERTIES: ReadonlySet<string> = new Set(
    (
        "alignment-baseline baseline-shift clip-path clip-rule color color-interpolation " +
        "color-interpolation-filters cursor direction display dominant-baseline fill fill-opacity " +
        "fill-rule filter flood-color flood-opacity font-family font-size font-size-adjust " +
        "font-stretch font-style font-variant font-weight image-rendering letter-spacing " +
        "lighting-color marker-end marker-mid marker-start mask opacity overflow paint-order " +
        "pointer-events shape-rendering stop-color stop-opacity stroke stroke-dasharray " +
        "stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity " +
        "stroke-width text-anchor text-decoration text-rendering transform-origin unicode-bidi " +
        "vector-effect visibility word-spacing writing-mode"
    ).split(" ")
);

/**
 * Renames every `style` attribute of the source's tags to {@link SVG_STYLE_CARRIER}, after
 * dropping any carrier the source wrote itself. Text, comments and CDATA are left alone: only what
 * lies between `<name` and the next `>` is touched, and never inside a quoted value. A tag holding
 * a `>` in one of its values escapes the renaming: its `style` is then parsed — reported by the
 * CSP — and dropped by the allowlist. A `<` in a value is not well-formed, and the whole drawing is
 * refused by the parse.
 */
function _hideStyleAttributes(source: string): string {
    const attribute = new RegExp(
        `("[^"]*"|'[^']*')|(\\s)(style|${SVG_STYLE_CARRIER})(\\s*=\\s*)("[^"]*"|'[^']*')?`,
        "gi"
    );
    // Neither `<` nor `>` inside a tag: with `<` allowed, a source that opens tags without ever
    // closing one was walked to its end from each of them.
    return source.replace(/<[A-Za-z][^<>]*>/g, (tag) =>
        tag.replace(
            attribute,
            (
                match,
                quoted?: string,
                space?: string,
                name?: string,
                eq?: string,
                value?: string
            ) => {
                if (quoted !== undefined) return match;
                if (name?.toLowerCase() !== "style") return value === undefined ? match : "";
                return `${space}${SVG_STYLE_CARRIER}${eq}${value ?? ""}`;
            }
        )
    );
}

/** Writes the presentation declarations of a renamed `style` back on `el` as attributes. */
function _styleToPresentation(el: Element, style: string): void {
    for (const declaration of style.split(";")) {
        const colon = declaration.indexOf(":");
        if (colon < 0) continue;
        const name = declaration.slice(0, colon).trim().toLowerCase();
        const value = declaration
            .slice(colon + 1)
            .replace(/!\s*important\s*$/i, "")
            .trim();
        if (!value || !SVG_PRESENTATION_PROPERTIES.has(name) || !_isSafeStyleValue(value)) continue;
        // A `style` won over the attribute of the same name: it still does.
        el.setAttribute(name, value);
    }
}

/** Removes from `el`, in depth, every node and attribute the allowlist does not name. */
function _cleanSvgElement(el: Element): void {
    const style = el.getAttribute(SVG_STYLE_CARRIER);
    for (const attr of Array.from(el.attributes)) {
        if (!_isSafeSvgAttribute(attr, el.localName)) el.removeAttributeNode(attr);
    }
    if (style !== null) _styleToPresentation(el, style);
    const textOnly = SVG_TEXT_ONLY.has(el.localName);
    for (const child of Array.from(el.childNodes)) {
        if (child.nodeType === Node.TEXT_NODE) continue;
        if (child.nodeType === Node.CDATA_SECTION_NODE) {
            // Its text is kept as text: serialized, a CDATA section is read as markup in HTML.
            el.replaceChild(el.ownerDocument.createTextNode(child.textContent ?? ""), child);
        } else if (
            child.nodeType !== Node.ELEMENT_NODE ||
            textOnly ||
            !_isAllowedSvgElement(child as Element)
        ) {
            el.removeChild(child);
        } else {
            _cleanSvgElement(child as Element);
        }
    }
}

/** Tells whether an element is a known one, unprefixed, in the SVG namespace (or in none). */
function _isAllowedSvgElement(el: Element): boolean {
    return (
        !el.tagName.includes(":") &&
        (!el.namespaceURI || el.namespaceURI === SVG_NAMESPACE) &&
        SVG_ALLOWED_ELEMENTS.has(el.localName)
    );
}

/**
 * Sanitize SVG content from an untrusted source.
 *
 * Keeps the elements and the addresses it knows, and drops everything else: the drawing, text and
 * filter elements of SVG; links that are relative, a fragment, `http`, `https`, `mailto` or `tel`;
 * raster `data:` images on `<image>` and `<feImage>`. A `<style>`, an animation, foreign content,
 * a comment and an event handler are dropped.
 *
 * No `style` attribute is kept, and none reaches the parser: under a `style-src` CSP the browser
 * would report each one, even in a document never rendered. Its declarations that SVG also reads
 * as presentation attributes (`fill`, `stroke`, `opacity`, `display`…) are written back as those
 * attributes — over an attribute of the same name, as the `style` won over it — so a drawing keeps
 * its colours and gradients; the others, and any value that fetches, are dropped.
 *
 * @security Allowlist of elements, namespaces and URL schemes over parsed SVG.
 * @param svgContent - The raw SVG string to sanitize. Null or undefined returns null.
 * @returns The sanitized `SVGElement`, or null if parsing fails or the root is not an SVG element.
 */
export function sanitizeSvgContent(svgContent: string | null | undefined): SVGElement | null {
    if (!svgContent || typeof svgContent !== "string") return null;

    try {
        const doc = parseInertSvg(_hideStyleAttributes(svgContent));

        const parserError = doc.querySelector("parsererror");
        if (parserError) {
            Log.warn("[Security] Error parsing SVG:", parserError.textContent ?? "");
            return null;
        }

        const svgEl = doc.documentElement;
        if (!svgEl || svgEl.localName !== "svg" || !_isAllowedSvgElement(svgEl)) {
            Log.warn("[Security] Invalid SVG content: root element is not SVG");
            return null;
        }

        _cleanSvgElement(svgEl);
        return svgEl as unknown as SVGElement;
    } catch (e) {
        Log.warn("[Security] SVG sanitization error:", errorMessage(e));
        return null;
    }
}

// ── Safe HTML Parsing ──

const DEFAULT_ALLOWED_TAGS = ["p", "br", "strong", "em", "span", "a", "ul", "ol", "li", "b", "i"];

/** The protocols a kept link may point to: a link opens a web page and nothing else. */
const LINK_PROTOCOLS = ["http:", "https:"];

/**
 * Validates a link's `href`: `validateUrl`, then web protocols only.
 *
 * `validateUrl` also accepts a `data:` image, which is right for an `img.src` and wrong for a
 * link: opened, a `data:image/svg+xml` document runs its own script. A relative URL is kept,
 * resolved against the page by `validateUrl`.
 *
 * @param href - The `href` as written.
 * @returns The normalized absolute URL.
 * @throws {Error} If `validateUrl` refuses the URL or it is not an http(s) URL.
 */
function _validateLinkHref(href: string): string {
    const url = validateUrl(href);
    const protocol = new URL(url).protocol;
    if (!LINK_PROTOCOLS.includes(protocol)) {
        throw new Error(`Protocol "${protocol}" not allowed on a link`);
    }
    return url;
}

/**
 * Parse HTML safely with a tag allowlist, converting disallowed elements to text nodes.
 *
 * @security Parses untrusted HTML, keeping only whitelisted tags; keeps a link's href only when
 *   `validateUrl` accepts it AND it is an http(s) URL (a relative one resolves to the page's).
 * @param html - The HTML string to parse. Non-string or empty values return an empty fragment.
 * @param allowedTags - Array of allowed tag names. Defaults to `["p","br","strong","em","span","a","ul","ol","li","b","i"]`.
 * @returns A `DocumentFragment` containing the sanitized DOM nodes.
 */
export function parseHtmlSafely(
    html: string,
    allowedTags: string[] = DEFAULT_ALLOWED_TAGS
): DocumentFragment {
    const fragment = document.createDocumentFragment();

    if (!html || typeof html !== "string") return fragment;

    try {
        const doc = parseInertHtml(html);

        const cleanNode = (node: ChildNode): Text | HTMLElement | SVGElement | null => {
            if (node.nodeType === Node.TEXT_NODE) {
                return document.createTextNode(node.textContent ?? "");
            }

            if (node.nodeType !== Node.ELEMENT_NODE) return null;

            const tagName = (node as Element).tagName.toLowerCase();

            if (!allowedTags.includes(tagName)) {
                return document.createTextNode(node.textContent ?? "");
            }

            // SVG elements require createElementNS for correct rendering.
            const SVG_NS = "http://www.w3.org/2000/svg";
            const svgTags = [
                "svg",
                "path",
                "circle",
                "rect",
                "g",
                "use",
                "line",
                "polygon",
                "polyline",
                "ellipse",
                "defs",
                "clipPath",
            ];
            const isSvg = svgTags.includes(tagName);
            const cleanElement = isSvg
                ? document.createElementNS(SVG_NS, tagName)
                : document.createElement(tagName);

            if (tagName === "a" && (node as Element).hasAttribute("href")) {
                try {
                    const href = _validateLinkHref((node as Element).getAttribute("href")!);
                    cleanElement.setAttribute("href", href);
                    cleanElement.setAttribute("rel", "noopener noreferrer");
                    cleanElement.setAttribute("target", "_blank");
                } catch {
                    // Invalid URL — ignore the link
                }
            }

            // @security Copy safe attributes for SVG elements (presentation only).
            if (isSvg) {
                const SVG_SAFE_ATTRS = [
                    "viewBox",
                    "width",
                    "height",
                    "fill",
                    "stroke",
                    "stroke-width",
                    "stroke-linecap",
                    "stroke-linejoin",
                    "d",
                    "cx",
                    "cy",
                    "r",
                    "rx",
                    "ry",
                    "x",
                    "y",
                    "x1",
                    "y1",
                    "x2",
                    "y2",
                    "points",
                    "transform",
                    "opacity",
                    "fill-opacity",
                    "stroke-opacity",
                    "fill-rule",
                    "clip-rule",
                    "xmlns",
                    "class",
                ];
                const el = node as Element;
                for (const attr of SVG_SAFE_ATTRS) {
                    if (el.hasAttribute(attr)) {
                        cleanElement.setAttribute(attr, el.getAttribute(attr)!);
                    }
                }
            }

            node.childNodes.forEach((child) => {
                const cleanChild = cleanNode(child);
                if (cleanChild) cleanElement.appendChild(cleanChild);
            });

            return cleanElement;
        };

        doc.body.childNodes.forEach((child) => {
            const cleanChild = cleanNode(child);

            if (cleanChild) fragment.appendChild(cleanChild);
        });
    } catch (e) {
        Log.warn("[Security] Error parsing safe HTML:", errorMessage(e));
    }

    return fragment;
}

// ── Safe HTML Injection ──

/** Clear element children without innerHTML (same contract as DOMSecurity.clearElement; avoids circular import). */
function clearElementContent(el: Element): void {
    const htmlEl = el as HTMLElement;

    if (!htmlEl?.firstChild) return;

    while (htmlEl.firstChild) {
        htmlEl.removeChild(htmlEl.firstChild);
    }
}

/**
 * Sanitize HTML content and inject into a DOM element safely.
 *
 * @security Sanitizes untrusted HTML via parseHtmlSafely before DOM injection; primary entry point.
 * @param element - The target DOM element to inject content into.
 * @param html - The HTML string to sanitize and inject. Null or undefined clears the element.
 * @param options - Optional: `{ stripAll: true }` to strip all tags; `{ allowedTags: [...] }` to customize.
 * @returns The element for chaining, or null if invalid.
 */
export function sanitizeHTML(
    element: Element,
    html: string | null | undefined,
    options: SanitizeHtmlOptions = {}
): Element | null {
    if (!element || typeof (element as HTMLElement).appendChild !== "function") return null;

    if (html == null) {
        clearElementContent(element);

        return element;
    }

    const str = typeof html === "string" ? html : valueText(html);

    if (options.stripAll) {
        (element as HTMLElement).textContent = stripHtml(str);

        return element;
    }

    const allowedTags = options.allowedTags ?? DEFAULT_ALLOWED_TAGS;

    const fragment = parseHtmlSafely(str, allowedTags);

    clearElementContent(element);

    element.appendChild(fragment);

    return element;
}
