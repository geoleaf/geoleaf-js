/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description The core's only door to `DOMParser`, and the address of its own worker, under
 * its own Trusted Types policy.
 *
 * A host page that enforces Trusted Types (`require-trusted-types-for 'script'`) refuses a plain
 * string at the `DOMParser parseFromString` sink. Without a policy of its own, the core could
 * only parse through the host's `default` policy — which then had to accept any string from any
 * script of the page. Here the core creates a policy named `geoleaf-core`
 * and uses it for its inert parses only: a document built by `DOMParser` runs nothing, and every
 * caller below walks it through an allowlist (or reads its text) before anything reaches the
 * page.
 *
 * Creation is tolerant. Without Trusted Types, when the host's CSP does not list the name, or
 * when a policy of that name already exists, the browser refuses or throws: the core then parses
 * the plain string, as it always did — and a host enforcing Trusted Types decides, through its
 * own `default` policy, whether that string passes. Nothing is thrown and nothing is logged:
 * the refused content is never written anywhere.
 *
 * The same policy creates the address of the core's GeoJSON worker ({@link trustedWorkerUrl}):
 * `new Worker(url)` is a sink too, and a plain string there kept `createScriptURL` open in the
 * host's `default` policy. The rule accepts an `http(s)` address of the page's own origin and
 * throws on anything else. ⚠️ The engine builds its own worker: a host hands MapLibre a policy
 * through the engine's `setTrustedTypesPolicy`, which the core does not do in its place.
 *
 * The policy object never leaves this module. Only `parseXml` is public (`GeoLeaf.Security`), and
 * it refuses the HTML and SVG types: the public door never hands out markup nodes a caller could
 * adopt into the page.
 */

import type { SafeHtml } from "./escaping.js";

/** The name of the core's Trusted Types policy — the one a host lists in its `trusted-types` directive. */
const TRUSTED_TYPES_POLICY_NAME = "geoleaf-core";

/** The subset of a Trusted Types policy this module uses (TypeScript's DOM lib does not declare it). */
interface HtmlPolicy {
    createHTML(input: string): unknown;
    /** A `TrustedScriptURL`, typed as the string the DOM typings ask for at the Worker sink. */
    createScriptURL(input: string): string;
}

interface TrustedTypesFactory {
    createPolicy(
        name: string,
        rules: {
            createHTML: (input: string) => string;
            createScriptURL: (input: string) => string;
        }
    ): HtmlPolicy;
}

/**
 * Whether `url` is an `http(s)` address of the page's own origin.
 *
 * A worker only loads from the page's origin anyway; the check is what keeps the policy from
 * turning any string into a script address (`javascript:`, `data:`, `blob:`, another host).
 */
function _isSameOriginScript(url: string): boolean {
    const page = (globalThis as { location?: { href?: string; origin?: string } }).location;
    if (!page?.href || !page.origin) return false;
    try {
        const parsed = new URL(url, page.href);
        const web = parsed.protocol === "https:" || parsed.protocol === "http:";
        return web && parsed.origin === page.origin;
    } catch {
        return false;
    }
}

/** The policy's rule for a script address: the page's origin, or a `TypeError`. */
function _scriptUrlRule(input: string): string {
    if (!_isSameOriginScript(input)) {
        throw new TypeError("geoleaf-core: a script address outside the page's origin is refused");
    }
    return input;
}

/** `undefined`: not tried yet · `null`: tried, refused or unavailable. */
let _policy: HtmlPolicy | null | undefined;

function _getPolicy(): HtmlPolicy | null {
    if (_policy !== undefined) return _policy;
    _policy = null;
    const factory = (globalThis as { trustedTypes?: TrustedTypesFactory }).trustedTypes;
    if (!factory || typeof factory.createPolicy !== "function") return _policy;
    try {
        // Identity: what makes these parses safe is not the string but what is done with the
        // document — it is inert, and every caller reduces it through an allowlist or to text.
        _policy = factory.createPolicy(TRUSTED_TYPES_POLICY_NAME, {
            createHTML: (input) => input,
            createScriptURL: _scriptUrlRule,
        });
    } catch {
        // Not listed by the host's CSP, or already created: keep the plain-string behaviour.
        _policy = null;
    }
    return _policy;
}

/**
 * Forgets the policy attempt, so the next parse tries again.
 *
 * @internal For tests only: a browser page creates the policy once for its whole life.
 */
export function _resetTrustedParsePolicy(): void {
    _policy = undefined;
}

/**
 * The address to build the core's worker from, as the `Worker` sink accepts it.
 *
 * Under the core's policy, an address of the page's origin comes back as what the policy
 * created, so a host enforcing Trusted Types is not asked to open `createScriptURL` in its
 * `default` policy for it. Any other address, and every address when there is no policy, comes
 * back as the plain string it was: the host's `default` policy, then the browser, decide.
 *
 * @param url - The worker's address, absolute or relative to the page.
 * @returns What to hand to `new Worker()`.
 * @internal
 */
