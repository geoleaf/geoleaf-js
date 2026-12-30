/*!
 * GeoLeaf Core — Shared words
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The labels of the core that say a word written once, under another key.
 *
 * « Close » was written fourteen times in eight packages. It is written once per language, under
 * `common.close`, and each of these keys names it. The keys themselves stay: they say WHERE the
 * word is used, and a profile rewords one of them through `labels` without touching the others —
 * or all of them at once, by rewording the `common.*` key.
 *
 * A plugin hands its own table over with its language files (`GeoLeaf.I18n.registerLang`).
 */
import type { CoreLangDict } from "./lang-fr.js";

/** Label key → the key that carries its text. */
export const SHARED_WORDS: Readonly<Record<string, keyof CoreLangDict>> = {
    "pwa.ios.close": "common.close",
    "aria.lightbox.close": "common.close",
    "aria.notification.close_title": "common.close",
    "feature-info.sidepanel.close": "common.close",
    "map_access.pointer.cancel": "common.cancel",
    "aria.toolbar.legend": "common.legend",
    "aria.toolbar.filters": "common.filters",
    "ui.filter_panel.title": "common.filters",
    "aria.toolbar.layers": "common.layers",
    "aria.toolbar.map_access": "common.map_entities",
    "map_access.panel.title": "common.map_entities",
    "ui.menu.tab.share": "common.share",
    "ui.menu.tab.map": "maplibre.Map.Title",
    "ui.proximity.place": "common.pick_on_map",
    "share.modal.copy_failed": "common.copy_failed",
    "legend.route.start": "common.route.start",
    "legend.route.via": "common.route.stop",
    "ui.scale.zoom": "format.zoom.level",
    "format.proximity.radius": "format.scale.unit_km",
    "ui.profile_switcher.label": "common.profile",
};
