/*!
 * @geoleaf/host-runtime — security runtime seam
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Runtime seam for the core's parsing helpers, so a plugin never hands a plain string to
 * `DOMParser` when the core can do it under its Trusted Types policy.
 *
 * A host page that enforces Trusted Types refuses a plain string at the
 * `DOMParser parseFromString` sink. The core owns a policy for its inert parses
 * (`GeoLeaf.Security.parseXml`, `GeoLeaf.Security.stripHtml`); these accessors route the
 * plugins' parses through it.
 *
 * Read at CALL time (a plugin module may be evaluated before boot). Without the core, or with a
 * core older than `parseXml`, each falls back to what the plugins did before — `DOMParser` on
 * the plain string, or a tag-stripping expression — so a plugin keeps working on every core
 * its peer range admits, and only a host enforcing Trusted Types sees the difference.
 */

/** The XML types the core's `parseXml` accepts. */
export type XmlType = "application/xml" | "text/xml";

type SecurityFacade = {
    parseXml?: (text: string, type?: XmlType) => Document;
    stripHtml?: (html: string) => string;
};

function facade(): SecurityFacade | undefined {
    const carrier = globalThis as { GeoLeaf?: { Security?: SecurityFacade } };
    return carrier.GeoLeaf?.Security;
}

/**
 * Parses an XML document through the core's `GeoLeaf.Security.parseXml`, or through `DOMParser`
 * when the core does not offer it.
 *
 * Malformed XML does not throw: the document then holds a `parsererror` element.
 *
 * @param text - The XML to parse.
 * @param type - `"application/xml"` (the default) or `"text/xml"`.
 * @returns The parsed XML document.
 * @example
 * const doc = parseXmlDocument("<gpx><trk/></gpx>", "text/xml");
 * const malformed = doc.getElementsByTagName("parsererror").length > 0; // false
 */
export function parseXmlDocument(text: string, type: XmlType = "application/xml"): Document {
    const parseXml = facade()?.parseXml;
    if (typeof parseXml === "function") return parseXml(text, type);
    // Fallback for a core without `parseXml` — the plain-string parse this seam replaces.
    // eslint-disable-next-line no-restricted-syntax -- the one sanctioned fallback (see module doc)
    return new DOMParser().parseFromString(text, type);
}

/**
 * Reduces markup to its text through the core's `GeoLeaf.Security.stripHtml` (a real HTML
 * parse, entities decoded, `<script>` and `<style>` bodies dropped). Without the core, the same
 * parse on the plain string — what the plugins did before — and, without a DOM, by removing tags.
 *
 * @param html - The markup — an attribution, a description.
 * @returns Its text, untrimmed.
 * @example
 * stripMarkup("&copy; <a href='https://example.org'>Example</a>"); // "© Example" with the core
 */
export function stripMarkup(html: string): string {
    if (typeof html !== "string") return "";
    const stripHtml = facade()?.stripHtml;
    if (typeof stripHtml === "function") return stripHtml(html);
    if (typeof DOMParser !== "undefined") {
        // Fallback for a core without `stripHtml` — the plain-string parse this seam replaces.
        // eslint-disable-next-line no-restricted-syntax -- the one sanctioned fallback (see module doc)
        const doc = new DOMParser().parseFromString(html, "text/html");
        doc.body.querySelectorAll("script, style").forEach((el) => el.remove());
        return doc.body.textContent ?? "";
    }
    return html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "").replace(/<[^>]*>/g, "");
}
