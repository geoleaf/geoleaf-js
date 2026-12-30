/*!
 * @geoleaf-plugins/editor — Shared words
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The labels of this plugin that say a word written once, under another key — most often a
 * `common.*` word of the core. The key stays, for the profile that rewords it through `labels`.
 */
export const SHARED_WORDS: Readonly<Record<string, string>> = {
    "editor.sync.detail.close": "common.close",
    "editor.modal.btn.cancel": "common.cancel",
    "editor.tool.delete.label": "common.delete",
    "editor.modal.btn.delete": "common.delete",
    "editor.tool.point.label": "common.geometry.point",
    "editor.tool.line.label": "common.geometry.line",
    "editor.tool.polygon.label": "common.geometry.polygon",
    "editor.sync.detail.reason.retryBudgetExhausted": "common.sync_reason.retryBudgetExhausted",
    "editor.sync.detail.reason.notImplementedByServer": "common.sync_reason.notImplementedByServer",
    "editor.sync.detail.reason.authRequired": "common.sync_reason.authRequired",
    "editor.sync.detail.reason.layerNoLongerWritable": "common.sync_reason.layerNoLongerWritable",
    "editor.sync.detail.reason.dialectNotSupported": "common.sync_reason.dialectNotSupported",
    "editor.sync.detail.reason.rejectedByServer": "common.sync_reason.rejectedByServer",
    "editor.sync.detail.reason.deletedOnServer": "common.sync_reason.deletedOnServer",
    "editor.tool.undo.label": "common.undo",
    "editor.tool.type": "common.type_point",
};
