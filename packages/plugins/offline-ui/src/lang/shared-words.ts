/*!
 * @geoleaf-plugins/offline-ui — Shared words
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The labels of this plugin that say a word written once, under another key — most often a
 * `common.*` word of the core. The key stays, for the profile that rewords it through `labels`.
 */
export const SHARED_WORDS: Readonly<Record<string, string>> = {
    "storage.modal.close": "common.close",
    "storage.btn.cancel": "common.cancel",
    "storage.btn.delete": "common.delete",
    "storage.update.later": "common.later",
    "storage.notif.clipboard.error": "common.copy_failed",
    "storage.geometry.point": "common.geometry.point",
    "storage.geometry.line": "common.geometry.line",
    "storage.geometry.polygon": "common.geometry.polygon",
    "storage.quarantine.reason.retryBudgetExhausted": "common.sync_reason.retryBudgetExhausted",
    "storage.quarantine.reason.notImplementedByServer": "common.sync_reason.notImplementedByServer",
    "storage.quarantine.reason.authRequired": "common.sync_reason.authRequired",
    "storage.quarantine.reason.layerNoLongerWritable": "common.sync_reason.layerNoLongerWritable",
    "storage.quarantine.reason.dialectNotSupported": "common.sync_reason.dialectNotSupported",
    "storage.quarantine.reason.rejectedByServer": "common.sync_reason.rejectedByServer",
    "storage.quarantine.reason.deletedOnServer": "common.sync_reason.deletedOnServer",
    "storage.status.profile": "common.profile",
    "storage.download.error": "common.error",
};
