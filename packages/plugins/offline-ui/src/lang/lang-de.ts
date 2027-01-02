/*!
 * @geoleaf-plugins/offline-ui — German i18n dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { StorageLangDict } from "./lang-fr.js";

/** Storage plugin labels (DE). */
const langStorageDe: StorageLangDict = {
    // Toolbar + modal shell
    "storage.toolbar.button": "Offline-Cache",
    "storage.modal.tab.import": "Vorbereitung",
    "storage.modal.tab.export": "Erfasste Daten",
    // Generic dialog buttons
    "storage.btn.confirm": "Bestätigen",
    // Confirmation dialogs
    "storage.confirm.sync.message": "Ausstehende POIs mit dem Server synchronisieren?",
    "storage.confirm.clearPois.message": "Lokalen Cache bereits synchronisierter Objekte leeren?",
    "storage.confirm.clearPois.detail":
        "Aus dem Cache zu löschen: {cached}. Ausstehende Erfassungen, die BLEIBEN: {pending}. Gelöschte Objekte können erneut geladen werden.",
    "storage.confirm.deleteCache.message":
        "Offline-Cache dieses Profils löschen? Die Kartenkacheln im Cache, die sich alle Profile teilen, werden ebenfalls gelöscht.",
    "storage.confirm.noLayer.message":
        "Keine Ebene ist ausgewählt: Offline wird keine verfügbar sein. Trotzdem herunterladen?",
    "storage.confirm.stopDownload.message": "Laufenden Download abbrechen?",
    // Notifications
    "storage.notif.export.success": "JSON-Export erfolgreich",
    "storage.notif.export.error": "JSON-Export fehlgeschlagen",
    "storage.notif.clipboard.success": "In die Zwischenablage kopiert",
    "storage.notif.sync.unavailable": "Synchronisierungsmodul nicht verfügbar",
    "storage.notif.sync.offline": "Keine Internetverbindung",
    "storage.notif.sync.empty": "Keine POIs zum Synchronisieren",
    "storage.notif.sync.done": "Synchronisierung abgeschlossen",
    "storage.notif.sync.synced": "synchronisiert",
    "storage.notif.sync.failed": "fehlgeschlagen",
    "storage.notif.sync.skipped": "übersprungen",
    "storage.notif.sync.error": "Fehler bei der Synchronisierung",
    "storage.notif.clearPois.success": "Lokale POIs gelöscht",
    "storage.notif.clearPois.error": "Löschen fehlgeschlagen",
    "storage.notif.disk.insufficient": "Unzureichender Speicherplatz",
    // Download zone (vector offline — S3)
    "storage.zone.title": "Offline-Bereich",
    "storage.zone.useCurrentView": "Aktuelle Ansicht verwenden",
    "storage.zone.useProfileArea": "Profilbereich",
    "storage.zone.useRouteCorridor": "Routenkorridor",
    "storage.zone.corridorSummary": "Korridor: {0}",
    "storage.zone.corridor.no-engine": "Die Offline-Engine ist nicht verfügbar.",
    "storage.zone.corridor.no-route": "Es wurde keine Route vorbereitet.",
    "storage.zone.corridor.degenerate-line":
        "Die gespeicherte Route ist zu kurz für einen Korridor.",
    "storage.zone.corridor.over-quota":
        "Zu groß für den verbleibenden Speicher. Senken Sie eines von beiden:",
    "storage.zone.lever.zoom": "Zoom",
    "storage.zone.lever.buffer": "Puffer (m)",
    "storage.zone.zoomCeiling": "Maximaler Zoom",
    "storage.zone.note": "Höher = schärfer, aber größer.",
    "storage.zone.noZone": "Kein Bereich ausgewählt.",
    "storage.zone.summary": "Bereich: {0}",
    "storage.zone.skippedZooms": "Zoomstufen {0} ausgelassen (zu viele Kacheln)",
    "storage.zone.capped": "Gesamtzahl begrenzt",
    "storage.notif.download.skippedZooms": "{0} Zoomstufen ausgelassen (zu viele Kacheln)",
    "storage.notif.download.skippedZooms_one": "{0} Zoomstufe ausgelassen (zu viele Kacheln)",
    "storage.zone.estimate": "Schätzung: {0}",
    "storage.zone.noOfflineBasemap":
        "Keine Offline-Basiskarte in diesem Profil: für diese Zone werden keine Kacheln vorbereitet",
    "storage.zone.keepable":
        "Diese Hintergründe können gespeichert werden: {0}. Zeigen Sie einen davon an, bevor Sie losgehen.",
    "storage.zone.keepable_one":
        "Nur der Hintergrund „{0}“ kann gespeichert werden: Zeigen Sie ihn an, bevor Sie losgehen.",
    "storage.zone.tiles": "Kacheln",
    "storage.zone.zoomRange": "Zoom {0}-{1}",
    // Layer selection table (S7)
    "storage.layers.selectAll": "Alle aus-/abwählen",
    "storage.layers.col.name": "Name",
    "storage.layers.col.geometry": "Geometrie",
    "storage.layers.col.style": "Stil",
    "storage.layers.col.size": "Größe",
    "storage.layers.col.cache": "Cache",
    "storage.layers.loadError": "Fehler beim Laden der Ebenen",
    "storage.layers.profileCacheOff": "Diese Karte speichert ihre Daten nicht auf dem Gerät",
    "storage.layers.tileCacheOff":
        "Diese Karte speichert ihre Hintergründe nicht auf dem Gerät: Ohne Netz werden nur die Daten angezeigt",
    "storage.layers.originRefused.undeclared":
        "Ursprung nicht für die Offline-Vorbereitung deklariert: {0}",
    "storage.layers.originRefused.notPrefetchable":
        "Ursprung ohne Offline-Vorbereitung deklariert: {0}",
    "storage.layers.originRefused.unparsable": "Adresse der Grundkarte nicht lesbar: {0}",
    "storage.layers.originRefusedCell": "Ursprung nicht vorbereitbar",
    "storage.layers.cached": "Im Cache",
    "storage.layers.notCached": "Nicht heruntergeladen",
    "storage.quota.refused": "Vom Browser verweigert",
    "storage.quota.unknown": "Unbekannt",
    "storage.layers.tilesCached": "Kacheln im Cache",
    "storage.layers.tilesNotCached": "Kacheln nicht heruntergeladen",
    "storage.layers.tileCacheDisabled":
        "Kein Hintergrund dieser Karte kann gespeichert werden: Ohne Netz werden nur die Daten angezeigt",
    "storage.layers.notAvailableOffline": "Offline nicht verfügbar",
    "storage.layers.onlineOnly": "Nur online",
    "storage.layers.noCacheConfig": "Nicht für den Offline-Betrieb vorgesehen",
    "storage.layers.raster": "Raster",
    "storage.geometry.collection": "Sammlung",
    // Download-size warning banner (S7)
    "storage.warn.insufficient": "FEHLER: Nicht genügend Speicher",
    "storage.warn.required": "Erforderlich",
    "storage.warn.missing": "Fehlend",
    "storage.warn.critical": "WARNUNG:",
    "storage.warn.attention": "ACHTUNG:",
    "storage.warn.largeDownload": "großer Download",
    "storage.warn.significantDownload": "umfangreicher Download",
    "storage.warn.wifiStrong":
        "WLAN DRINGEND empfohlen. Eine 4G/5G-Verbindung kann unterbrochen werden.",
    "storage.warn.wifiAdvised": "WLAN empfohlen, um Unterbrechungen zu vermeiden.",
    "storage.warn.btn.blocked": "Nicht genügend Speicherplatz",
    "storage.warn.btn.ready": "Profil für die Offline-Nutzung herunterladen",
    // Download / clear (S7)
    "storage.download.inProgress": "Wird heruntergeladen...",
    "storage.download.pullProgress": "Abruf von \u201e{0}\u201c: {1} / {2} Objekte",
    "storage.download.pullProgress_one": "Abruf von „{0}“: {1} / 1 Objekt",
    "storage.download.btn": "Profil herunterladen",
    "storage.download.resources": "Ressourcen",
    "storage.download.done": "Ressourcen heruntergeladen",
    "storage.download.clearing": "Wird gelöscht...",
    "storage.download.deleting": "Löschen läuft...",
    "storage.download.clearBtn": "Cache leeren",
    "storage.download.err.tooLarge":
        "Konfiguration zu groß (Speicherfehler). Reduzieren Sie cacheMaxZoom oder offlineBounds in profile.json",
    "storage.download.err.outOfMemory":
        "Nicht genügend Arbeitsspeicher. Verringern Sie die Downloadgröße oder schließen Sie andere Tabs.",
    "storage.notif.offline.unavailable": "Offline-Speicher nicht verfügbar",
    "storage.notif.noProfile": "Kein aktives Profil",
    "storage.notif.download.success": "Profil heruntergeladen",
    "storage.notif.download.upToDate": "Bereich bereits aktuell",
    "storage.notif.download.partial":
        "Profil heruntergeladen, außer {0} nicht für die Vorbereitung deklarierten Ursprüngen",
    "storage.notif.download.partial_one":
        "Profil heruntergeladen, außer {0} nicht für die Vorbereitung deklarierten Ursprung",
    "storage.notif.download.error": "Downloadfehler",
    "storage.notif.clear.success": "Cache geleert",
    "storage.notif.clear.error": "Fehler beim Leeren",
    "storage.notif.resourcesDeleted": "Ressourcen gelöscht",
    // ENGINE signal made visible — the quota is an ERROR (a write was REFUSED).
    // Budget eviction is announced by the core, under its own key.
    "storage.notif.quotaExceeded":
        "Speicher voll: das letzte Element konnte nicht gespeichert werden",
    // POI sync section (S7)
    "storage.sync.title": "ERFASSTE DATEN",
    "storage.sync.toggle": "Synchronisierung umschalten",
    "storage.sync.loading": "Wird geladen...",
    "storage.sync.btn": "Mit Server synchronisieren",
    "storage.sync.btn.running": "Synchronisierung läuft...",
    "storage.sync.unavailable": "Synchronisierungsmodul nicht verfügbar",
    "storage.sync.upToDate": "Keine ausstehenden Änderungen",
    "storage.sync.pending.title": "Ausstehende Vorgänge:",
    "storage.sync.pending.add": "POI zum Hinzufügen",
    "storage.sync.pending.update": "POI zum Ändern",
    "storage.sync.pending.delete": "POI zum Löschen",
    "storage.sync.warn.intro": "Senden an den Server:",
    "storage.sync.warn.outro": "Lokale Daten haben Vorrang und überschreiben den Server.",
    "storage.sync.loadError": "Fehler beim Laden",
    "storage.quarantine.title": "Zurückgestellte Erfassungen",
    "storage.quarantine.requeue": "Erneut versuchen",
    "storage.quarantine.discard": "Verwerfen",
    "storage.quarantine.discard.confirm": "{0} Erfassungen werden nie gesendet. Das ist endgültig.",
    "storage.quarantine.discard.confirm_one": "{0} Erfassung wird nie gesendet. Das ist endgültig.",
    "storage.quarantine.heldForOwner":
        "von einer anderen Person, warten auf deren erneute Anmeldung",
    "storage.quarantine.discardHeld.confirm":
        "{0} Erfassungen einer anderen Person gehen verloren und werden nie gesendet. Das ist endgültig.",
    "storage.quarantine.discardHeld.confirm_one":
        "{0} Erfassung einer anderen Person geht verloren und wird nie gesendet. Das ist endgültig.",
    "storage.quarantine.discard.yes": "Endgültig verwerfen",
    "storage.quarantine.requeued": "{0} Erfassungen wieder in die Warteschlange gestellt",
    "storage.quarantine.requeued_one": "{0} Erfassung wieder in die Warteschlange gestellt",
    "storage.quarantine.notRequeued":
        "{0} Erfassungen bleiben zurückgestellt: die Ursache besteht weiter",
    "storage.quarantine.notRequeued_one":
        "{0} Erfassung bleibt zurückgestellt: die Ursache besteht weiter",
    "storage.quarantine.discarded": "{0} Erfassungen verworfen",
    "storage.quarantine.discarded_one": "{0} Erfassung verworfen",
    "storage.quarantine.notDiscarded": "{0} Erfassungen konnten nicht verworfen werden",
    "storage.quarantine.notDiscarded_one": "{0} Erfassung konnte nicht verworfen werden",
    "storage.quarantine.failed": "Der erneute Versuch ist fehlgeschlagen",
    "storage.log.export": "Protokoll exportieren",
    "storage.log.hint": "Das aktuelle Protokoll der Anwendung, zum Anhängen an eine Meldung.",
    "storage.log.exported": "Protokoll exportiert",
    "storage.log.exportFailed": "Das Protokoll konnte nicht exportiert werden",
    "storage.log.unavailable": "Diese Version führt kein exportierbares Protokoll",
    "storage.status.title": "STATUS",
    "storage.status.state": "Zustand",
    "storage.config.title": "KONFIG",
    "storage.download.stop": "Stoppen",
    "storage.download.stopping": "Wird gestoppt...",
    "storage.download.stopped": "Download gestoppt",
    "storage.export.title": "Lokale Erfassungen exportieren",
    "storage.export.hint": "Exportiert die lokal hinzugefügten POIs in eine JSON-Datei.",
    "storage.export.pending": "Erfassungen auf diesem Gerät gespeichert",
    "storage.export.empty": "Keine lokalen Erfassungen zum Exportieren",
    "storage.export.unread":
        "Die ausstehenden Erfassungen konnten nicht gelesen werden: Ihre Anzahl ist nicht bekannt.",
    "storage.export.json": "Als JSON herunterladen",
    "storage.export.copy": "In die Zwischenablage kopieren",
    "storage.update.message": "Eine neue Version ist bereit.",
    "storage.update.reload": "Neu laden",
    "storage.preflight.title": "Kann ich los?",
    "storage.preflight.verdict.ready": "Bereit zum Aufbruch",
    "storage.preflight.verdict.degraded": "Aufbruch möglich — siehe unten",
    "storage.preflight.verdict.notReady": "Nicht bereit: Daten fehlen auf dem Gerät",
    "storage.preflight.persistence.persistent": "Dauerhafter Speicher vom Browser gewährt",
    "storage.preflight.persistence.bestEffort":
        "Der Browser behält diese Daten, kann sie aber bei Platzmangel oder nach langer Abwesenheit löschen",
    "storage.preflight.persistence.refused":
        "Der Browser verweigert den Speicher: auf diesem Gerät kann nichts aufbewahrt werden",
    "storage.preflight.persistence.unsupported": "Speicherpersistenz unbekannt",
    "storage.simple.selection": "Vorzubereitende Ebenen: {0} von {1}",
    "storage.simple.prepareAll": "Alle vorbereiten",
    "storage.download.loadingList": "Liste wird geladen…",
    "storage.simple.ready": "Bereich offline bereit, aktualisiert: {0}",
    "storage.simple.readyNoTime": "Bereich offline bereit",
    "storage.simple.none": "Kein Bereich vorbereitet",
    "storage.preflight.layer.declaredNeverPulled": "nie heruntergeladen",
    "storage.preflight.layer.pullFailed": "Herunterladen fehlgeschlagen",
    "storage.preflight.layer.pulledPartial": "Herunterladen unvollständig",
    "storage.preflight.layer.pulledStale": "veraltete Daten",
    "storage.preflight.layer.pulled": "auf dem Gerät",
    "storage.preflight.tiles.skipped": "Nicht vorbereitete Zoomstufen: {0}",
    "storage.preflight.tiles.capped": "Vorbereitung an der Kachelgrenze gestoppt",
    "storage.preflight.failed": "{0} Ressourcen nicht heruntergeladen",
    "storage.preflight.failed_one": "{0} Ressource nicht heruntergeladen",
    "storage.preflight.notPrepared":
        "Profil auf diesem Gerät nie vorbereitet: die Anwendung startet nicht offline",
    "storage.preflight.session.valid": "Schreibsitzung gültig bis {0}",
    "storage.preflight.session.validNoExpiry": "Schreibsitzung offen",
    "storage.preflight.session.expired":
        "Schreibsitzung abgelaufen: Erfassungen warten auf ihre Erneuerung",
    "storage.preflight.session.absent":
        "Keine Schreibsitzung: Erfassungen warten auf eine Anmeldung",
};

export default langStorageDe;
