/*!
 * @geoleaf-plugins/offline-ui — Portuguese i18n dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { StorageLangDict } from "./lang-fr.js";

/** Storage plugin labels (PT). */
const langStoragePt: StorageLangDict = {
    // Toolbar + modal shell
    "storage.toolbar.button": "Cache offline",
    "storage.modal.tab.import": "Preparação",
    "storage.modal.tab.export": "Dados introduzidos",
    // Generic dialog buttons
    "storage.btn.confirm": "Confirmar",
    // Confirmation dialogs
    "storage.confirm.sync.message": "Sincronizar os POI pendentes com o servidor?",
    "storage.confirm.clearPois.message": "Limpar a cache local das entidades já sincronizadas?",
    "storage.confirm.clearPois.detail":
        "Entidades a eliminar da cache: {cached}. Registos pendentes MANTIDOS: {pending}. As entidades eliminadas podem ser transferidas novamente.",
    "storage.confirm.deleteCache.message":
        "Eliminar o cache offline deste perfil? Os blocos do mapa de base em cache, comuns a todos os perfis, também são eliminados.",
    "storage.confirm.noLayer.message":
        "Nenhuma camada está selecionada: nenhuma ficará disponível offline. Transferir mesmo assim?",
    "storage.confirm.stopDownload.message": "Parar o download em curso?",
    // Notifications
    "storage.notif.export.success": "Exportação JSON concluída",
    "storage.notif.export.error": "Falha na exportação JSON",
    "storage.notif.clipboard.success": "Copiado para a área de transferência",
    "storage.notif.sync.unavailable": "Módulo de sincronização indisponível",
    "storage.notif.sync.offline": "Sem ligação à Internet",
    "storage.notif.sync.empty": "Nenhum POI para sincronizar",
    "storage.notif.sync.done": "Sincronização concluída",
    "storage.notif.sync.synced": "sincronizados",
    "storage.notif.sync.failed": "com falha",
    "storage.notif.sync.skipped": "ignorados",
    "storage.notif.sync.error": "Erro durante a sincronização",
    "storage.notif.clearPois.success": "POI locais eliminados",
    "storage.notif.clearPois.error": "Falha na eliminação",
    "storage.notif.disk.insufficient": "Espaço de armazenamento insuficiente",
    // Download zone (vector offline — S3)
    "storage.zone.title": "Área offline",
    "storage.zone.useCurrentView": "Usar a vista atual",
    "storage.zone.useProfileArea": "Área do perfil",
    "storage.zone.useRouteCorridor": "Corredor do trajeto",
    "storage.zone.corridorSummary": "Corredor: {0}",
    "storage.zone.corridor.no-engine": "O motor offline não está disponível.",
    "storage.zone.corridor.no-route": "Nenhum trajeto preparado.",
    "storage.zone.corridor.degenerate-line":
        "O trajeto guardado é demasiado curto para um corredor.",
    "storage.zone.corridor.over-quota":
        "Demasiado grande para o espaço restante. Reduza um dos dois:",
    "storage.zone.lever.zoom": "zoom",
    "storage.zone.lever.buffer": "margem (m)",
    "storage.zone.zoomCeiling": "Zoom máximo",
    "storage.zone.note": "Mais alto = mais nítido mas mais pesado.",
    "storage.zone.noZone": "Nenhuma área selecionada.",
    "storage.zone.summary": "Área: {0}",
    "storage.zone.skippedZooms": "zooms {0} omitidos (demasiados mosaicos)",
    "storage.zone.capped": "total limitado",
    "storage.notif.download.skippedZooms": "{0} níveis de zoom omitidos (demasiados mosaicos)",
    "storage.notif.download.skippedZooms_one": "{0} nível de zoom omitido (demasiados mosaicos)",
    "storage.zone.estimate": "Estimativa: {0}",
    "storage.zone.noOfflineBasemap":
        "Nenhum mapa base offline neste perfil: nenhuma tela será preparada para esta zona",
    "storage.zone.keepable":
        "Estes fundos podem ser guardados: {0}. Mostre um deles antes de partir.",
    "storage.zone.keepable_one": "Só o fundo «{0}» pode ser guardado: mostre-o antes de partir.",
    "storage.zone.tiles": "telas",
    "storage.zone.zoomRange": "Zoom {0}-{1}",
    // Layer selection table (S7)
    "storage.layers.selectAll": "Selecionar tudo / desmarcar",
    "storage.layers.col.name": "Nome",
    "storage.layers.col.geometry": "Geometria",
    "storage.layers.col.style": "Estilo",
    "storage.layers.col.size": "Tamanho",
    "storage.layers.col.cache": "Cache",
    "storage.layers.loadError": "Erro ao carregar as camadas",
    "storage.layers.profileCacheOff": "Este mapa não guarda os dados no dispositivo",
    "storage.layers.tileCacheOff":
        "Este mapa não guarda os fundos no dispositivo: sem rede, só os dados são apresentados",
    "storage.layers.originRefused.undeclared":
        "Origem não declarada para a preparação offline: {0}",
    "storage.layers.originRefused.notPrefetchable": "Origem declarada sem preparação offline: {0}",
    "storage.layers.originRefused.unparsable": "Endereço do mapa base ilegível: {0}",
    "storage.layers.originRefusedCell": "Origem não preparável",
    "storage.layers.cached": "Em cache",
    "storage.layers.notCached": "Não baixado",
    "storage.quota.refused": "Recusada pelo navegador",
    "storage.quota.unknown": "Desconhecido",
    "storage.layers.tilesCached": "Blocos em cache",
    "storage.layers.tilesNotCached": "Blocos não baixados",
    "storage.layers.tileCacheDisabled":
        "Nenhum fundo deste mapa pode ser guardado: sem rede, só os dados são apresentados",
    "storage.layers.notAvailableOffline": "Não disponível offline",
    "storage.layers.onlineOnly": "Apenas online",
    "storage.layers.noCacheConfig": "Não previsto offline",
    "storage.layers.raster": "Raster",
    "storage.geometry.collection": "Coleção",
    // Download-size warning banner (S7)
    "storage.warn.insufficient": "ERRO: espaço insuficiente",
    "storage.warn.required": "Necessário",
    "storage.warn.missing": "Faltam",
    "storage.warn.critical": "AVISO:",
    "storage.warn.attention": "ATENÇÃO:",
    "storage.warn.largeDownload": "download volumoso",
    "storage.warn.significantDownload": "download considerável",
    "storage.warn.wifiStrong":
        "WiFi FORTEMENTE recomendado. Uma ligação 4G/5G pode ser interrompida.",
    "storage.warn.wifiAdvised": "WiFi recomendado para evitar interrupções.",
    "storage.warn.btn.blocked": "Espaço de armazenamento insuficiente",
    "storage.warn.btn.ready": "Baixar o perfil para uso offline",
    // Download / clear (S7)
    "storage.download.inProgress": "A baixar...",
    "storage.download.pullProgress": "A obter «{0}»: {1} / {2} entidades",
    "storage.download.pullProgress_one": "A obter «{0}»: {1} / 1 entidade",
    "storage.download.btn": "Baixar perfil",
    "storage.download.resources": "recursos",
    "storage.download.done": "recursos baixados",
    "storage.download.clearing": "A apagar...",
    "storage.download.deleting": "A eliminar...",
    "storage.download.clearBtn": "Limpar cache",
    "storage.download.err.tooLarge":
        "Configuração demasiado grande (erro de memória). Reduza cacheMaxZoom ou offlineBounds em profile.json",
    "storage.download.err.outOfMemory":
        "Memória insuficiente. Reduza o tamanho do download ou feche outros separadores.",
    "storage.notif.offline.unavailable": "Armazenamento offline indisponível",
    "storage.notif.noProfile": "Nenhum perfil ativo",
    "storage.notif.download.success": "Perfil baixado",
    "storage.notif.download.upToDate": "Zona já atualizada",
    "storage.notif.download.partial":
        "Perfil descarregado, exceto {0} origens não declaradas para a preparação",
    "storage.notif.download.partial_one":
        "Perfil descarregado, exceto {0} origem não declarada para a preparação",
    "storage.notif.download.error": "Erro de download",
    "storage.notif.clear.success": "Cache limpa",
    "storage.notif.clear.error": "Erro ao limpar",
    "storage.notif.resourcesDeleted": "recursos eliminados",
    // ENGINE signal made visible — the quota is an ERROR (a write was REFUSED).
    // Budget eviction is announced by the core, under its own key.
    "storage.notif.quotaExceeded": "Armazenamento cheio: o último item não pôde ser guardado",
    // POI sync section (S7)
    "storage.sync.title": "DADOS INTRODUZIDOS",
    "storage.sync.toggle": "Alternar sincronização",
    "storage.sync.loading": "A carregar...",
    "storage.sync.btn": "Sincronizar com o servidor",
    "storage.sync.btn.running": "A sincronizar...",
    "storage.sync.unavailable": "Módulo de sincronização indisponível",
    "storage.sync.upToDate": "Nenhuma alteração pendente",
    "storage.sync.pending.title": "Operações pendentes:",
    "storage.sync.pending.add": "POI a adicionar",
    "storage.sync.pending.update": "POI a modificar",
    "storage.sync.pending.delete": "POI a eliminar",
    "storage.sync.warn.intro": "Envio para o servidor:",
    "storage.sync.warn.outro": "Os dados locais têm prioridade e substituirão os do servidor.",
    "storage.sync.loadError": "Erro ao carregar",
    "storage.quarantine.title": "Registos postos de parte",
    "storage.quarantine.requeue": "Tentar novamente",
    "storage.quarantine.discard": "Abandonar",
    "storage.quarantine.discard.confirm":
        "{0} registos nunca serão enviados. Esta ação é definitiva.",
    "storage.quarantine.discard.confirm_one":
        "{0} registo nunca será enviado. Esta ação é definitiva.",
    "storage.quarantine.heldForOwner": "de outra pessoa, à espera de que volte a iniciar sessão",
    "storage.quarantine.discardHeld.confirm":
        "{0} registos de outra pessoa serão perdidos e nunca enviados. Esta ação é definitiva.",
    "storage.quarantine.discardHeld.confirm_one":
        "{0} registo de outra pessoa será perdido e nunca enviado. Esta ação é definitiva.",
    "storage.quarantine.discard.yes": "Abandonar definitivamente",
    "storage.quarantine.requeued": "{0} registos repostos na fila",
    "storage.quarantine.requeued_one": "{0} registo reposto na fila",
    "storage.quarantine.notRequeued": "{0} registos continuam de parte: a causa mantém-se",
    "storage.quarantine.notRequeued_one": "{0} registo continua de parte: a causa mantém-se",
    "storage.quarantine.discarded": "{0} registos abandonados",
    "storage.quarantine.discarded_one": "{0} registo abandonado",
    "storage.quarantine.notDiscarded": "{0} registos não puderam ser abandonados",
    "storage.quarantine.notDiscarded_one": "{0} registo não pôde ser abandonado",
    "storage.quarantine.failed": "A nova tentativa falhou",
    "storage.log.export": "Exportar o registo",
    "storage.log.hint": "O registo recente da aplicação, para anexar a um relatório.",
    "storage.log.exported": "Registo exportado",
    "storage.log.exportFailed": "Não foi possível exportar o registo",
    "storage.log.unavailable": "Esta versão não mantém um registo exportável",
    "storage.status.title": "ESTADO",
    "storage.status.state": "Estado",
    "storage.config.title": "CONFIG",
    "storage.download.stop": "Parar",
    "storage.download.stopping": "A parar...",
    "storage.download.stopped": "Transferência parada",
    "storage.export.title": "Exportar as capturas locais",
    "storage.export.hint": "Exporta para um ficheiro JSON os POI adicionados localmente.",
    "storage.export.pending": "Registos guardados neste dispositivo",
    "storage.export.empty": "Nenhum registo local para exportar",
    "storage.export.unread": "Não foi possível ler os registos pendentes: não se sabe quantos são.",
    "storage.export.json": "Transferir como JSON",
    "storage.export.copy": "Copiar para a área de transferência",
    "storage.update.message": "Uma nova versão está pronta.",
    "storage.update.reload": "Recarregar",
    "storage.preflight.title": "Posso partir?",
    "storage.preflight.verdict.ready": "Pronto para partir",
    "storage.preflight.verdict.degraded": "Pode partir — ver abaixo",
    "storage.preflight.verdict.notReady": "Não está pronto: faltam dados no dispositivo",
    "storage.preflight.persistence.persistent":
        "Armazenamento persistente concedido pelo navegador",
    "storage.preflight.persistence.bestEffort":
        "O navegador guarda estes dados, mas pode apagá-los se faltar espaço ou após uma longa ausência",
    "storage.preflight.persistence.refused":
        "O navegador recusa o armazenamento: nada pode ser guardado neste dispositivo",
    "storage.preflight.persistence.unsupported": "Persistência do armazenamento desconhecida",
    "storage.simple.selection": "Camadas a preparar: {0} de {1}",
    "storage.simple.prepareAll": "Preparar todas",
    "storage.download.loadingList": "A carregar a lista…",
    "storage.simple.ready": "Zona pronta para uso offline, atualizada: {0}",
    "storage.simple.readyNoTime": "Zona pronta para uso offline",
    "storage.simple.none": "Nenhuma zona preparada",
    "storage.preflight.layer.declaredNeverPulled": "nunca descarregada",
    "storage.preflight.layer.pullFailed": "falha no descarregamento",
    "storage.preflight.layer.pulledPartial": "descarregamento incompleto",
    "storage.preflight.layer.pulledStale": "dados antigos",
    "storage.preflight.layer.pulled": "no dispositivo",
    "storage.preflight.tiles.skipped": "Níveis de zoom não preparados: {0}",
    "storage.preflight.tiles.capped": "Preparação interrompida no limite de mosaicos",
    "storage.preflight.failed": "{0} recursos não descarregados",
    "storage.preflight.failed_one": "{0} recurso não descarregado",
    "storage.preflight.notPrepared":
        "Perfil nunca preparado neste dispositivo: a aplicação não iniciará offline",
    "storage.preflight.session.valid": "Sessão de escrita válida até {0}",
    "storage.preflight.session.validNoExpiry": "Sessão de escrita aberta",
    "storage.preflight.session.expired":
        "Sessão de escrita expirada: as capturas aguardarão a sua renovação",
    "storage.preflight.session.absent":
        "Sem sessão de escrita: as capturas aguardarão um início de sessão",
};

export default langStoragePt;
