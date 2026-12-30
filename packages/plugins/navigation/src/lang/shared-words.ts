/*!
 * @geoleaf-plugins/navigation — Shared words
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The labels of this plugin that say a word written once, under another key — most often a
 * `common.*` word of the core. The key stays, for the profile that rewords it through `labels`.
 */
export const SHARED_WORDS: Readonly<Record<string, string>> = {
    "navigation.session.continue": "common.continue",
    "navigation.maneuver.stop": "common.route.stop",
    "navigation.unit.metres": "common.unit.m",
    "navigation.unit.kilometres": "common.unit.km",
};
