/*!
 * @geoleaf-plugins/editor — Portuguese dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const lang_pt: LangDict = {
    // Toolbar
    "editor.menu.draw": "Desenhar",

    // Tool labels & hints
    "editor.tool.point.hint": "Clique para colocar o ponto",
    "editor.tool.line.hint": "Clique nas duas extremidades",
    "editor.tool.polyline.label": "Polilinha",
    "editor.tool.noTarget": "{tool}: nenhuma camada aceita esta geometria",
    "editor.tool.select.label": "Seleção",
    "editor.tool.select.hint": "Clique na entidade a modificar",
    "editor.tool.redo.label": "Refazer",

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
    "editor.modal.btn.deleteConfirm": "Eliminar definitivamente",
    "editor.modal.delete.title": "Confirmação de eliminação",
    "editor.modal.delete.body": "Esta ação é irreversível. Deseja eliminar esta entidade?",
    "editor.modal.cancel.confirmDirty":
        "Tem a certeza de que deseja descartar os dados introduzidos?",
    "editor.modal.cancel.discardBtn": "Descartar",

    // Form validation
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
    "editor.sync.detail.state.inFlight": "A enviar",
    "editor.sync.detail.state.failed": "Falhou, será repetido",
    "editor.sync.detail.state.quarantined": "Posta de parte",
    "editor.sync.detail.quarantined.title": "Capturas postas de parte",
    "editor.sync.detail.requeueAll": "Repetir tudo",
    "editor.sync.detail.held": "Captura de outra pessoa, à espera de que volte a iniciar sessão",
    "editor.sync.detail.discardHeld.confirm":
        "Esta captura é o trabalho de outra pessoa: será perdida e nunca enviada.",
    "editor.sync.detail.discard": "Descartar",
    "editor.sync.detail.discard.confirm": "Esta captura nunca será enviada.",
    "editor.sync.detail.discard.yes": "Descartar definitivamente",

    // Errors
    "editor.error.networkTimeout": "Tempo limite de rede excedido.",
    "editor.error.editionNotPermitted": "Esta camada não permite esta operação.",
    "editor.error.noWriteTarget":
        "Esta camada não declara nenhum endereço de escrita: nada foi enviado.",
    "editor.error.writeTargetRefused":
        "A aplicação não autoriza este endereço de escrita: nada foi enviado.",
    "editor.error.operationNotSupported":
        "O servidor não suporta esta operação. Contacte o administrador.",
    "editor.error.server": "Erro do servidor. Tente novamente.",
    "editor.error.storageUnavailable":
        "O armazenamento offline não está pronto: nada foi guardado. Os seus dados continuam no formulário; tente novamente dentro de momentos.",
    "editor.error.heldByAnotherSession":
        "Uma edição deste objeto feita por outra pessoa aguarda que esta volte a iniciar sessão: nada foi guardado. Tente novamente depois de enviada, ou descarte-a na lista de operações pendentes.",
    "editor.error.permissionDenied": "Permissão recusada.",
    "editor.error.conflict": "Conflito de versão detetado.",
    "editor.error.minVertices": "Número mínimo de vértices atingido.",
    "editor.error.noFeatureId":
        "Esta entidade não tem identificador: não pode ser modificada nem eliminada.",

    // Aria / accessibility
    "editor.aria.closeModal": "Fechar o formulário",

    // Accessibility
    "editor.placement.prompt": "Toque no mapa para colocar o ponto",
    "editor.placement.markerNew": "Novo ponto (arraste para ajustar)",
    "editor.placement.markerExisting": "Ponto existente (arraste para ajustar)",
    "editor.placement.duplicateTitle": "Já existe uma entidade aqui",
    "editor.placement.duplicateBody": "{title} está a {d} m do seu ponto. O que pretende fazer?",
    "editor.placement.duplicateEdit": "Editar a existente",
    "editor.placement.duplicateCreate": "Criar mesmo assim",
    "editor.placement.duplicateUnnamed": "Uma entidade",
    "editor.placement.editUnavailable": "Não foi possível abrir a entidade existente.",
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

    // The entry kept across a reload
    "editor.draft.resume.confirm":
        "Foi encontrada uma introdução interrompida. Retomar a introdução?",
    "editor.draft.resume.accept": "Retomar",
    "editor.draft.resume.decline": "Descartar a introdução",
    "editor.draft.resumed": "Introdução retomada.",
    "editor.draft.resumedMissing": "Introdução retomada. A preencher de novo: {fields}.",
    "editor.draft.discarded.schema":
        "A introdução interrompida não foi retomada: o formulário da sua camada mudou.",
    "editor.draft.discarded.layer":
        "A introdução interrompida não foi retomada: a sua camada já não é editável.",
    "editor.draft.discarded.unreadable":
        "A introdução interrompida não foi retomada: não é legível.",
    "editor.tool.shape.hint": "Duplo clique ou Enter para terminar",
};

export default lang_pt;
