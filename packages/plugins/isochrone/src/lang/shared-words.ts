/*!
 * @geoleaf-plugins/isochrone — Shared words
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The labels of this plugin that say a word written once, under another key — most often a
 * `common.*` word of the core. The key stays, for the profile that rewords it through `labels`.
 */
export const SHARED_WORDS: Readonly<Record<string, string>> = {
    "isochrone.form.cancel": "common.cancel",
    "isochrone.form.type": "common.type_point",
    "isochrone.error.noServer": "common.engine.no_server",
    "isochrone.error.notCovered": "common.engine.not_covered",
    "isochrone.mode.label": "common.mode.label",
    "isochrone.mode.car": "common.mode.car",
    "isochrone.mode.foot": "common.mode.foot",
    "isochrone.mode.bike": "common.mode.bike",
};
