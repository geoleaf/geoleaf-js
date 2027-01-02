/*!
 * @geoleaf-plugins/editor — Italian dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const lang_it: LangDict = {
    // Toolbar
    "editor.menu.draw": "Disegna",

    // Tool labels & hints
    "editor.tool.point.hint": "Clicca per posizionare il punto",
    "editor.tool.line.hint": "Clicca i due estremi",
    "editor.tool.polyline.label": "Polilinea",
    "editor.tool.noTarget": "{tool}: nessun livello accetta questa geometria",
    "editor.tool.select.label": "Selezione",
    "editor.tool.select.hint": "Clicca l'entità da modificare",
    "editor.tool.redo.label": "Ripristina",

    // History — dynamic undo/redo tooltips ({op} = operation label below)
    "editor.history.undoOf": "Annulla: {op}",
    "editor.history.redoOf": "Ripristina: {op}",
    "editor.history.op.create": "creazione",
    "editor.history.op.move": "spostamento",
    "editor.history.op.vertex-add": "aggiunta di vertice",
    "editor.history.op.vertex-del": "eliminazione di vertice",
    "editor.history.op.delete": "eliminazione",

    // Modal
    "editor.modal.title.create": "Crea un'entità",
    "editor.modal.title.edit": "Modifica l'entità",
    "editor.modal.layer.dropdown": "Livello di destinazione",
    "editor.modal.layer.placeholder": "Seleziona un livello…",
    "editor.modal.layer.noLayer": "(Nessun livello disponibile)",
    "editor.modal.layer.writeRefused":
        "Questo livello non può inviare i suoi inserimenti: il suo indirizzo di scrittura è rifiutato. L'inserimento resterà sul dispositivo.",
    "editor.modal.btn.save": "Salva",
    "editor.modal.btn.deleteConfirm": "Elimina definitivamente",
    "editor.modal.delete.title": "Conferma di eliminazione",
    "editor.modal.delete.body": "Questa azione è irreversibile. Vuoi eliminare questa entità?",
    "editor.modal.cancel.confirmDirty": "Sei sicuro di voler annullare i dati inseriti?",
    "editor.modal.cancel.discardBtn": "Annulla i dati",

    // Form validation
    "editor.form.outOfRange": "Il valore deve essere compreso tra {min} e {max}.",
    "editor.form.maxLengthExceeded": "Massimo {max} caratteri consentiti.",

    // Persistence toasts
    "editor.toast.saved": "Entità salvata.",
    "editor.toast.deleted": "Entità eliminata.",

    // Sync / offline
    "editor.sync.queued": "Modifica messa in coda offline.",
    "editor.sync.flushed": "Modifiche sincronizzate con successo.",
    "editor.sync.unavailable": "Sincronizzazione non disponibile",
    "editor.sync.conflict.title": "Conflitto di dati",
    "editor.sync.conflict.body":
        "Questa entità è stata modificata altrove dalla tua ultima lettura. Cosa vuoi conservare?",
    "editor.sync.conflict.btn.keepLocal": "Conserva le mie modifiche",
    "editor.sync.conflict.btn.keepServer": "Conserva la versione del server",
    "editor.sync.conflict.btn.merge": "Unisci manualmente",
    "editor.sync.conflict.merge.title": "Unione manuale dei campi",
    "editor.sync.conflict.merge.useLocal": "Locale",
    "editor.sync.conflict.merge.useServer": "Server",
    "editor.sync.conflict.merge.apply": "Applica l'unione",
    "editor.sync.pending": "{n} modifiche in attesa di sincronizzazione",
    "editor.sync.pending_one": "{n} modifica in attesa di sincronizzazione",
    "editor.sync.kind.save": "Creazione",
    "editor.sync.kind.update": "Modifica",
    "editor.sync.kind.delete": "Eliminazione",
    "editor.sync.detail.title": "Operazioni in attesa",
    "editor.sync.detail.empty": "Nessuna operazione in attesa.",
    "editor.sync.detail.retry": "Riprova ora",
    "editor.sync.detail.state.inFlight": "In invio",
    "editor.sync.detail.state.failed": "Non riuscito, sarà ritentato",
    "editor.sync.detail.state.quarantined": "Messa da parte",
    "editor.sync.detail.quarantined.title": "Acquisizioni messe da parte",
    "editor.sync.detail.requeueAll": "Riprova tutto",
    "editor.sync.detail.held": "Acquisizione di un'altra persona, in attesa che acceda di nuovo",
    "editor.sync.detail.discardHeld.confirm":
        "Questa acquisizione è il lavoro di un'altra persona: andrà perso e non sarà mai inviato.",
    "editor.sync.detail.discard": "Abbandona",
    "editor.sync.detail.discard.confirm": "Questa acquisizione non sarà mai inviata.",
    "editor.sync.detail.discard.yes": "Abbandona definitivamente",

    // Errors
    "editor.error.networkTimeout": "Timeout di rete superato.",
    "editor.error.editionNotPermitted": "Questo livello non consente questa operazione.",
    "editor.error.noWriteTarget":
        "Questo livello non dichiara alcun indirizzo di scrittura: non è stato inviato nulla.",
    "editor.error.writeTargetRefused":
        "L'applicazione non autorizza questo indirizzo di scrittura: non è stato inviato nulla.",
    "editor.error.operationNotSupported":
        "Il server non supporta questa operazione. Contatta l'amministratore.",
    "editor.error.server": "Errore del server. Riprova.",
    "editor.error.storageUnavailable":
        "L'archiviazione offline non è pronta: non è stato salvato nulla. I dati inseriti restano nel modulo; riprova tra un istante.",
    "editor.error.heldByAnotherSession":
        "Una modifica di questo oggetto fatta da un'altra persona attende che questa acceda di nuovo: non è stato salvato nulla. Riprova una volta inviata, oppure abbandonala dall'elenco delle operazioni in attesa.",
    "editor.error.permissionDenied": "Autorizzazione negata.",
    "editor.error.conflict": "Conflitto di versione rilevato.",
    "editor.error.minVertices": "Numero minimo di vertici raggiunto.",
    "editor.error.noFeatureId":
        "Questa entità non ha un identificatore: non può essere né modificata né eliminata.",

    // Aria / accessibility
    "editor.aria.closeModal": "Chiudi il modulo",

    // Accessibility
    "editor.placement.prompt": "Tocca la mappa per posizionare il punto",
    "editor.placement.markerNew": "Nuovo punto (trascina per regolare)",
    "editor.placement.markerExisting": "Punto esistente (trascina per regolare)",
    "editor.placement.duplicateTitle": "Qui esiste già un'entità",
    "editor.placement.duplicateBody": "{title} si trova a {d} m dal tuo punto. Cosa vuoi fare?",
    "editor.placement.duplicateEdit": "Modifica l'esistente",
    "editor.placement.duplicateCreate": "Crea comunque",
    "editor.placement.duplicateUnnamed": "Un'entità",
    "editor.placement.editUnavailable": "Impossibile aprire l'entità esistente.",
    // The "add a POI" flow, moved down from the core with the button it serves.
    "editor.addform.unavailable": "L'editor non è pronto — riprova tra un istante.",
    "editor.export.session": "Esporta questa sessione",
    "editor.export.empty": "Nessuna entità creata in questa sessione.",
    "editor.export.done": "{count} entità esportate.",
    "editor.export.done_one": "{count} entità esportata.",
    "editor.keyboard.geometry.title": "Geometria dell'entità",
    "editor.keyboard.vertex": "Vertice {index} di {count}",
    "editor.keyboard.vertexPrompt": "Nuova posizione del vertice {index}",
    "editor.keyboard.moveFeature": "Sposta l'entità",
    "editor.keyboard.movePrompt": "Nuova posizione del centro dell'entità",
    "editor.keyboard.done": "Fine",
    "editor.keyboard.noOpenFeature": "Aprire prima la scheda dell'entità da modificare.",

    // The entry kept across a reload
    "editor.draft.resume.confirm":
        "È stato trovato un inserimento interrotto. Riprendere l'inserimento?",
    "editor.draft.resume.accept": "Riprendi",
    "editor.draft.resume.decline": "Scarta l'inserimento",
    "editor.draft.resumed": "Inserimento ripreso.",
    "editor.draft.resumedMissing": "Inserimento ripreso. Da reinserire: {fields}.",
    "editor.draft.discarded.schema":
        "L'inserimento interrotto non è stato ripreso: il modulo del suo livello è cambiato.",
    "editor.draft.discarded.layer":
        "L'inserimento interrotto non è stato ripreso: il suo livello non è più modificabile.",
    "editor.draft.discarded.unreadable":
        "L'inserimento interrotto non è stato ripreso: non è leggibile.",
    "editor.tool.shape.hint": "Doppio clic o Invio per finire",
};

export default lang_it;
