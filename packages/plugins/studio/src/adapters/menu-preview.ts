/*!
 * @geoleaf-plugins/studio — the menu tried on the host page
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The menu being composed, drawn by the page's own interface in place of the profile's. The host
 * gets its menu back as soon as the preview ends: nothing is written.
 */

import { getGeoLeaf } from "@geoleaf/host-runtime";

import type { JsonObject } from "@geoleaf/profile-kit";

let isShown = false;

function draw(menu?: JsonObject): boolean {
    const ui: { setMenu?(menu?: unknown): boolean } | undefined = getGeoLeaf()?.UI;
    return ui?.setMenu?.(menu) ?? false;
}

/** Whether a composed menu stands in place of the profile's. */
export function isMenuPreviewed(): boolean {
    return isShown;
}

/**
 * Draws a menu on the host page.
 *
 * @param menu - The menu; `null` for the default one.
 * @returns `false` when the page has no interface to draw it.
 */
export function previewMenu(menu: JsonObject | null): boolean {
    // Without a tab a menu shows the default one: that is what a profile without a file gets.
    isShown = draw(menu ?? { tabs: [] });
    return isShown;
}

/** Gives the host page the menu of its profile back. */
export function clearMenuPreview(): void {
    if (isShown) draw();
    isShown = false;
}
