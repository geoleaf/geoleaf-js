/*!
 * @geoleaf-plugins/measure — Shared words
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The labels of this plugin that say a word written once, under another key — most often a
 * `common.*` word of the core. The key stays, for the profile that rewords it through `labels`.
 */
export const SHARED_WORDS: Readonly<Record<string, string>> = {
    "measure.btn.clear": "common.clear",
    "measure.confirm.cancel": "common.cancel",
    "measure.gps.closeNo": "common.continue",
    "measure.tool.polygon": "common.geometry.polygon",
    "measure.unit.m": "common.unit.m",
    "measure.unit.km": "common.unit.km",
    "measure.tool.type": "common.type_point",
};
