/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description Security functions for GeoLeaf — HTML escaping, URL validation, sanitization.
 *
 * Public barrel: re-exports the escaping, validation and sanitization sub-modules and
 * exposes the aggregate `Security` facade. Implementation lives in `./escaping.js`,
 * `./validators.js`, `./sanitizers.js` and `./trusted-parse.js`.
 */

import { escapeHtml, escapeAttribute, createSafeElement } from "./escaping.js";
import { validateUrl, validateCoordinates, validateNumber } from "./validators.js";
import {
    containsDangerousHtml,
    stripHtml,
    sanitizeSvgContent,
    parseHtmlSafely,
    sanitizeHTML,
} from "./sanitizers.js";
import { parseXml } from "./trusted-parse.js";

export type { SafeElementOptions, SafeHtml } from "./escaping.js";
export type { ValidateUrlOptions } from "./validators.js";
export type { SanitizeHtmlOptions } from "./sanitizers.js";
export type { SVGIconOptions } from "./dom-security.js";

export {
    escapeHtml,
    escapeAttribute,
    createSafeElement,
    joinSafeHtml,
    safeHtml,
} from "./escaping.js";
export {
    validateUrl,
    validateCoordinates,
    validateNumber,
    isAllowedDataUrlType,
    extractDataUrlMimeType,
    ALLOWED_DATA_URL_TYPES,
    resolveBaseUrl,
} from "./validators.js";
export {
    containsDangerousHtml,
    stripHtml,
    sanitizeSvgContent,
    parseHtmlSafely,
    sanitizeHTML,
} from "./sanitizers.js";
// Only `parseXml` is re-exported: the HTML and SVG parsers of `trusted-parse.ts` stay internal
// to the core's sanitisers, so the public door never hands out markup nodes.
export { parseXml } from "./trusted-parse.js";
export type { XmlMimeType } from "./trusted-parse.js";

// STRUCT S6 — `DOMSecurity` joined this directory (ex-`utils/general/dom-security.ts`, verdict
// E3: it was the DOM façade of this very module and carried the only `utils/ → kernel/` edge
// the corpus judged blocking). Re-exporting it here is NOT optional: the eslint boundary
// (bloc 6ter ter) lets `capabilities/**` reach `kernel/<dir>/index.js` and nothing else, and
// 7 capability files consume it — geolocation, legend, share ×2, theme-selector ×2, theme-toggle.
// Kept OUT of the `Security` aggregate below: `GeoLeaf.DOMSecurity` is a sibling namespace of
// `GeoLeaf.Security` (globals.core.ts), not a member of it — folding it in would change the
// public surface, which this sprint does not do.
export { DOMSecurity } from "./dom-security.js";
export type { SvgShape } from "./dom-security.js";
// The core's HTML sink: it takes a `SafeHtml`, never a string.
export { setSafeHtml } from "./trusted-parse.js";

// ── Aggregate export (facade) ──

/**
 * The `GeoLeaf.Security` façade — sanitisation and URL vetting.
 *
 * ⚠️ Every DOM write that carries data from a profile or a server must pass through here.
 * The helpers exist precisely so `innerHTML` is never reached for directly. This directory is
 * the XSS surface of the kernel: bypassing them, or reaching for `innerHTML` without
 * going through them, is the one thing that is never acceptable here.
 */
export const Security = {
    escapeHtml,
    escapeAttribute,
    validateUrl,
    validateCoordinates,
    containsDangerousHtml,
    stripHtml,
    createSafeElement,
    sanitizeSvgContent,
    validateNumber,
    parseHtmlSafely,
    sanitizeHTML,
    parseXml,
    // 🛑 No `CSRFToken` any more (removed in 3.4.0). It minted its token in the browser and
    // checked it in the same context: no server could verify it, so it protected nothing
    // while reading like a protection. Writes are authenticated by the connector's bearer
    // token, where CSRF does not apply.
};
