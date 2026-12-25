/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description HTML escaping and safe DOM element creation.
 */

// ── Types ──

export interface SafeElementOptions {
    className?: string;
    id?: string;
    textContent?: string;
    attributes?: Record<string, string>;
    children?: Element[];
}

// ── HTML Escaping ──

declare const SAFE_HTML: unique symbol;

/**
 * A string the type system knows to be escaped: the only thing the core's HTML sinks accept.
 *
 * It is a plain string at run time — the mark exists for the compiler only. In this module,
 * {@link escapeHtml} and {@link escapeAttribute} escape, {@link safeHtml} assembles markup
 * written in the source around values that are themselves `SafeHtml`, and {@link joinSafeHtml}
 * joins such values. The `escapeHtml` of the feature-info capability
 * (`capabilities/feature-info/render/dom.ts`) produces one too. A value read from a profile, a feature or the network is a `string`,
 * and no assertion-free path turns it into a `SafeHtml` without escaping it.
 *
 * @example
 * ```ts
 * const label: SafeHtml = escapeHtml(feature.properties.name);
 * const line: SafeHtml = safeHtml`<strong>${label}</strong>`;
 * ```
 */
export type SafeHtml = string & { readonly [SAFE_HTML]: true };

/**
 * Marks a text as escaped. Private to this module, and its one assertion: here, a `SafeHtml` can
 * only come from a function below, each of which escapes or assembles what is already marked.
 */
function _escaped(text: string): SafeHtml {
    return text as SafeHtml;
}

/**
 * Assembles markup written in the source around values already known to be safe.
 *
 * A tagged template: the literal parts are the author's, and every interpolated value must be
 * a {@link SafeHtml} — the compiler refuses a plain `string` there, which is the whole point.
 *
 * @param strings - The literal parts of the template.
 * @param values - The interpolated values, each already escaped.
 * @returns The assembled markup.
 * @example
 * ```ts
 * safeHtml`${escapeHtml(field.label)} : ${escapeHtml(value)}`;
 * ```
 */
export function safeHtml(strings: TemplateStringsArray, ...values: readonly SafeHtml[]): SafeHtml {
    let out = strings[0] ?? "";
    for (let i = 0; i < values.length; i++) out += (values[i] ?? "") + (strings[i + 1] ?? "");
    return _escaped(out);
}

/**
 * Joins safe fragments with a safe separator.
 *
 * @param parts - The fragments, each already escaped.
 * @param separator - What goes between two fragments.
 * @returns The joined markup; `""` for an empty list.
 * @example
 * ```ts
 * joinSafeHtml([escapeHtml("a"), escapeHtml("b")], safeHtml` | `); // "a | b"
 * ```
 */
export function joinSafeHtml(parts: readonly SafeHtml[], separator: SafeHtml): SafeHtml {
    return _escaped(parts.join(separator));
}

/**
 * Escape dangerous HTML characters to prevent XSS.
 *
 * @security Escapes `&`, `<`, `>` via a text node's HTML serialization — safe for HTML
 * TEXT / element-content contexts. It does NOT escape the quotes `"` and `'`; for an
 * attribute-value context use {@link escapeAttribute}, which escapes all five. (An earlier
 * version of this line claimed the quotes were escaped — they are not.)
 * @param str - The string to escape. Null or undefined returns `""`.
 * @returns The HTML-escaped string, safe for use in DOM text contexts.
 */
export function escapeHtml(str: string | null | undefined): SafeHtml {
    if (str === null || str === undefined) {
        return _escaped("");
    }

    if (typeof str !== "string") {
        str = String(str);
    }

    const div = document.createElement("div");

    div.textContent = str;

    return _escaped(div.innerHTML);
}

/**
 * Escape HTML attributes for safe use in attribute values.
 *
 * @security Sanitizes arbitrary strings against attribute injection by escaping &, ', ", <, >.
 * @param str - The string to escape. Null or undefined returns `""`.
 * @returns The escaped string, safe for use in HTML attribute values.
 */
export function escapeAttribute(str: string | null | undefined): SafeHtml {
    if (str === null || str === undefined) {
        return _escaped("");
    }

    if (typeof str !== "string") {
        str = String(str);
    }

    return _escaped(
        str
            .replace(/&/g, "&amp;")
            .replace(/'/g, "&#39;")
            .replace(/"/g, "&quot;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
    );
}

// ── Safe DOM Creation ──

/**
 * Create a DOM element safely with automatic content escaping.
 *
 * @param tagName - The HTML tag name to create (e.g. `"div"`, `"span"`).
 * @param options - Optional element properties: className, id, textContent, attributes, children.
 * @returns The created DOM element with safely escaped content.
 */
export function createSafeElement(tagName: string, options: SafeElementOptions = {}): Element {
    const element = document.createElement(tagName);

    if (options.className) element.className = options.className;

    if (options.id) element.id = options.id;

    if (options.textContent) {
        element.textContent = options.textContent;
    }

    if (options.attributes) {
        Object.keys(options.attributes).forEach((key) => {
            element.setAttribute(key, escapeAttribute(options.attributes![key]));
        });
    }

    if (options.children && Array.isArray(options.children)) {
        options.children.forEach((child) => {
            if (child instanceof Element) element.appendChild(child);
        });
    }

    return element;
}
