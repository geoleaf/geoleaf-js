/*!
 * @geoleaf-plugins/routing — Shared words
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The labels of this plugin that say a word written once, under another key — most often a
 * `common.*` word of the core. The key stays, for the profile that rewords it through `labels`.
 */
export const SHARED_WORDS: Readonly<Record<string, string>> = {
    "routing.step.via": "common.route.stop",
    "routing.error.noServer": "common.engine.no_server",
    "routing.error.notCovered": "common.engine.not_covered",
    "routing.mode.label": "common.mode.label",
    "routing.mode.car": "common.mode.car",
    "routing.mode.foot": "common.mode.foot",
    "routing.mode.bike": "common.mode.bike",
    "routing.add.submit": "common.add",
    "routing.add.pick": "common.pick_on_map",
    "routing.add.resultOne": "common.result_one",
    "routing.add.resultMany": "common.result_many",
};