export function trustedWorkerUrl(url: string): string {
    const policy = _getPolicy();
    if (!policy || !_isSameOriginScript(url)) return url;
    return policy.createScriptURL(url);
}

function _parse(text: string, type: DOMParserSupportedType): Document {
    const policy = _getPolicy();
    // A TrustedHTML is what the sink accepts under enforcement; DOM's typings only know strings.
    const input = policy ? (policy.createHTML(text) as string) : text;
    // eslint-disable-next-line no-restricted-syntax -- the core's one door to DOMParser (module doc)
    return new DOMParser().parseFromString(input, type);
}

/**
 * Parses HTML into an inert document, for the core's allowlist sanitisers only.
 *
 * Deliberately not part of `GeoLeaf.Security`: an HTML document is what a caller could adopt
 * nodes from, and only the core's sanitisers, which rebuild what they keep, may hold one.
 *
 * @param text - The HTML to parse.
 * @returns The parsed document; nothing in it has run.
 * @internal
 */
export function parseInertHtml(text: string): Document {
    return _parse(text, "text/html");
}

/**
 * The nodes a page would get by assigning `html` to the `innerHTML` of its body.
 *
 * The body is opened by hand: parsed as a document, a `<style>`, a `<link>` or a comment written
 * first belongs to the head or to the document, and leading spaces belong to nothing — taking
 * the body's nodes lost them all.
 */
function _bodyNodes(html: string): ChildNode[] {
    return Array.from(parseInertHtml(`<body>${html}`).body.childNodes);
}

/**
 * Replaces an element's content with escaped markup — the core's HTML sink.
 *
 * It takes a {@link SafeHtml}, never a `string`: the compiler refuses a value that no escaping
 * function produced. The markup is parsed inertly, under the core's own policy, and its nodes
 * are moved in: no string reaches `Element innerHTML`, so a host enforcing Trusted Types is
 * not asked to open its `default` policy to that sink.
 *
 * @param element - The element whose content is replaced.
 * @param html - Escaped markup.
 * @internal
 */
export function setSafeHtml(element: Element, html: SafeHtml): void {
    if (!html) {
        element.replaceChildren();
        return;
    }
    element.replaceChildren(..._bodyNodes(html));
}

/**
 * The nodes of an HTML string, for the one caller that is handed markup by contract: the
 * adapter's `createPopup(content: string)`.
 *
 * It gives what `Popup.setHTML` gave — the markup as written, NOT sanitised: what it holds
 * stays the caller's to answer for, exactly as before. Only the route changes. The engine
 * assigns the string to `innerHTML`, a sink a host enforcing Trusted Types has to open its
 * `default` policy to; here the string is parsed inertly under the core's policy and handed
 * over as nodes.
 *
 * @param html - The markup a caller passed as popup content.
 * @returns A fragment holding the parsed nodes.
 * @internal
 */
export function htmlToFragment(html: string): DocumentFragment {
    const fragment = document.createDocumentFragment();
    fragment.append(..._bodyNodes(html));
    return fragment;
}

/**
 * Parses SVG markup into an inert XML document, for the core's SVG sanitiser and sprite loader.
 *
 * @param text - The SVG markup to parse.
 * @returns The parsed document — with a `parsererror` element when the markup is malformed.
 * @internal
 */
export function parseInertSvg(text: string): Document {
    return _parse(text, "image/svg+xml");
}

/** The XML types `parseXml` accepts. */
export type XmlMimeType = "application/xml" | "text/xml";

/**
 * Parses an XML document — a capabilities response, a GPX or KML file, a style document — under
 * the core's Trusted Types policy when the host allows it, and as a plain string otherwise.
 *
 * Only the two XML types are accepted: HTML and SVG, whose nodes could be adopted into the page,
 * are refused with a `TypeError`. As with `DOMParser`, malformed XML does not throw: the document
 * then holds a `parsererror` element, which the caller checks.
 *
 * @param text - The XML to parse.
 * @param type - `"application/xml"` (the default) or `"text/xml"`.
 * @returns The parsed XML document.
 * @throws {TypeError} When `type` is not one of the two XML types.
 * @example
 * const doc = GeoLeaf.Security.parseXml("<gpx><trk/></gpx>");
 * doc.querySelector("parsererror"); // null — well-formed
 * doc.documentElement.localName; // "gpx"
 */
export function parseXml(text: string, type: XmlMimeType = "application/xml"): Document {
    if (type !== "application/xml" && type !== "text/xml") {
        throw new TypeError(
            `parseXml: unsupported type "${String(type)}" — expected application/xml or text/xml`
        );
    }
    return _parse(text, type);
}
