/*!
 * @geoleaf-plugins/editor — German dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const lang_de: LangDict = {
    // Toolbar
    "editor.menu.draw": "Zeichnen",

    // Tool labels & hints
    "editor.tool.point.hint": "Klicken, um den Punkt zu setzen",
    "editor.tool.line.hint": "Beide Enden anklicken",
    "editor.tool.polyline.label": "Linienzug",
    "editor.tool.noTarget": "{tool}: keine Ebene akzeptiert diese Geometrie",
    "editor.tool.select.label": "Auswahl",
    "editor.tool.select.hint": "Zu bearbeitendes Objekt anklicken",
    "editor.tool.redo.label": "Wiederherstellen",

    // History — dynamic undo/redo tooltips ({op} = operation label below)
    "editor.history.undoOf": "Rückgängig: {op}",
    "editor.history.redoOf": "Wiederherstellen: {op}",
    "editor.history.op.create": "Erstellung",
    "editor.history.op.move": "Verschiebung",
    "editor.history.op.vertex-add": "Stützpunkt hinzufügen",
    "editor.history.op.vertex-del": "Stützpunkt löschen",
    "editor.history.op.delete": "Löschung",

    // Modal
    "editor.modal.title.create": "Objekt erstellen",
    "editor.modal.title.edit": "Objekt bearbeiten",
    "editor.modal.layer.dropdown": "Zielebene",
    "editor.modal.layer.placeholder": "Ebene auswählen…",
    "editor.modal.layer.noLayer": "(Keine Ebene verfügbar)",
    "editor.modal.layer.writeRefused":
        "Diese Ebene kann ihre Erfassungen nicht senden: Ihre Schreibadresse wird abgelehnt. Die Erfassung bleibt auf dem Gerät.",
    "editor.modal.btn.save": "Speichern",
    "editor.modal.btn.deleteConfirm": "Endgültig löschen",
    "editor.modal.delete.title": "Löschbestätigung",
    "editor.modal.delete.body":
        "Diese Aktion ist unwiderruflich. Möchten Sie dieses Objekt löschen?",
    "editor.modal.cancel.confirmDirty": "Möchten Sie die Eingabe wirklich verwerfen?",
    "editor.modal.cancel.discardBtn": "Eingabe verwerfen",

    // Form validation
    "editor.form.outOfRange": "Der Wert muss zwischen {min} und {max} liegen.",
    "editor.form.maxLengthExceeded": "Maximal {max} Zeichen erlaubt.",

    // Persistence toasts
    "editor.toast.saved": "Objekt gespeichert.",
    "editor.toast.deleted": "Objekt gelöscht.",

    // Sync / offline
    "editor.sync.queued": "Änderung offline in die Warteschlange gestellt.",
    "editor.sync.flushed": "Änderungen erfolgreich synchronisiert.",
    "editor.sync.unavailable": "Synchronisierung nicht verfügbar",
    "editor.sync.conflict.title": "Datenkonflikt",
    "editor.sync.conflict.body":
        "Dieses Objekt wurde seit Ihrem letzten Abruf anderweitig geändert. Was möchten Sie behalten?",
    "editor.sync.conflict.btn.keepLocal": "Meine Änderungen behalten",
    "editor.sync.conflict.btn.keepServer": "Serverversion behalten",
    "editor.sync.conflict.btn.merge": "Manuell zusammenführen",
    "editor.sync.conflict.merge.title": "Felder manuell zusammenführen",
    "editor.sync.conflict.merge.useLocal": "Lokal",
    "editor.sync.conflict.merge.useServer": "Server",
    "editor.sync.conflict.merge.apply": "Zusammenführung anwenden",
    "editor.sync.pending": "{n} Änderungen warten auf Synchronisierung",
    "editor.sync.pending_one": "{n} Änderung wartet auf Synchronisierung",
    "editor.sync.kind.save": "Erstellung",
    "editor.sync.kind.update": "Änderung",
    "editor.sync.kind.delete": "Löschung",
    "editor.sync.detail.title": "Ausstehende Vorgänge",
    "editor.sync.detail.empty": "Keine ausstehenden Vorgänge.",
    "editor.sync.detail.retry": "Jetzt erneut versuchen",
    "editor.sync.detail.state.inFlight": "Wird gesendet",
    "editor.sync.detail.state.failed": "Fehlgeschlagen, Wiederholung folgt",
    "editor.sync.detail.state.quarantined": "Zurückgestellt",
    "editor.sync.detail.quarantined.title": "Zurückgestellte Erfassungen",
    "editor.sync.detail.requeueAll": "Alle wiederholen",
    "editor.sync.detail.held": "Erfassung einer anderen Person, wartet auf deren erneute Anmeldung",
    "editor.sync.detail.discardHeld.confirm":
        "Diese Erfassung ist die Arbeit einer anderen Person: Sie geht verloren und wird nie gesendet.",
    "editor.sync.detail.discard": "Verwerfen",
    "editor.sync.detail.discard.confirm": "Diese Erfassung wird nie gesendet.",
    "editor.sync.detail.discard.yes": "Endgültig verwerfen",

    // Errors
    "editor.error.networkTimeout": "Netzwerk-Zeitüberschreitung.",
    "editor.error.editionNotPermitted": "Diese Ebene erlaubt diesen Vorgang nicht.",
    "editor.error.noWriteTarget":
        "Diese Ebene gibt keine Schreibadresse an: Es wurde nichts gesendet.",
    "editor.error.writeTargetRefused":
        "Die Anwendung lässt diese Schreibadresse nicht zu: Es wurde nichts gesendet.",
    "editor.error.operationNotSupported":
        "Der Server unterstützt diesen Vorgang nicht. Wenden Sie sich an Ihren Administrator.",
    "editor.error.server": "Serverfehler. Bitte versuchen Sie es erneut.",
    "editor.error.storageUnavailable":
        "Der Offline-Speicher ist nicht bereit: Es wurde nichts gespeichert. Ihre Eingabe bleibt im Formular; versuchen Sie es gleich noch einmal.",
    "editor.error.heldByAnotherSession":
        "Eine Eingabe zu diesem Objekt von einer anderen Person wartet auf deren erneute Anmeldung: Es wurde nichts gespeichert. Versuchen Sie es erneut, sobald sie gesendet wurde, oder verwerfen Sie sie in der Liste der ausstehenden Vorgänge.",
    "editor.error.permissionDenied": "Zugriff verweigert.",
    "editor.error.conflict": "Versionskonflikt erkannt.",
    "editor.error.minVertices": "Mindestanzahl an Stützpunkten erreicht.",
    "editor.error.noFeatureId":
        "Dieses Objekt hat keine Kennung: Es kann weder bearbeitet noch gelöscht werden.",

    // Aria / accessibility
    "editor.aria.closeModal": "Formular schließen",

    // Accessibility
    "editor.placement.prompt": "Tippen Sie auf die Karte, um den Punkt zu setzen",
    "editor.placement.markerNew": "Neuer Punkt (zum Anpassen ziehen)",
    "editor.placement.markerExisting": "Vorhandener Punkt (zum Anpassen ziehen)",
    "editor.placement.duplicateTitle": "Hier existiert bereits ein Objekt",
    "editor.placement.duplicateBody":
        "{title} ist {d} m von Ihrem Punkt entfernt. Was möchten Sie tun?",
    "editor.placement.duplicateEdit": "Vorhandenes bearbeiten",
    "editor.placement.duplicateCreate": "Trotzdem erstellen",
    "editor.placement.duplicateUnnamed": "Ein Objekt",
    "editor.placement.editUnavailable": "Das vorhandene Objekt konnte nicht geöffnet werden.",
    "editor.addform.unavailable": "Der Editor ist nicht bereit — bitte gleich erneut versuchen.",
    "editor.export.session": "Diese Sitzung exportieren",
    "editor.export.empty": "In dieser Sitzung wurde kein Objekt erstellt.",
    "editor.export.done": "{count} Objekte exportiert.",
    "editor.export.done_one": "{count} Objekt exportiert.",
    "editor.keyboard.geometry.title": "Geometrie des Objekts",
    "editor.keyboard.vertex": "Stützpunkt {index} von {count}",
    "editor.keyboard.vertexPrompt": "Neue Lage von Stützpunkt {index}",
    "editor.keyboard.moveFeature": "Objekt verschieben",
    "editor.keyboard.movePrompt": "Neue Lage der Objektmitte",
    "editor.keyboard.done": "Fertig",
    "editor.keyboard.noOpenFeature":
        "Öffnen Sie zuerst die Informationen des zu bearbeitenden Objekts.",

    // The entry kept across a reload
    "editor.draft.resume.confirm": "Eine unterbrochene Eingabe wurde gefunden. Eingabe fortsetzen?",
    "editor.draft.resume.accept": "Fortsetzen",
    "editor.draft.resume.decline": "Eingabe verwerfen",
    "editor.draft.resumed": "Eingabe fortgesetzt.",
    "editor.draft.resumedMissing": "Eingabe fortgesetzt. Erneut auszufüllen: {fields}.",
    "editor.draft.discarded.schema":
        "Die unterbrochene Eingabe wurde nicht fortgesetzt: Das Formular ihrer Ebene hat sich geändert.",
    "editor.draft.discarded.layer":
        "Die unterbrochene Eingabe wurde nicht fortgesetzt: Ihre Ebene kann nicht mehr bearbeitet werden.",
    "editor.draft.discarded.unreadable":
        "Die unterbrochene Eingabe wurde nicht fortgesetzt: Sie ist nicht lesbar.",
    "editor.tool.shape.hint": "Doppelklick oder Eingabe zum Beenden",
};

export default lang_de;
