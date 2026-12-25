/*!
 * @geoleaf-plugins/offline-ui — French i18n dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** Storage plugin labels (FR — fallback locale). */
const langStorageFr = {
    // Toolbar + modal shell
    "storage.toolbar.button": "Cache hors ligne",
    "storage.modal.title": "Gestion du cache hors ligne",
    "storage.modal.tab.import": "Import",
    "storage.modal.tab.export": "Export",
    "storage.modal.close": "Fermer",
    // Generic dialog buttons
    "storage.btn.cancel": "Annuler",
    "storage.btn.confirm": "Confirmer",
    "storage.btn.delete": "Supprimer",
    // Confirmation dialogs
    "storage.confirm.sync.message": "Synchroniser les POI en attente avec le serveur ?",
    "storage.confirm.clearPois.message": "Vider le cache local des entités déjà synchronisées ?",
    "storage.confirm.clearPois.detail":
        "À supprimer du cache : {cached}. Saisies en attente CONSERVÉES : {pending}. Les entités supprimées se re-téléchargent.",
    "storage.confirm.deleteCache.message":
        "Supprimer le cache hors ligne de ce profil ? Les tuiles de fond de carte en cache, communes à tous les profils, sont supprimées aussi.",
    "storage.confirm.noLayer.message":
        "Aucune couche n'est sélectionnée : aucune ne sera disponible hors ligne. Télécharger quand même ?",
    "storage.confirm.stopDownload.message": "Arrêter le téléchargement en cours ?",
    // Notifications
    "storage.notif.export.success": "Export JSON réussi",
    "storage.notif.export.error": "Échec de l'export JSON",
    "storage.notif.clipboard.success": "Copié dans le presse-papiers",
    "storage.notif.clipboard.error": "Échec de la copie",
    "storage.notif.sync.unavailable": "Module de synchronisation indisponible",
    "storage.notif.sync.offline": "Aucune connexion Internet",
    "storage.notif.sync.empty": "Aucun POI à synchroniser",
    "storage.notif.sync.done": "Synchronisation terminée",
    "storage.notif.sync.synced": "synchronisées",
    "storage.notif.sync.failed": "en échec",
    "storage.notif.sync.skipped": "ignorées",
    "storage.notif.sync.error": "Erreur lors de la synchronisation",
    "storage.notif.clearPois.success": "POI locaux supprimés",
    "storage.notif.clearPois.error": "Échec de la suppression",
    "storage.notif.disk.insufficient": "Espace de stockage insuffisant",
    // Download zone (vector offline — S3)
    "storage.zone.title": "Zone hors ligne",
    "storage.zone.useCurrentView": "Utiliser la vue actuelle",
    "storage.zone.useProfileArea": "Zone du profil",
    "storage.zone.useRouteCorridor": "Corridor de l'itinéraire",
    "storage.zone.corridorSummary": "Corridor\u00a0: {0}",
    "storage.zone.corridor.no-engine": "Le moteur hors-ligne n'est pas disponible.",
    "storage.zone.corridor.no-route": "Aucun itinéraire préparé.",
    "storage.zone.corridor.degenerate-line":
        "L'itinéraire enregistré est trop court pour un corridor.",
    "storage.zone.corridor.over-quota":
        "Trop volumineux pour l'espace restant. Baissez l'un des deux :",
    "storage.zone.lever.zoom": "zoom",
    "storage.zone.lever.buffer": "tampon (m)",
    "storage.zone.zoomCeiling": "Plafond de zoom",
    "storage.zone.note": "Plus haut = plus net mais plus volumineux.",
    "storage.zone.noZone": "Aucune zone sélectionnée.",
    "storage.zone.summary": "Zone\u00a0: {0}",
    "storage.zone.skippedZooms": "zooms {0} omis (trop de tuiles)",
    "storage.zone.capped": "total plafonné",
    "storage.notif.download.skippedZooms": "{0} niveaux de zoom omis (trop de tuiles)",
    "storage.notif.download.skippedZooms_one": "{0} niveau de zoom omis (trop de tuiles)",
    "storage.zone.estimate": "Estimation\u00a0: {0}",
    "storage.zone.noOfflineBasemap":
        "Aucun fond de carte hors ligne dans ce profil : aucune tuile ne sera préparée pour cette zone",
    "storage.zone.tiles": "tuiles",
    "storage.zone.zoomRange": "Zoom {0}-{1}",
    // Layer selection table (S7)
    "storage.layers.selectAll": "Tout sélectionner / désélectionner",
    "storage.layers.col.name": "Nom",
    "storage.layers.col.geometry": "Géométrie",
    "storage.layers.col.style": "Style",
    "storage.layers.col.size": "Taille",
    "storage.layers.col.cache": "Cache",
    "storage.layers.loadError": "Erreur lors du chargement des couches",
    "storage.layers.profileCacheOff": "Cache de profil désactivé (enableProfileCache: false)",
    "storage.layers.tileCacheOff": "Cache de tuiles désactivé (enableTileCache: false)",
    "storage.layers.originRefused.undeclared":
        "Origine non déclarée pour la préparation hors-ligne : {0}",
    "storage.layers.originRefused.notPrefetchable":
        "Origine déclarée sans préparation hors-ligne : {0}",
    "storage.layers.originRefused.unparsable": "Adresse du fond illisible : {0}",
    "storage.layers.originRefusedCell": "Origine non préparable",
    "storage.layers.cached": "En cache",
    "storage.layers.notCached": "Non téléchargé",
    "storage.quota.refused": "Refusé par le navigateur",
    "storage.quota.unknown": "Inconnu",
    "storage.layers.tilesCached": "Tuiles en cache",
    "storage.layers.tilesNotCached": "Tuiles non téléchargées",
    "storage.layers.tileCacheDisabled": "Cache de tuiles désactivé",
    "storage.layers.notAvailableOffline": "Non disponible hors ligne",
    "storage.layers.onlineOnly": "En ligne seulement",
    "storage.layers.noCacheConfig": "Pas de configuration de cache",
    "storage.layers.raster": "Raster",
    "storage.geometry.point": "Point",
    "storage.geometry.line": "Ligne",
    "storage.geometry.polygon": "Polygone",
    "storage.geometry.collection": "Collection",
    // Download-size warning banner (S7)
    "storage.warn.insufficient": "ERREUR : espace insuffisant",
    "storage.warn.required": "Requis",
    "storage.warn.missing": "Manque",
    "storage.warn.critical": "AVERTISSEMENT :",
    "storage.warn.attention": "ATTENTION :",
    "storage.warn.largeDownload": "téléchargement volumineux",
    "storage.warn.significantDownload": "téléchargement important",
    "storage.warn.wifiStrong":
        "WiFi FORTEMENT recommandé. Une connexion 4G/5G peut être interrompue.",
    "storage.warn.wifiAdvised": "WiFi recommandé pour éviter les interruptions.",
    "storage.warn.btn.blocked": "Espace de stockage insuffisant",
    "storage.warn.btn.ready": "Télécharger le profil pour une utilisation hors ligne",
    // Download / clear (S7)
    "storage.download.inProgress": "Téléchargement...",
    "storage.download.pullProgress": "Rapatriement de « {0} » : {1} / {2} entités",
    "storage.download.pullProgress_one": "Rapatriement de « {0} » : {1} / 1 entité",
    "storage.download.btn": "Télécharger le profil",
    "storage.download.resources": "ressources",
    "storage.download.done": "ressources téléchargées",
    "storage.download.error": "Erreur",
    "storage.download.clearing": "Effacement...",
    "storage.download.deleting": "Suppression en cours...",
    "storage.download.clearBtn": "Vider le cache",
    "storage.download.err.tooLarge":
        "Configuration trop volumineuse (erreur mémoire). Réduisez cacheMaxZoom ou offlineBounds dans profile.json",
    "storage.download.err.outOfMemory":
        "Mémoire insuffisante. Réduisez la taille du téléchargement ou fermez d'autres onglets.",
    "storage.notif.offline.unavailable": "Stockage hors ligne non disponible",
    "storage.notif.noProfile": "Aucun profil actif",
    "storage.notif.download.success": "Profil téléchargé",
    "storage.notif.download.upToDate": "Zone déjà à jour",
    "storage.notif.download.partial":
        "Profil téléchargé, sauf {0} origines non déclarées pour la préparation",
    "storage.notif.download.partial_one":
        "Profil téléchargé, sauf {0} origine non déclarée pour la préparation",
    "storage.notif.download.error": "Erreur de téléchargement",
    "storage.notif.clear.success": "Cache vidé",
    "storage.notif.clear.error": "Erreur d'effacement",
    "storage.notif.resourcesDeleted": "ressources supprimées",
    // ENGINE signal made visible — the quota is an ERROR (a write was REFUSED).
    // Budget eviction is announced by the core, under its own key.
    "storage.notif.quotaExceeded":
        "Stockage plein : la dernière donnée n'a pas pu être enregistrée",
    // POI sync section (S7)
    "storage.sync.title": "DONNÉES SAISIES",
    "storage.sync.toggle": "Basculer la synchronisation",
    "storage.sync.loading": "Chargement...",
    "storage.sync.btn": "Synchroniser avec le serveur",
    "storage.sync.btn.running": "Synchronisation en cours...",
    "storage.sync.unavailable": "Module de synchronisation non disponible",
    "storage.sync.upToDate": "Aucune modification en attente",
    "storage.sync.pending.title": "Opérations en attente :",
    "storage.sync.pending.add": "POI à ajouter",
    "storage.sync.pending.update": "POI à modifier",
    "storage.sync.pending.delete": "POI à supprimer",
    "storage.sync.warn.intro": "Envoi au serveur :",
    "storage.sync.warn.outro":
        "Les données locales sont prioritaires et écraseront celles du serveur.",
    "storage.sync.loadError": "Erreur lors du chargement",
    "storage.quarantine.title": "Saisies mises de côté",
    "storage.quarantine.requeue": "Relancer",
    "storage.quarantine.discard": "Abandonner",
    "storage.quarantine.discard.confirm":
        "{0} saisies ne seront jamais envoyées. Cet abandon est définitif.",
    "storage.quarantine.discard.confirm_one":
        "{0} saisie ne sera jamais envoyée. Cet abandon est définitif.",
    "storage.quarantine.discard.yes": "Abandonner définitivement",
    "storage.quarantine.requeued": "{0} saisies remises en file",
    "storage.quarantine.requeued_one": "{0} saisie remise en file",
    "storage.quarantine.notRequeued": "{0} saisies laissées de côté : la cause n'est pas levée",
    "storage.quarantine.notRequeued_one": "{0} saisie laissée de côté : la cause n'est pas levée",
    "storage.quarantine.discarded": "{0} saisies abandonnées",
    "storage.quarantine.discarded_one": "{0} saisie abandonnée",
    "storage.quarantine.notDiscarded": "{0} saisies n'ont pas pu être abandonnées",
    "storage.quarantine.notDiscarded_one": "{0} saisie n'a pas pu être abandonnée",
    "storage.quarantine.failed": "La relance a échoué",
    "storage.quarantine.reason.retryBudgetExhausted": "le serveur n'a jamais répondu",
    "storage.quarantine.reason.notImplementedByServer": "le serveur ne connaît pas cette opération",
    "storage.quarantine.reason.authRequired": "session expirée",
    "storage.quarantine.reason.layerNoLongerWritable":
        "pas de serveur où l'envoyer : gardée sur cet appareil",
    "storage.quarantine.reason.dialectNotSupported": "mode d'écriture non pris en charge",
    "storage.quarantine.reason.rejectedByServer": "refusée par le serveur",
    "storage.quarantine.reason.deletedOnServer": "supprimée côté serveur",
    "storage.log.export": "Exporter le journal",
    "storage.log.hint": "Le journal récent de l'application, à joindre à un signalement.",
    "storage.log.exported": "Journal exporté",
    "storage.log.exportFailed": "Export du journal impossible",
    "storage.log.unavailable": "Cette version ne tient pas de journal exportable",
    "storage.status.title": "STATUT",
    "storage.status.profile": "Profil",
    "storage.status.state": "État",
    "storage.config.title": "CONFIG",
    "storage.download.stop": "Arrêter",
    "storage.download.stopping": "Arrêt en cours...",
    "storage.download.stopped": "Téléchargement arrêté",
    "storage.export.title": "Exporter les saisies locales",
    "storage.export.hint": "Exporte dans un fichier JSON les POI ajoutés localement.",
    "storage.export.pending": "POI en attente de synchronisation",
    "storage.export.unread":
        "Les saisies en attente n'ont pas pu être lues : leur nombre n'est pas connu.",
    "storage.export.json": "Télécharger en JSON",
    "storage.export.copy": "Copier dans le presse-papiers",
    "storage.update.message": "Une nouvelle version est prête.",
    "storage.update.reload": "Recharger",
    "storage.update.later": "Plus tard",
    "storage.preflight.title": "Puis-je partir ?",
    "storage.preflight.verdict.ready": "Prêt à partir",
    "storage.preflight.verdict.degraded": "Départ possible — voir ci-dessous",
    "storage.preflight.verdict.notReady": "Pas prêt : des données manquent sur l'appareil",
    "storage.preflight.persistence.persistent": "Stockage persistant accordé par le navigateur",
    "storage.preflight.persistence.bestEffort":
        "Stockage non garanti : le navigateur peut effacer les données",
    "storage.preflight.persistence.refused":
        "Le navigateur refuse le stockage : rien ne peut être gardé sur cet appareil",
    "storage.preflight.persistence.unsupported": "Persistance du stockage inconnue",
    "storage.simple.selection": "Couches à préparer : {0} sur {1}",
    "storage.simple.prepareAll": "Toutes les préparer",
    "storage.download.loadingList": "Chargement de la liste…",
    "storage.simple.ready": "Zone prête pour le hors-ligne, mise à jour : {0}",
    "storage.simple.readyNoTime": "Zone prête pour le hors-ligne",
    "storage.simple.none": "Aucune zone préparée",
    "storage.preflight.layer.declaredNeverPulled": "jamais téléchargée",
    "storage.preflight.layer.pullFailed": "téléchargement en échec",
    "storage.preflight.layer.pulledPartial": "téléchargement incomplet",
    "storage.preflight.layer.pulledStale": "données anciennes",
    "storage.preflight.layer.pulled": "sur l'appareil",
    "storage.preflight.tiles.skipped": "Zooms non préparés : {0}",
    "storage.preflight.tiles.capped": "Préparation arrêtée au plafond de tuiles",
    "storage.preflight.failed": "{0} ressources non téléchargées",
    "storage.preflight.failed_one": "{0} ressource non téléchargée",
    "storage.preflight.notPrepared":
        "Profil jamais préparé sur cet appareil : l'application ne démarrera pas hors ligne",
    "storage.preflight.session.valid": "Session d'écriture valide jusqu'au {0}",
    "storage.preflight.session.validNoExpiry": "Session d'écriture ouverte",
    "storage.preflight.session.expired":
        "Session d'écriture expirée : les saisies attendront son renouvellement",
    "storage.preflight.session.absent":
        "Aucune session d'écriture : les saisies attendront une connexion",
} satisfies Record<string, string>;

export default langStorageFr;
/**
 * Shape of the offline-UI translation table, derived from the French one.
 *
 * Typed from the reference table rather than declared: a translation missing a key becomes a
 * compile error instead of an `undefined` label at runtime.
 */
export type StorageLangDict = typeof langStorageFr;
