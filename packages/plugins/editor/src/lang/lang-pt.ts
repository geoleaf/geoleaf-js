/*!
 * @geoleaf-plugins/editor — Portuguese dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const lang_pt: Record<string, string> = {
    // Toolbar
    "editor.toolbar.button": "Edição",

    // Sub-menu group labels
    "editor.menu.tools": "Ferramentas de desenho",
    "editor.menu.history": "Histórico",
    "editor.menu.actions": "Ações",

    // Tool labels & hints
    "editor.tool.point.label": "Ponto",
    "editor.tool.point.hint": "Clique no mapa para colocar um ponto.",
    "editor.tool.line.label": "Linha",
    "editor.tool.line.hint": "Clique para colocar 2 pontos. Enter ou duplo clique para terminar.",
    "editor.tool.polyline.label": "Polilinha",
    "editor.tool.polyline.hint":
        "Clique para colocar vértices. Duplo clique ou Enter para terminar.",
    "editor.tool.polygon.label": "Polígono",
    "editor.tool.noTarget": "Nenhuma camada aceita esta geometria",
    "editor.tool.polygon.hint":
        "Clique para colocar vértices. Encaixe no primeiro vértice, duplo clique ou Enter para fechar.",
    "editor.tool.select.label": "Seleção",
    "editor.tool.select.hint":
        "Clique numa entidade editável para a selecionar e editar os seus vértices.",
    "editor.tool.undo.label": "Anular",
    "editor.tool.undo.hint": "Anular a última ação (Ctrl+Z)",
    "editor.tool.redo.label": "Refazer",
    "editor.tool.redo.hint": "Refazer a última ação anulada (Ctrl+Shift+Z)",
    "editor.tool.delete.label": "Eliminar",
    "editor.tool.delete.hint": "Eliminar a entidade selecionada (Del)",

    // History — dynamic undo/redo tooltips ({op} = operation label below)
    "editor.history.undoOf": "Anular: {op}",
    "editor.history.redoOf": "Refazer: {op}",
    "editor.history.op.create": "criação",
    "editor.history.op.move": "deslocação",
    "editor.history.op.vertex-add": "adição de vértice",
    "editor.history.op.vertex-del": "eliminação de vértice",
    "editor.history.op.delete": "eliminação",

    // Modal
    "editor.modal.title.create": "Criar uma entidade",
    "editor.modal.title.edit": "Editar a entidade",
    "editor.modal.layer.dropdown": "Camada de destino",
    "editor.modal.layer.placeholder": "Selecionar uma camada…",
    "editor.modal.layer.noLayer": "(Nenhuma camada disponível)",
    "editor.modal.layer.writeRefused":
        "Esta camada não pode enviar as suas capturas: o seu endereço de escrita é recusado. A captura ficará guardada no dispositivo.",
    "editor.modal.btn.save": "Guardar",
    "editor.modal.btn.cancel": "Cancelar",
    "editor.modal.btn.delete": "Eliminar",
    "editor.modal.btn.deleteConfirm": "Eliminar definitivamente",
    "editor.modal.delete.title": "Confirmação de eliminação",
    "editor.modal.delete.body": "Esta ação é irreversível. Deseja eliminar esta entidade?",
    "editor.modal.cancel.confirmDirty":
        "Tem a certeza de que deseja descartar os dados introduzidos?",
    "editor.modal.cancel.discardBtn": "Descartar",

    // Form validation
    "editor.form.required": "Este campo é obrigatório.",
    "editor.form.invalidUrl": "URL inválido. Protocolos aceites: http, https, mailto, tel.",
    "editor.form.invalidPhone": "Número de telefone inválido.",
    "editor.form.outOfRange": "O valor deve estar compreendido entre {min} e {max}.",
    "editor.form.maxLengthExceeded": "Máximo de {max} caracteres permitidos.",

    // Persistence toasts
    "editor.toast.saved": "Entidade guardada.",
    "editor.toast.deleted": "Entidade eliminada.",

    // Sync / offline
    "editor.sync.queued": "Alteração colocada em fila de espera offline.",
    "editor.sync.flushed": "Alterações sincronizadas com sucesso.",
    "editor.sync.unavailable": "Sincronização indisponível",
    "editor.sync.conflict.title": "Conflito de dados",
    "editor.sync.conflict.body":
        "Esta entidade foi modificada noutro local desde a sua última leitura. O que deseja manter?",
    "editor.sync.conflict.btn.keepLocal": "Manter as minhas alterações",
    "editor.sync.conflict.btn.keepServer": "Manter a versão do servidor",
    "editor.sync.conflict.btn.merge": "Combinar manualmente",
    "editor.sync.conflict.merge.title": "Combinação manual dos campos",
    "editor.sync.conflict.merge.useLocal": "Local",
    "editor.sync.conflict.merge.useServer": "Servidor",
    "editor.sync.conflict.merge.apply": "Aplicar a combinação",
    "editor.sync.pending": "{n} alterações pendentes de sincronização",
    "editor.sync.pending_one": "{n} alteração pendente de sincronização",
    "editor.sync.kind.save": "Criação",
    "editor.sync.kind.update": "Modificação",
    "editor.sync.kind.delete": "Eliminação",
    "editor.sync.detail.title": "Operações pendentes",
    "editor.sync.detail.empty": "Nenhuma operação pendente.",
    "editor.sync.detail.retry": "Tentar novamente agora",
    "editor.sync.detail.close": "Fechar",
    "editor.sync.detail.state.inFlight": "A enviar",
    "editor.sync.detail.state.failed": "Falhou, será repetido",
    "editor.sync.detail.state.quarantined": "Posta de parte",
    "editor.sync.detail.reason.retryBudgetExhausted": "o servidor nunca respondeu",
    "editor.sync.detail.reason.notImplementedByServer": "o servidor não conhece esta operação",
    "editor.sync.detail.reason.authRequired": "sessão expirada",
    "editor.sync.detail.reason.layerNoLongerWritable":
        "sem servidor para onde a enviar: guardada neste dispositivo",
    "editor.sync.detail.reason.dialectNotSupported": "modo de escrita não suportado",
    "editor.sync.detail.reason.rejectedByServer": "recusada pelo servidor",
    "editor.sync.detail.reason.deletedOnServer": "eliminada no servidor",
    "editor.sync.detail.quarantined.title": "Capturas postas de parte",
    "editor.sync.detail.requeueAll": "Repetir tudo",
    "editor.sync.detail.discard": "Descartar",
    "editor.sync.detail.discard.confirm": "Esta captura nunca será enviada.",
    "editor.sync.detail.discard.yes": "Descartar definitivamente",

    // Errors
    "editor.error.networkTimeout": "Tempo limite de rede excedido.",
    "editor.error.editionNotPermitted": "Esta camada não permite esta operação.",
    "editor.error.noWriteTarget":
        "Esta camada não declara nenhum endereço de escrita: nada foi enviado.",
    "editor.error.operationNotSupported":
        "O servidor não suporta esta operação. Contacte o administrador.",
    "editor.error.server": "Erro do servidor. Tente novamente.",
    "editor.error.storageUnavailable":
        "O armazenamento offline não está pronto: nada foi guardado. Os seus dados continuam no formulário; tente novamente dentro de momentos.",
    "editor.error.permissionDenied": "Permissão recusada.",
    "editor.error.conflict": "Conflito de versão detetado.",
    "editor.error.minVertices": "Número mínimo de vértices atingido.",
    "editor.error.noFeatureId":
        "Esta entidade não tem identificador: não pode ser modificada nem eliminada.",

    // Aria / accessibility
    "editor.aria.closeMenu": "Fechar o menu de edição",
    "editor.aria.closeModal": "Fechar o formulário",
    "editor.aria.dragMenu": "Mover o menu de edição",

    // Form validator errors (keys returned by field-renderer/validators.ts)
    // Field-renderer runtime errors (image upload, hours, dropdown fetch)

    // Field-renderer secondary labels

    // Accessibility
    "editor.placement.prompt": "Toque no mapa para colocar o ponto",
    "editor.placement.existingDetected": "Entidade existente detetada:",
    "editor.placement.markerNew": "Novo ponto (arraste para ajustar)",
    "editor.placement.markerExisting": "Ponto existente (arraste para ajustar)",
    "editor.placement.duplicateTitle": "Já existe uma entidade aqui",
    "editor.placement.duplicateBody": "{title} está a {d} m do seu ponto. O que pretende fazer?",
    "editor.placement.duplicateEdit": "Editar a existente",
    "editor.placement.duplicateCreate": "Criar mesmo assim",
    "editor.placement.duplicateUnnamed": "Uma entidade",
    "editor.placement.editUnavailable": "Não foi possível abrir a entidade existente.",
    "editor.toolbar.poi_add": "Adicionar POI",
    "editor.addform.unavailable": "O editor não está pronto — tente novamente daqui a pouco.",
    "editor.export.session": "Exportar esta sessão",
    "editor.export.empty": "Nenhuma entidade criada nesta sessão.",
    "editor.export.done": "{count} entidades exportadas.",
    "editor.export.done_one": "{count} entidade exportada.",
    "editor.keyboard.geometry.title": "Geometria da entidade",
    "editor.keyboard.vertex": "Vértice {index} de {count}",
    "editor.keyboard.vertexPrompt": "Nova posição do vértice {index}",
    "editor.keyboard.moveFeature": "Mover a entidade",
    "editor.keyboard.movePrompt": "Nova posição do centro da entidade",
    "editor.keyboard.done": "Concluir",
    "editor.keyboard.noOpenFeature": "Abra primeiro a ficha da entidade a modificar.",
};

export default lang_pt;
