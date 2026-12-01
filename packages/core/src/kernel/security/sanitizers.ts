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

    const parser = new DOMParser();

    const doc = parser.parseFromString(html, "text/html");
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
    // A reference to a paint of the same drawing fetches nothing: it is how editors write a gradient.
    if (bare === "style") {
        const rest = attr.value.replace(/url\(\s*["']?#[\w-]+["']?\s*\)/gi, "");
        return !/url|expression|import|[\\@]/i.test(rest);
    }
    return true;
}

/** Removes from `el`, in depth, every node and attribute the allowlist does not name. */
function _cleanSvgElement(el: Element): void {
    for (const attr of Array.from(el.attributes)) {
        if (!_isSafeSvgAttribute(attr, el.localName)) el.removeAttributeNode(attr);
    }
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
 * a comment, an event handler and a `style` attribute that fetches are dropped.
 *
 * @security Allowlist of elements, namespaces and URL schemes over parsed SVG.
 * @param svgContent - The raw SVG string to sanitize. Null or undefined returns null.
 * @returns The sanitized `SVGElement`, or null if parsing fails or the root is not an SVG element.
 */
export function sanitizeSvgContent(svgContent: string | null | undefined): SVGElement | null {
    if (!svgContent || typeof svgContent !== "string") return null;

    try {
        const doc = new DOMParser().parseFromString(svgContent, "image/svg+xml");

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
        Log.warn("[Security] SVG sanitization error:", (e as Error).message);
        return null;
    }
}

// ── Safe HTML Parsing ──

const DEFAULT_ALLOWED_TAGS = ["p", "br", "strong", "em", "span", "a", "ul", "ol", "li", "b", "i"];

/**
 * Parse HTML safely with a tag allowlist, converting disallowed elements to text nodes.
 *
 * @security Parses untrusted HTML, keeping only whitelisted tags; validates link hrefs via validateUrl.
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
        const parser = new DOMParser();

        const doc = parser.parseFromString(html, "text/html");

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
                    const href = validateUrl((node as Element).getAttribute("href")!);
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
        Log.warn("[Security] Error parsing safe HTML:", (e as Error).message);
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

    const str = typeof html === "string" ? html : String(html);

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
