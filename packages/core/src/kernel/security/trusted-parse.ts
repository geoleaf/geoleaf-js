/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description The core's only door to `DOMParser`, under its own Trusted Types policy.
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
 * The policy object never leaves this module. Only `parseXml` is public (`GeoLeaf.Security`), and
 * it refuses the HTML and SVG types: the public door never hands out markup nodes a caller could
 * adopt into the page.
 */

/** The name of the core's Trusted Types policy — the one a host lists in its `trusted-types` directive. */
const TRUSTED_TYPES_POLICY_NAME = "geoleaf-core";

/** The subset of a Trusted Types policy this module uses (TypeScript's DOM lib does not declare it). */
interface HtmlPolicy {
    createHTML(input: string): unknown;
}

interface TrustedTypesFactory {
    createPolicy(name: string, rules: { createHTML: (input: string) => string }): HtmlPolicy;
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
        _policy = factory.createPolicy(TRUSTED_TYPES_POLICY_NAME, { createHTML: (input) => input });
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
