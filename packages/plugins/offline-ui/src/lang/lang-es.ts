/*!
 * @geoleaf-plugins/offline-ui — Spanish i18n dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { StorageLangDict } from "./lang-fr.js";

/** Storage plugin labels (ES). */
const langStorageEs: StorageLangDict = {
    // Toolbar + modal shell
    "storage.toolbar.button": "Caché sin conexión",
    "storage.modal.tab.import": "Preparación",
    "storage.modal.tab.export": "Datos introducidos",
    // Generic dialog buttons
    "storage.btn.confirm": "Confirmar",
    // Confirmation dialogs
    "storage.confirm.sync.message": "¿Sincronizar los POI pendientes con el servidor?",
    "storage.confirm.clearPois.message":
        "¿Vaciar la caché local de las entidades ya sincronizadas?",
    "storage.confirm.clearPois.detail":
        "Entidades que se eliminarán de la caché: {cached}. Capturas pendientes que se CONSERVAN: {pending}. Las entidades eliminadas se pueden volver a descargar.",
    "storage.confirm.deleteCache.message":
        "¿Eliminar el caché sin conexión de este perfil? Las teselas del mapa base en caché, comunes a todos los perfiles, también se eliminan.",
    "storage.confirm.noLayer.message":
        "No hay ninguna capa seleccionada: ninguna estará disponible sin conexión. ¿Descargar de todos modos?",
    "storage.confirm.stopDownload.message": "¿Detener la descarga en curso?",
    // Notifications
    "storage.notif.export.success": "Exportación JSON correcta",
    "storage.notif.export.error": "Error en la exportación JSON",
    "storage.notif.clipboard.success": "Copiado al portapapeles",
    "storage.notif.sync.unavailable": "Módulo de sincronización no disponible",
    "storage.notif.sync.offline": "Sin conexión a Internet",
    "storage.notif.sync.empty": "No hay POI para sincronizar",
    "storage.notif.sync.done": "Sincronización completada",
    "storage.notif.sync.synced": "sincronizados",
    "storage.notif.sync.failed": "fallidos",
    "storage.notif.sync.skipped": "omitidos",
    "storage.notif.sync.error": "Error durante la sincronización",
    "storage.notif.clearPois.success": "POI locales eliminados",
    "storage.notif.clearPois.error": "Error al eliminar",
    "storage.notif.disk.insufficient": "Espacio de almacenamiento insuficiente",
    // Download zone (vector offline — S3)
    "storage.zone.title": "Área sin conexión",
    "storage.zone.useCurrentView": "Usar la vista actual",
    "storage.zone.useProfileArea": "Área del perfil",
    "storage.zone.useRouteCorridor": "Corredor de la ruta",
    "storage.zone.corridorSummary": "Corredor: {0}",
    "storage.zone.corridor.no-engine": "El motor sin conexión no está disponible.",
    "storage.zone.corridor.no-route": "No se ha preparado ninguna ruta.",
    "storage.zone.corridor.degenerate-line":
        "La ruta guardada es demasiado corta para un corredor.",
    "storage.zone.corridor.over-quota":
        "Demasiado grande para el espacio restante. Reduzca uno de los dos:",
    "storage.zone.lever.zoom": "zoom",
    "storage.zone.lever.buffer": "margen (m)",
    "storage.zone.zoomCeiling": "Zoom máximo",
    "storage.zone.note": "Más alto = más nítido pero más pesado.",
    "storage.zone.noZone": "Ninguna área seleccionada.",
    "storage.zone.summary": "Área: {0}",
    "storage.zone.skippedZooms": "zooms {0} omitidos (demasiadas teselas)",
    "storage.zone.capped": "total limitado",
    "storage.notif.download.skippedZooms": "{0} niveles de zoom omitidos (demasiadas teselas)",
    "storage.notif.download.skippedZooms_one": "{0} nivel de zoom omitido (demasiadas teselas)",
    "storage.zone.estimate": "Estimación: {0}",
    "storage.zone.noOfflineBasemap":
        "Ningún mapa base sin conexión en este perfil: no se prepararán teselas para esta zona",
    "storage.zone.keepable":
        "Estos fondos se pueden guardar: {0}. Muestre uno de ellos antes de salir.",
    "storage.zone.keepable_one": "Solo se puede guardar el fondo «{0}»: muéstrelo antes de salir.",
    "storage.zone.tiles": "teselas",
    "storage.zone.zoomRange": "Zoom {0}-{1}",
    // Layer selection table (S7)
    "storage.layers.selectAll": "Seleccionar todo / deseleccionar",
    "storage.layers.col.name": "Nombre",
    "storage.layers.col.geometry": "Geometría",
    "storage.layers.col.style": "Estilo",
    "storage.layers.col.size": "Tamaño",
    "storage.layers.col.cache": "Caché",
    "storage.layers.loadError": "Error al cargar las capas",
    "storage.layers.profileCacheOff": "Este mapa no guarda sus datos en el dispositivo",
    "storage.layers.tileCacheOff":
        "Este mapa no guarda sus fondos en el dispositivo: sin red, solo se muestran los datos",
    "storage.layers.originRefused.undeclared":
        "Origen no declarado para la preparación sin conexión: {0}",
    "storage.layers.originRefused.notPrefetchable":
        "Origen declarado sin preparación sin conexión: {0}",
    "storage.layers.originRefused.unparsable": "Dirección del mapa base ilegible: {0}",
    "storage.layers.originRefusedCell": "Origen no preparable",
    "storage.layers.cached": "En caché",
    "storage.layers.notCached": "No descargado",
    "storage.quota.refused": "Rechazada por el navegador",
    "storage.quota.unknown": "Desconocido",
    "storage.layers.tilesCached": "Teselas en caché",
    "storage.layers.tilesNotCached": "Teselas no descargadas",
    "storage.layers.tileCacheDisabled":
        "Ningún fondo de este mapa se puede guardar: sin red, solo se muestran los datos",
    "storage.layers.notAvailableOffline": "No disponible sin conexión",
    "storage.layers.onlineOnly": "Solo en línea",
    "storage.layers.noCacheConfig": "No previsto sin conexión",
    "storage.layers.raster": "Ráster",
    "storage.geometry.collection": "Colección",
    // Download-size warning banner (S7)
    "storage.warn.insufficient": "ERROR: espacio insuficiente",
    "storage.warn.required": "Necesario",
    "storage.warn.missing": "Falta",
    "storage.warn.critical": "ADVERTENCIA:",
    "storage.warn.attention": "ATENCIÓN:",
    "storage.warn.largeDownload": "descarga voluminosa",
    "storage.warn.significantDownload": "descarga considerable",
    "storage.warn.wifiStrong": "WiFi MUY recomendado. Una conexión 4G/5G puede interrumpirse.",
    "storage.warn.wifiAdvised": "WiFi recomendado para evitar interrupciones.",
    "storage.warn.btn.blocked": "Espacio de almacenamiento insuficiente",
    "storage.warn.btn.ready": "Descargar el perfil para uso sin conexión",
    // Download / clear (S7)
    "storage.download.inProgress": "Descargando...",
    "storage.download.pullProgress": "Descargando «{0}»: {1} / {2} entidades",
    "storage.download.pullProgress_one": "Descargando «{0}»: {1} / 1 entidad",
    "storage.download.btn": "Descargar perfil",
    "storage.download.resources": "recursos",
    "storage.download.done": "recursos descargados",
    "storage.download.clearing": "Borrando...",
    "storage.download.deleting": "Eliminando...",
    "storage.download.clearBtn": "Vaciar caché",
    "storage.download.err.tooLarge":
        "Configuración demasiado grande (error de memoria). Reduzca cacheMaxZoom u offlineBounds en profile.json",
    "storage.download.err.outOfMemory":
        "Memoria insuficiente. Reduzca el tamaño de la descarga o cierre otras pestañas.",
    "storage.notif.offline.unavailable": "Almacenamiento sin conexión no disponible",
    "storage.notif.noProfile": "Ningún perfil activo",
    "storage.notif.download.success": "Perfil descargado",
    "storage.notif.download.upToDate": "Zona ya actualizada",
    "storage.notif.download.partial":
        "Perfil descargado, salvo {0} orígenes no declarados para la preparación",
    "storage.notif.download.partial_one":
        "Perfil descargado, salvo {0} origen no declarado para la preparación",
    "storage.notif.download.error": "Error de descarga",
    "storage.notif.clear.success": "Caché vaciada",
    "storage.notif.clear.error": "Error al vaciar",
    "storage.notif.resourcesDeleted": "recursos eliminados",
    // ENGINE signal made visible — the quota is an ERROR (a write was REFUSED).
    // Budget eviction is announced by the core, under its own key.
    "storage.notif.quotaExceeded": "Almacenamiento lleno: no se pudo guardar el último elemento",
    // POI sync section (S7)
    "storage.sync.title": "DATOS INTRODUCIDOS",
    "storage.sync.toggle": "Alternar sincronización",
    "storage.sync.loading": "Cargando...",
    "storage.sync.btn": "Sincronizar con el servidor",
    "storage.sync.btn.running": "Sincronizando...",
    "storage.sync.unavailable": "Módulo de sincronización no disponible",
    "storage.sync.upToDate": "Ningún cambio pendiente",
    "storage.sync.pending.title": "Operaciones pendientes:",
    "storage.sync.pending.add": "POI para añadir",
    "storage.sync.pending.update": "POI para modificar",
    "storage.sync.pending.delete": "POI para eliminar",
    "storage.sync.warn.intro": "Envío al servidor:",
    "storage.sync.warn.outro": "Los datos locales tienen prioridad y sobrescribirán el servidor.",
    "storage.sync.loadError": "Error al cargar",
    "storage.quarantine.title": "Capturas apartadas",
    "storage.quarantine.requeue": "Reintentar",
    "storage.quarantine.discard": "Abandonar",
    "storage.quarantine.discard.confirm":
        "{0} capturas no se enviarán nunca. Esta acción es definitiva.",
    "storage.quarantine.discard.confirm_one":
        "{0} captura no se enviará nunca. Esta acción es definitiva.",
    "storage.quarantine.heldForOwner": "de otra persona, a la espera de que vuelva a conectarse",
    "storage.quarantine.discardHeld.confirm":
        "{0} capturas de otra persona se perderán y no se enviarán nunca. Esta acción es definitiva.",
    "storage.quarantine.discardHeld.confirm_one":
        "{0} captura de otra persona se perderá y no se enviará nunca. Esta acción es definitiva.",
    "storage.quarantine.discard.yes": "Abandonar definitivamente",
    "storage.quarantine.requeued": "{0} capturas devueltas a la cola",
    "storage.quarantine.requeued_one": "{0} captura devuelta a la cola",
    "storage.quarantine.notRequeued": "{0} capturas siguen apartadas: la causa persiste",
    "storage.quarantine.notRequeued_one": "{0} captura sigue apartada: la causa persiste",
    "storage.quarantine.discarded": "{0} capturas abandonadas",
    "storage.quarantine.discarded_one": "{0} captura abandonada",
    "storage.quarantine.notDiscarded": "{0} capturas no se han podido abandonar",
    "storage.quarantine.notDiscarded_one": "{0} captura no se ha podido abandonar",
    "storage.quarantine.failed": "El reintento ha fallado",
    "storage.log.export": "Exportar el registro",
    "storage.log.hint": "El registro reciente de la aplicación, para adjuntar a una incidencia.",
    "storage.log.exported": "Registro exportado",
    "storage.log.exportFailed": "No se pudo exportar el registro",
    "storage.log.unavailable": "Esta versión no guarda un registro exportable",
    "storage.status.title": "ESTADO",
    "storage.status.state": "Estado",
    "storage.config.title": "CONFIG",
    "storage.download.stop": "Detener",
    "storage.download.stopping": "Deteniendo...",
    "storage.download.stopped": "Descarga detenida",
    "storage.export.title": "Exportar las capturas locales",
    "storage.export.hint": "Exporta a un archivo JSON los POI añadidos localmente.",
    "storage.export.pending": "Registros guardados en este dispositivo",
    "storage.export.empty": "Ningún registro local que exportar",
    "storage.export.unread":
        "No se han podido leer los registros pendientes: se desconoce cuántos hay.",
    "storage.export.json": "Descargar como JSON",
    "storage.export.copy": "Copiar al portapapeles",
    "storage.update.message": "Hay una nueva versión lista.",
    "storage.update.reload": "Recargar",
    "storage.preflight.title": "¿Puedo salir?",
    "storage.preflight.verdict.ready": "Listo para salir",
    "storage.preflight.verdict.degraded": "Puede salir — ver abajo",
    "storage.preflight.verdict.notReady": "No está listo: faltan datos en el dispositivo",
    "storage.preflight.persistence.persistent":
        "Almacenamiento persistente concedido por el navegador",
    "storage.preflight.persistence.bestEffort":
        "El navegador guarda estos datos, pero puede borrarlos si falta espacio o tras una larga ausencia",
    "storage.preflight.persistence.refused":
        "El navegador rechaza el almacenamiento: no se puede guardar nada en este dispositivo",
    "storage.preflight.persistence.unsupported": "Persistencia del almacenamiento desconocida",
    "storage.simple.selection": "Capas por preparar: {0} de {1}",
    "storage.simple.prepareAll": "Prepararlas todas",
    "storage.download.loadingList": "Cargando la lista…",
    "storage.simple.ready": "Zona lista sin conexión, actualizada: {0}",
    "storage.simple.readyNoTime": "Zona lista sin conexión",
    "storage.simple.none": "Ninguna zona preparada",
    "storage.preflight.layer.declaredNeverPulled": "nunca descargada",
    "storage.preflight.layer.pullFailed": "descarga fallida",
    "storage.preflight.layer.pulledPartial": "descarga incompleta",
    "storage.preflight.layer.pulledStale": "datos antiguos",
    "storage.preflight.layer.pulled": "en el dispositivo",
    "storage.preflight.tiles.skipped": "Niveles de zoom no preparados: {0}",
    "storage.preflight.tiles.capped": "Preparación detenida en el límite de teselas",
    "storage.preflight.failed": "{0} recursos no descargados",
    "storage.preflight.failed_one": "{0} recurso no descargado",
    "storage.preflight.notPrepared":
        "Perfil nunca preparado en este dispositivo: la aplicación no se iniciará sin conexión",
    "storage.preflight.session.valid": "Sesión de escritura válida hasta el {0}",
    "storage.preflight.session.validNoExpiry": "Sesión de escritura abierta",
    "storage.preflight.session.expired":
        "Sesión de escritura caducada: las capturas esperarán su renovación",
    "storage.preflight.session.absent":
        "Sin sesión de escritura: las capturas esperarán un inicio de sesión",
};

export default langStorageEs;
