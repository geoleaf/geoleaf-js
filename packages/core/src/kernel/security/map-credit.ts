/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description The single door a map credit goes through before it reaches the page.
 *
 * A credit is HTML written by a profile (a basemap's `attribution`), by a caller (a layer's
 * `attribution` option) or by a remote style or TileJSON, and it ends in the map's credit control.
 * All of them pass here, so no two can be cleaned two different ways.
 *
 * Two steps. `sanitizeAttribution` cleans a declared credit before it is set on a source.
 * `buildCreditFragment` turns whatever a source carries — cleaned here or not: a remote style's
 * credit was never seen by the core before — into the nodes the core's credit control shows
 * (`adapters/maplibre/maplibre-attribution-control.ts`). The engine's own control is not used:
 * it hands each credit as a string to `DOMParser`, which a host enforcing Trusted Types refuses.
 * Both steps parse through `parseHtmlSafely`, under the core's Trusted Types policy.
 *
 * Deliberately NOT re-exported by `kernel/security/index.ts`: it is an internal seam, not a member
 * of `GeoLeaf.Security`.
 */

import { parseHtmlSafely } from "./sanitizers.js";

/**
 * The markup a credit may keep: inline formatting and links. A credit is one line of the
 * attribution control — paragraphs and lists have no place there, and become text.
 */
const CREDIT_TAGS = ["a", "span", "strong", "em", "b", "i", "br"];

/**
 * Cleans a map credit before it is set on a source.
 *
 * Keeps text, inline formatting and links to an http(s) URL that `validateUrl` accepts — never a
 * `data:` URL, image or not (a kept link opens in a new tab, `rel="noopener noreferrer"`); every
 * other element becomes its text, and attributes other than a link's are dropped. Without a DOM there is no attribution control to fill, and
 * the credit is `""`.
 *
 * @param html - The credit as declared — HTML allowed.
 * @returns The cleaned credit, or `""` when there is nothing to show.
 * @example
 * sanitizeAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
 * // '© <a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer" target="_blank">OpenStreetMap</a>'
 */
export function sanitizeAttribution(html: string): string {
    if (typeof html !== "string" || html.trim() === "") return "";
    if (typeof document === "undefined") return "";
    const holder = document.createElement("div");
    holder.appendChild(parseHtmlSafely(html, CREDIT_TAGS));
    return holder.innerHTML.trim();
}

/**
 * Builds the nodes of one credit for the map's credit control, through the same allowlist as
 * `sanitizeAttribution`: text, inline formatting, and links to an http(s) URL that `validateUrl`
 * accepts.
 *
 * Returned as nodes, never as a string: the control appends them as they are, so no markup is
 * parsed a second time on its way to the page.
 *
 * @param html - The credit a source carries — HTML allowed, cleaned or not.
 * @returns The credit's nodes; an empty fragment when there is nothing to show.
 * @example
 * inner.append(buildCreditFragment('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'));
 */
export function buildCreditFragment(html: string): DocumentFragment {
    if (typeof html !== "string" || html.trim() === "") return document.createDocumentFragment();
    return parseHtmlSafely(html, CREDIT_TAGS);
}
