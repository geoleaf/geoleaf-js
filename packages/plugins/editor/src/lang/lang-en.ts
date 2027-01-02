/*!
 * @geoleaf-plugins/editor — English dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const lang_en: LangDict = {
    // Toolbar
    "editor.menu.draw": "Draw",

    // Tool labels & hints
    "editor.tool.point.hint": "Click to place the point",
    "editor.tool.line.hint": "Click both ends",
    "editor.tool.polyline.label": "Polyline",
    "editor.tool.noTarget": "{tool}: no layer accepts this geometry",
    "editor.tool.select.label": "Select",
    "editor.tool.select.hint": "Click the feature to edit",
    "editor.tool.redo.label": "Redo",

    // History — dynamic undo/redo tooltips ({op} = operation label below)
    "editor.history.undoOf": "Undo: {op}",
    "editor.history.redoOf": "Redo: {op}",
    "editor.history.op.create": "create",
    "editor.history.op.move": "move",
    "editor.history.op.vertex-add": "add vertex",
    "editor.history.op.vertex-del": "delete vertex",
    "editor.history.op.delete": "delete",

    // Modal
    "editor.modal.title.create": "Create feature",
    "editor.modal.title.edit": "Edit feature",
    "editor.modal.layer.dropdown": "Target layer",
    "editor.modal.layer.placeholder": "Select a layer…",
    "editor.modal.layer.noLayer": "(No editable layer)",
    "editor.modal.layer.writeRefused":
        "This layer cannot send its captures: its write address is refused. The capture will be kept on the device.",
    "editor.modal.btn.save": "Save",
    // 5.2 — read by the shared lib (`responsive-modal.ts`) on the delete button that
    // `editor` itself arms, yet only `addpoi` declared it. See lang-fr.ts for the full note.
    "editor.modal.btn.deleteConfirm": "Delete permanently",
    "editor.modal.delete.title": "Confirm deletion",
    "editor.modal.delete.body": "This action cannot be undone. Delete this feature?",
    "editor.modal.cancel.confirmDirty": "Are you sure you want to discard your input?",
    "editor.modal.cancel.discardBtn": "Discard input",

    // Form validation
    "editor.form.outOfRange": "Value must be between {min} and {max}.",
    "editor.form.maxLengthExceeded": "Maximum {max} characters allowed.",

    // Persistence toasts
    "editor.toast.saved": "Feature saved.",
    "editor.toast.deleted": "Feature deleted.",

    // Sync / offline
    "editor.sync.queued": "Change queued for offline sync.",
    "editor.sync.flushed": "Changes synced successfully.",
    "editor.sync.unavailable": "Synchronisation unavailable",
    "editor.sync.conflict.title": "Data conflict",
    "editor.sync.conflict.body":
        "This feature was changed elsewhere since you loaded it. Which version do you want to keep?",
    "editor.sync.conflict.btn.keepLocal": "Keep my changes",
    "editor.sync.conflict.btn.keepServer": "Keep server version",
    "editor.sync.conflict.btn.merge": "Merge manually",
    "editor.sync.conflict.merge.title": "Merge fields manually",
    "editor.sync.conflict.merge.useLocal": "Local",
    "editor.sync.conflict.merge.useServer": "Server",
    "editor.sync.conflict.merge.apply": "Apply merge",
    "editor.sync.pending": "{n} changes waiting to sync",
    "editor.sync.pending_one": "{n} change waiting to sync",
    "editor.sync.kind.save": "Create",
    "editor.sync.kind.update": "Update",
    "editor.sync.kind.delete": "Delete",
    "editor.sync.detail.title": "Pending operations",
    "editor.sync.detail.empty": "No pending operations.",
    "editor.sync.detail.retry": "Retry now",
    "editor.sync.detail.state.inFlight": "Sending",
    "editor.sync.detail.state.failed": "Failed, will retry",
    "editor.sync.detail.state.quarantined": "Set aside",
    "editor.sync.detail.quarantined.title": "Captures set aside",
    "editor.sync.detail.requeueAll": "Retry all",
    "editor.sync.detail.held": "Another person's entry, waiting for them to sign in again",
    "editor.sync.detail.discardHeld.confirm":
        "This entry is another person's work: it will be lost, never sent.",
    "editor.sync.detail.discard": "Discard",
    "editor.sync.detail.discard.confirm": "This capture will never be sent.",
    "editor.sync.detail.discard.yes": "Discard permanently",

    // Errors
    "editor.error.networkTimeout": "Network request timed out.",
    "editor.error.editionNotPermitted": "This layer does not allow this operation.",
    "editor.error.noWriteTarget": "This layer declares no write address: nothing was sent.",
    "editor.error.writeTargetRefused":
        "The application does not allow this write address: nothing was sent.",
    "editor.error.operationNotSupported":
        "The server does not support this operation. Contact your administrator.",
    "editor.error.server": "Server error. Please try again.",
    "editor.error.storageUnavailable":
        "Offline storage is not ready: nothing was saved. Your entry is still in the form; try again in a moment.",
    "editor.error.heldByAnotherSession":
        "Another person's entry on this object is waiting for them to sign in again: nothing was saved. Try again once it has been sent, or discard it from the list of pending operations.",
    "editor.error.permissionDenied": "Permission denied.",
    "editor.error.conflict": "Version conflict detected.",
    "editor.error.minVertices": "Minimum vertex count reached.",
    "editor.error.noFeatureId":
        "This feature has no identifier: it can be neither edited nor deleted.",

    // Aria / accessibility
    "editor.aria.closeModal": "Close form",

    // Accessibility
    "editor.placement.prompt": "Tap the map to place the point",
    "editor.placement.markerNew": "New point (drag to adjust)",
    "editor.placement.markerExisting": "Existing point (drag to adjust)",
    "editor.placement.duplicateTitle": "A feature already exists here",
    "editor.placement.duplicateBody": "{title} is {d} m from your point. What do you want to do?",
    "editor.placement.duplicateEdit": "Edit the existing one",
    "editor.placement.duplicateCreate": "Create anyway",
    "editor.placement.duplicateUnnamed": "A feature",
    "editor.placement.editUnavailable": "Could not open the existing feature.",
    // 5.1-f — the "add a POI" flow, moved down from the core with the button it serves.
    "editor.addform.unavailable": "The editor is not ready — try again in a moment.",
    "editor.export.session": "Export this session",
    "editor.export.empty": "No feature created in this session.",
    "editor.export.done": "{count} features exported.",
    "editor.export.done_one": "{count} feature exported.",
    "editor.keyboard.geometry.title": "Entity geometry",
    "editor.keyboard.vertex": "Vertex {index} of {count}",
    "editor.keyboard.vertexPrompt": "New place of vertex {index}",
    "editor.keyboard.moveFeature": "Move the entity",
    "editor.keyboard.movePrompt": "New place of the entity's centre",
    "editor.keyboard.done": "Done",
    "editor.keyboard.noOpenFeature": "First open the information of the entity to edit.",

    // The entry kept across a reload
    "editor.draft.resume.confirm": "An interrupted entry was found. Resume your entry?",
    "editor.draft.resume.accept": "Resume",
    "editor.draft.resume.decline": "Discard the entry",
    "editor.draft.resumed": "Entry resumed.",
    "editor.draft.resumedMissing": "Entry resumed. To fill in again: {fields}.",
    "editor.draft.discarded.schema":
        "The interrupted entry was not resumed: the form of its layer has changed.",
    "editor.draft.discarded.layer":
        "The interrupted entry was not resumed: its layer can no longer be edited.",
    "editor.draft.discarded.unreadable":
        "The interrupted entry was not resumed: it cannot be read.",
    "editor.tool.shape.hint": "Double-click or Enter to finish",
};

export default lang_en;
