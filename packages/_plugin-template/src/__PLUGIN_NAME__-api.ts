/*!
 * __PLUGIN_PKG__ — Domain module
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Implementation behind the public façade of `__PLUGIN_PKG__`.
 *
 * `public-api.ts` only delegates here (INV-FACADE): the behaviour, and the tests that hold
 * it, live in this module. It reads the plugin's configuration through `getPluginConfig()`
 * and through nothing else.
 *
 * ⚠️ This module exists in the scaffold for a measured reason. Until 10/10/2026 the template
 * shipped a façade whose only method had an empty body, and a `config.ts` nothing imported: a
 * freshly generated plugin reddened the façade-purity gate, the module-graph gate (an orphan
 * module) and its own coverage threshold — at 0 %, since the two files that carried code
 * were the two excluded from the measure. Each new plugin paid those by hand.
 */

import { getPluginConfig } from "./config.js";
/* <ui> */
import { hidePane, parkElements, registerPane, showPane, tLabel } from "@geoleaf/host-runtime";
/* </ui> */

/* <ui> */
/**
 * Root CSS class of the plugin's own DOM — the single owner of the stylesheet's namespace.
 *
 * ⚠️ It is written HERE, in a source file, for a mechanical reason: PurgeCSS extracts its
 * candidates from the source text, so a class that appears in no source is DEAD to it.
 *
 * Build the plugin's markup under this class: the stylesheet is scoped to it.
 */
const ROOT_CLASS = "gl-__PLUGIN_NAME__";

/** The id of the plugin's panel. */
const PANE = "__PLUGIN_NAME__";

let _root: HTMLElement | null = null;

/** Builds the panel once, just before it is shown for the first time. */
function _build(): void {
    if (_root) return;
    _root = document.createElement("div");
    _root.className = ROOT_CLASS;
    _root.textContent = tLabel("__PLUGIN_NAME__.toolbar.button", "__PLUGIN_NAME__");
    parkElements(_root);
}

/**
 * Declares the panel. The interface decides where it stands — a side pane on a wide screen, a
 * sheet on a phone — draws its title and its close button, and handles Escape: the plugin builds
 * the content and nothing around it.
 */
export function register__PLUGIN_NAMESPACE__Panel(): void {
    registerPane({
        id: PANE,
        labelKey: "__PLUGIN_NAME__.toolbar.button",
        selector: `.${ROOT_CLASS}`,
        onOpen: _build,
    });
}

/** Takes the panel down with the application it belonged to. The next opening builds it again. */
export function destroy__PLUGIN_NAMESPACE__Panel(): void {
    hidePane(PANE);
    _root?.remove();
    _root = null;
}
/* </ui> */

/**
 * Opens the plugin — replace the body with the plugin's real behaviour.
 *
 * @returns `false` when the profile switched the plugin off
 *   (`modules.__PLUGIN_NAME__.enabled: false`) or when the page has no interface to show it.
 */
export function open__PLUGIN_NAMESPACE__(): boolean {
    if (!getPluginConfig().enabled) return false;
    /* <ui> */
    if (!showPane(PANE)) return false;
    /* </ui> */
    return true;
}
