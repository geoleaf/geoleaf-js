/*!
 * @geoleaf-plugins/geocoding — Shared words
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The labels of this plugin that say a word written once, under another key — most often a
 * `common.*` word of the core. The key stays, for the profile that rewords it through `labels`.
 */
export const SHARED_WORDS: Readonly<Record<string, string>> = {
    "geocoding.detail.adminLevel8": "geocoding.kind.municipality",
    "geocoding.control.resultOne": "common.result_one",
    "geocoding.control.resultMany": "common.result_many",
};
