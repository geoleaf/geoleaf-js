/*!
 * @geoleaf-plugins/print — Basemap credit
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The credit of the basemap on screen, as plain text for the printed page.
 *
 * Read from the public `GeoLeaf.Baselayers.getActiveLayer()` — the definition of the
 * active basemap — because the off-screen map carries no attribution control and the
 * page is a canvas: whatever is not drawn on it is not printed.
 */

import { getGeoLeaf, stripMarkup } from "@geoleaf/host-runtime";

/** The two places a basemap definition declares its credit. */
interface CreditedDefinition {
    attribution?: unknown;
    options?: { attribution?: unknown } | null;
}

/**
 * Reduces an attribution — commonly HTML: an entity, a link — to its text.
 *
 * Through the core's `GeoLeaf.Security.stripHtml` (`stripMarkup`): an inert parse under the
 * core's Trusted Types policy, never an assignment to a live element — nothing in it runs, and
 * only its text is kept.
 */
function _toPlainText(html: string): string {
    return stripMarkup(html).replace(/\s+/g, " ").trim();
}

/**
 * Returns the credit the active basemap declares — `attribution`, or the legacy
 * `options.attribution` — as plain text, or `""` when there is no active basemap or
 * it declares none.
 */
function readBasemapCredit(): string {
    const baselayers = getGeoLeaf()?.Baselayers as
        { getActiveLayer?(): CreditedDefinition | null } | undefined;
    const definition = baselayers?.getActiveLayer?.();
    const declared = definition?.attribution ?? definition?.options?.attribution;
    return typeof declared === "string" ? _toPlainText(declared) : "";
}

/** The part of the live map the credit is read from. */
interface CreditedMap {
    getContainer?(): HTMLElement | null | undefined;
}

/**
 * Returns the credit a printed sheet owes: the line the live map shows on screen — the basemap's
 * credit AND that of every data layer drawn — as plain text.
 *
 * The sheet prints the layers the screen shows, so it owes the same credits; read from the map's
 * credit control, which already keeps one line per source in use and drops the duplicates. Falls
 * back on the active basemap's declared credit when the map shows no credit line (a host that removed the
 * control, or no map yet).
 */
export function readMapCredit(): string {
    // The adapter's own container: no need of the engine to read what the page shows.
    const map = getGeoLeaf()?.Core?.getMap?.() as CreditedMap | null | undefined;
    const line = map?.getContainer?.()?.querySelector(".maplibregl-ctrl-attrib-inner")?.textContent;
    const shown = typeof line === "string" ? line.replace(/\s+/g, " ").trim() : "";
    return shown || readBasemapCredit();
}
