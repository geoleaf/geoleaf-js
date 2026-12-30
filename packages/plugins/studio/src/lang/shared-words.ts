/*!
 * @geoleaf-plugins/studio — Shared words
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The labels of this plugin that say a word written once, under another key — most often a
 * `common.*` word of the core. The key stays, for the profile that rewords it through `labels`.
 */
export const SHARED_WORDS: Readonly<Record<string, string>> = {
    "studio.open.ok": "common.close",
    "studio.open.cancel": "common.cancel",
    "studio.tab.profile": "common.profile",
    "studio.tab.allLayers": "common.layers",
    "studio.publish.delete": "common.delete",
    "studio.action.undo": "common.undo",
    "studio.check.error": "common.error",
    "studio.form.add": "common.add",
    "studio.basemap.layer": "common.layer",
    "studio.open.confirm": "studio.new.confirm",
    "studio.basemap.kind.wms": "studio.raster.kind.wms",
    "studio.basemap.kind.wmts": "studio.raster.kind.wmts",
    "studio.basemap.url": "studio.source.url",
    "studio.basemap.licence.ign-ortho": "studio.basemap.licence.ign-plan",
    "studio.check.type": "studio.schema.type",
    "studio.menu.main": "ui.shell.main",
    "studio.menu.bottom": "ui.shell.bottom",
    "studio.menu.settings": "ui.shell.settings",
};
