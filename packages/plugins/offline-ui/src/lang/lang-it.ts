/*!
 * @geoleaf-plugins/offline-ui — Italian i18n dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { StorageLangDict } from "./lang-fr.js";

/** Storage plugin labels (IT). */
const langStorageIt: StorageLangDict = {
    // Toolbar + modal shell
    "storage.toolbar.button": "Cache offline",
    "storage.modal.tab.import": "Preparazione",
    "storage.modal.tab.export": "Dati inseriti",
    // Generic dialog buttons
    "storage.btn.confirm": "Conferma",
    // Confirmation dialogs
    "storage.confirm.sync.message": "Sincronizzare i POI in sospeso con il server?",
    "storage.confirm.clearPois.message": "Svuotare la cache locale delle entità già sincronizzate?",
    "storage.confirm.clearPois.detail":
        "Entità da eliminare dalla cache: {cached}. Acquisizioni in attesa CONSERVATE: {pending}. Le entità eliminate si riscaricano.",
    "storage.confirm.deleteCache.message":
        "Eliminare la cache offline di questo profilo? Anche i tasselli della mappa di base in cache, comuni a tutti i profili, vengono eliminati.",
    "storage.confirm.noLayer.message":
        "Nessun livello è selezionato: nessuno sarà disponibile offline. Scaricare comunque?",
    "storage.confirm.stopDownload.message": "Interrompere il download in corso?",
    // Notifications
    "storage.notif.export.success": "Esportazione JSON riuscita",
    "storage.notif.export.error": "Esportazione JSON non riuscita",
    "storage.notif.clipboard.success": "Copiato negli appunti",
    "storage.notif.sync.unavailable": "Modulo di sincronizzazione non disponibile",
    "storage.notif.sync.offline": "Nessuna connessione a Internet",
    "storage.notif.sync.empty": "Nessun POI da sincronizzare",
    "storage.notif.sync.done": "Sincronizzazione completata",
    "storage.notif.sync.synced": "sincronizzati",
    "storage.notif.sync.failed": "non riusciti",
    "storage.notif.sync.skipped": "ignorati",
    "storage.notif.sync.error": "Errore durante la sincronizzazione",
    "storage.notif.clearPois.success": "POI locali eliminati",
    "storage.notif.clearPois.error": "Eliminazione non riuscita",
    "storage.notif.disk.insufficient": "Spazio di archiviazione insufficiente",
    // Download zone (vector offline — S3)
    "storage.zone.title": "Area offline",
    "storage.zone.useCurrentView": "Usa la vista attuale",
    "storage.zone.useProfileArea": "Area del profilo",
    "storage.zone.useRouteCorridor": "Corridoio del percorso",
    "storage.zone.corridorSummary": "Corridoio: {0}",
    "storage.zone.corridor.no-engine": "Il motore offline non è disponibile.",
    "storage.zone.corridor.no-route": "Nessun percorso preparato.",
    "storage.zone.corridor.degenerate-line": "Il percorso salvato è troppo breve per un corridoio.",
    "storage.zone.corridor.over-quota":
        "Troppo grande per lo spazio rimanente. Riduci uno dei due:",
    "storage.zone.lever.zoom": "zoom",
    "storage.zone.lever.buffer": "buffer (m)",
    "storage.zone.zoomCeiling": "Zoom massimo",
    "storage.zone.note": "Più alto = più nitido ma più pesante.",
    "storage.zone.noZone": "Nessuna area selezionata.",
    "storage.zone.summary": "Area: {0}",
    "storage.zone.skippedZooms": "zoom {0} omessi (troppe tessere)",
    "storage.zone.capped": "totale limitato",
    "storage.notif.download.skippedZooms": "{0} livelli di zoom omessi (troppe tessere)",
    "storage.notif.download.skippedZooms_one": "{0} livello di zoom omesso (troppe tessere)",
    "storage.zone.estimate": "Stima: {0}",
    "storage.zone.noOfflineBasemap":
        "Nessuna mappa di base offline in questo profilo: nessuna tessera verrà preparata per questa zona",
    "storage.zone.keepable":
        "Questi sfondi possono essere conservati: {0}. Visualizzarne uno prima di partire.",
    "storage.zone.keepable_one":
        "Solo lo sfondo «{0}» può essere conservato: visualizzarlo prima di partire.",
    "storage.zone.tiles": "tessere",
    "storage.zone.zoomRange": "Zoom {0}-{1}",
    // Layer selection table (S7)
    "storage.layers.selectAll": "Seleziona tutto / deseleziona",
    "storage.layers.col.name": "Nome",
    "storage.layers.col.geometry": "Geometria",
    "storage.layers.col.style": "Stile",
    "storage.layers.col.size": "Dimensione",
    "storage.layers.col.cache": "Cache",
    "storage.layers.loadError": "Errore durante il caricamento dei livelli",
    "storage.layers.profileCacheOff": "Questa mappa non conserva i dati sul dispositivo",
    "storage.layers.tileCacheOff":
        "Questa mappa non conserva gli sfondi sul dispositivo: senza rete si vedono solo i dati",
    "storage.layers.originRefused.undeclared":
        "Origine non dichiarata per la preparazione offline: {0}",
    "storage.layers.originRefused.notPrefetchable":
        "Origine dichiarata senza preparazione offline: {0}",
    "storage.layers.originRefused.unparsable": "Indirizzo della mappa di base illeggibile: {0}",
    "storage.layers.originRefusedCell": "Origine non preparabile",
    "storage.layers.cached": "In cache",
    "storage.layers.notCached": "Non scaricato",
    "storage.quota.refused": "Rifiutata dal browser",
    "storage.quota.unknown": "Sconosciuto",
    "storage.layers.tilesCached": "Tasselli in cache",
    "storage.layers.tilesNotCached": "Tasselli non scaricati",
    "storage.layers.tileCacheDisabled":
        "Nessuno sfondo di questa mappa può essere conservato: senza rete si vedono solo i dati",
    "storage.layers.notAvailableOffline": "Non disponibile offline",
    "storage.layers.onlineOnly": "Solo online",
    "storage.layers.noCacheConfig": "Non previsto offline",
    "storage.layers.raster": "Raster",
    "storage.geometry.collection": "Collezione",
    // Download-size warning banner (S7)
    "storage.warn.insufficient": "ERRORE: spazio insufficiente",
    "storage.warn.required": "Richiesto",
    "storage.warn.missing": "Mancante",
    "storage.warn.critical": "AVVERTENZA:",
    "storage.warn.attention": "ATTENZIONE:",
    "storage.warn.largeDownload": "download voluminoso",
    "storage.warn.significantDownload": "download importante",
    "storage.warn.wifiStrong":
        "WiFi FORTEMENTE consigliato. Una connessione 4G/5G può interrompersi.",
    "storage.warn.wifiAdvised": "WiFi consigliato per evitare interruzioni.",
    "storage.warn.btn.blocked": "Spazio di archiviazione insufficiente",
    "storage.warn.btn.ready": "Scarica il profilo per l'uso offline",
    // Download / clear (S7)
    "storage.download.inProgress": "Download in corso...",
    "storage.download.pullProgress": "Recupero di «{0}»: {1} / {2} entità",
    "storage.download.pullProgress_one": "Recupero di «{0}»: {1} / 1 entità",
    "storage.download.btn": "Scarica profilo",
    "storage.download.resources": "risorse",
    "storage.download.done": "risorse scaricate",
    "storage.download.clearing": "Cancellazione...",
    "storage.download.deleting": "Eliminazione in corso...",
    "storage.download.clearBtn": "Svuota cache",
    "storage.download.err.tooLarge":
        "Configurazione troppo grande (errore di memoria). Riduci cacheMaxZoom o offlineBounds in profile.json",
    "storage.download.err.outOfMemory":
        "Memoria insufficiente. Riduci la dimensione del download o chiudi altre schede.",
    "storage.notif.offline.unavailable": "Archiviazione offline non disponibile",
    "storage.notif.noProfile": "Nessun profilo attivo",
    "storage.notif.download.success": "Profilo scaricato",
    "storage.notif.download.upToDate": "Zona già aggiornata",
    "storage.notif.download.partial":
        "Profilo scaricato, tranne {0} origini non dichiarate per la preparazione",
    "storage.notif.download.partial_one":
        "Profilo scaricato, tranne {0} origine non dichiarata per la preparazione",
    "storage.notif.download.error": "Errore di download",
    "storage.notif.clear.success": "Cache svuotata",
    "storage.notif.clear.error": "Errore di cancellazione",
    "storage.notif.resourcesDeleted": "risorse eliminate",
    // ENGINE signal made visible — the quota is an ERROR (a write was REFUSED).
    // Budget eviction is announced by the core, under its own key.
    "storage.notif.quotaExceeded": "Spazio esaurito: l'ultimo elemento non è stato salvato",
    // POI sync section (S7)
    "storage.sync.title": "DATI INSERITI",
    "storage.sync.toggle": "Attiva/disattiva sincronizzazione",
    "storage.sync.loading": "Caricamento...",
    "storage.sync.btn": "Sincronizza con il server",
    "storage.sync.btn.running": "Sincronizzazione in corso...",
    "storage.sync.unavailable": "Modulo di sincronizzazione non disponibile",
    "storage.sync.upToDate": "Nessuna modifica in sospeso",
    "storage.sync.pending.title": "Operazioni in sospeso:",
    "storage.sync.pending.add": "POI da aggiungere",
    "storage.sync.pending.update": "POI da modificare",
    "storage.sync.pending.delete": "POI da eliminare",
    "storage.sync.warn.intro": "Invio al server:",
    "storage.sync.warn.outro": "I dati locali hanno priorità e sovrascriveranno il server.",
    "storage.sync.loadError": "Errore di caricamento",
    "storage.quarantine.title": "Acquisizioni messe da parte",
    "storage.quarantine.requeue": "Riprova",
    "storage.quarantine.discard": "Abbandona",
    "storage.quarantine.discard.confirm":
        "{0} acquisizioni non saranno mai inviate. L'operazione è definitiva.",
    "storage.quarantine.discard.confirm_one":
        "{0} acquisizione non sarà mai inviata. L'operazione è definitiva.",
    "storage.quarantine.heldForOwner": "di un'altra persona, in attesa che acceda di nuovo",
    "storage.quarantine.discardHeld.confirm":
        "{0} acquisizioni di un'altra persona andranno perse e non saranno mai inviate. L'operazione è definitiva.",
    "storage.quarantine.discardHeld.confirm_one":
        "{0} acquisizione di un'altra persona andrà persa e non sarà mai inviata. L'operazione è definitiva.",
    "storage.quarantine.discard.yes": "Abbandona definitivamente",
    "storage.quarantine.requeued": "{0} acquisizioni rimesse in coda",
    "storage.quarantine.requeued_one": "{0} acquisizione rimessa in coda",
    "storage.quarantine.notRequeued": "{0} acquisizioni restano da parte: la causa persiste",
    "storage.quarantine.notRequeued_one": "{0} acquisizione resta da parte: la causa persiste",
    "storage.quarantine.discarded": "{0} acquisizioni abbandonate",
    "storage.quarantine.discarded_one": "{0} acquisizione abbandonata",
    "storage.quarantine.notDiscarded": "{0} acquisizioni non sono state abbandonate",
    "storage.quarantine.notDiscarded_one": "{0} acquisizione non è stata abbandonata",
    "storage.quarantine.failed": "Il nuovo tentativo non è riuscito",
    "storage.log.export": "Esporta il registro",
    "storage.log.hint": "Il registro recente dell'applicazione, da allegare a una segnalazione.",
    "storage.log.exported": "Registro esportato",
    "storage.log.exportFailed": "Impossibile esportare il registro",
    "storage.log.unavailable": "Questa versione non tiene un registro esportabile",
    "storage.status.title": "STATO",
    "storage.status.state": "Stato",
    "storage.config.title": "CONFIG",
    "storage.download.stop": "Interrompi",
    "storage.download.stopping": "Interruzione...",
    "storage.download.stopped": "Download interrotto",
    "storage.export.title": "Esporta le acquisizioni locali",
    "storage.export.hint": "Esporta in un file JSON i POI aggiunti localmente.",
    "storage.export.pending": "Registrazioni conservate su questo dispositivo",
    "storage.export.empty": "Nessuna registrazione locale da esportare",
    "storage.export.unread":
        "Impossibile leggere le registrazioni in attesa: il loro numero non è noto.",
    "storage.export.json": "Scarica come JSON",
    "storage.export.copy": "Copia negli appunti",
    "storage.update.message": "È pronta una nuova versione.",
    "storage.update.reload": "Ricarica",
    "storage.preflight.title": "Posso partire?",
    "storage.preflight.verdict.ready": "Pronto a partire",
    "storage.preflight.verdict.degraded": "Puoi partire — vedi sotto",
    "storage.preflight.verdict.notReady": "Non pronto: mancano dati sul dispositivo",
    "storage.preflight.persistence.persistent": "Archiviazione persistente concessa dal browser",
    "storage.preflight.persistence.bestEffort":
        "Il browser conserva questi dati, ma può cancellarli se manca spazio o dopo una lunga assenza",
    "storage.preflight.persistence.refused":
        "Il browser rifiuta l'archiviazione: nulla può essere conservato su questo dispositivo",
    "storage.preflight.persistence.unsupported": "Persistenza dell'archiviazione sconosciuta",
    "storage.simple.selection": "Livelli da preparare: {0} su {1}",
    "storage.simple.prepareAll": "Prepararli tutti",
    "storage.download.loadingList": "Caricamento dell'elenco…",
    "storage.simple.ready": "Zona pronta offline, aggiornata: {0}",
    "storage.simple.readyNoTime": "Zona pronta offline",
    "storage.simple.none": "Nessuna zona preparata",
    "storage.preflight.layer.declaredNeverPulled": "mai scaricato",
    "storage.preflight.layer.pullFailed": "scaricamento non riuscito",
    "storage.preflight.layer.pulledPartial": "scaricamento incompleto",
    "storage.preflight.layer.pulledStale": "dati non aggiornati",
    "storage.preflight.layer.pulled": "sul dispositivo",
    "storage.preflight.tiles.skipped": "Livelli di zoom non preparati: {0}",
    "storage.preflight.tiles.capped": "Preparazione interrotta al limite di tasselli",
    "storage.preflight.failed": "{0} risorse non scaricate",
    "storage.preflight.failed_one": "{0} risorsa non scaricata",
    "storage.preflight.notPrepared":
        "Profilo mai preparato su questo dispositivo: l'applicazione non si avvierà offline",
    "storage.preflight.session.valid": "Sessione di scrittura valida fino al {0}",
    "storage.preflight.session.validNoExpiry": "Sessione di scrittura aperta",
    "storage.preflight.session.expired":
        "Sessione di scrittura scaduta: le acquisizioni attenderanno il suo rinnovo",
    "storage.preflight.session.absent":
        "Nessuna sessione di scrittura: le acquisizioni attenderanno un accesso",
};

export default langStorageIt;
