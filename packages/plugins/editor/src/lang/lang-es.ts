/*!
 * @geoleaf-plugins/editor — Spanish dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const lang_es: LangDict = {
    // Toolbar
    "editor.menu.draw": "Dibujar",

    // Tool labels & hints
    "editor.tool.point.hint": "Haga clic para colocar el punto",
    "editor.tool.line.hint": "Haga clic en los dos extremos",
    "editor.tool.polyline.label": "Polilínea",
    "editor.tool.noTarget": "{tool}: ninguna capa acepta esta geometría",
    "editor.tool.select.label": "Selección",
    "editor.tool.select.hint": "Haga clic en la entidad que desea modificar",
    "editor.tool.redo.label": "Rehacer",

    // History — dynamic undo/redo tooltips ({op} = operation label below)
    "editor.history.undoOf": "Deshacer: {op}",
    "editor.history.redoOf": "Rehacer: {op}",
    "editor.history.op.create": "creación",
    "editor.history.op.move": "desplazamiento",
    "editor.history.op.vertex-add": "adición de vértice",
    "editor.history.op.vertex-del": "eliminación de vértice",
    "editor.history.op.delete": "eliminación",

    // Modal
    "editor.modal.title.create": "Crear una entidad",
    "editor.modal.title.edit": "Editar la entidad",
    "editor.modal.layer.dropdown": "Capa de destino",
    "editor.modal.layer.placeholder": "Seleccionar una capa…",
    "editor.modal.layer.noLayer": "(Ninguna capa disponible)",
    "editor.modal.layer.writeRefused":
        "Esta capa no puede enviar sus capturas: su dirección de escritura es rechazada. La captura se guardará en el dispositivo.",
    "editor.modal.btn.save": "Guardar",
    "editor.modal.btn.deleteConfirm": "Eliminar definitivamente",
    "editor.modal.delete.title": "Confirmación de eliminación",
    "editor.modal.delete.body": "Esta acción es irreversible. ¿Deseas eliminar esta entidad?",
    "editor.modal.cancel.confirmDirty": "¿Seguro que quieres descartar lo introducido?",
    "editor.modal.cancel.discardBtn": "Descartar",

    // Form validation
    "editor.form.outOfRange": "El valor debe estar comprendido entre {min} y {max}.",
    "editor.form.maxLengthExceeded": "Máximo de {max} caracteres permitidos.",

    // Persistence toasts
    "editor.toast.saved": "Entidad guardada.",
    "editor.toast.deleted": "Entidad eliminada.",

    // Sync / offline
    "editor.sync.queued": "Cambio puesto en cola sin conexión.",
    "editor.sync.flushed": "Cambios sincronizados correctamente.",
    "editor.sync.unavailable": "Sincronización no disponible",
    "editor.sync.conflict.title": "Conflicto de datos",
    "editor.sync.conflict.body":
        "Esta entidad se ha modificado en otro lugar desde tu última lectura. ¿Qué deseas conservar?",
    "editor.sync.conflict.btn.keepLocal": "Conservar mis cambios",
    "editor.sync.conflict.btn.keepServer": "Conservar la versión del servidor",
    "editor.sync.conflict.btn.merge": "Combinar manualmente",
    "editor.sync.conflict.merge.title": "Combinación manual de campos",
    "editor.sync.conflict.merge.useLocal": "Local",
    "editor.sync.conflict.merge.useServer": "Servidor",
    "editor.sync.conflict.merge.apply": "Aplicar la combinación",
    "editor.sync.pending": "{n} cambios pendientes de sincronización",
    "editor.sync.pending_one": "{n} cambio pendiente de sincronización",
    "editor.sync.kind.save": "Creación",
    "editor.sync.kind.update": "Modificación",
    "editor.sync.kind.delete": "Eliminación",
    "editor.sync.detail.title": "Operaciones pendientes",
    "editor.sync.detail.empty": "Ninguna operación pendiente.",
    "editor.sync.detail.retry": "Reintentar ahora",
    "editor.sync.detail.state.inFlight": "Enviando",
    "editor.sync.detail.state.failed": "Fallo, se reintentará",
    "editor.sync.detail.state.quarantined": "Apartada",
    "editor.sync.detail.quarantined.title": "Capturas apartadas",
    "editor.sync.detail.requeueAll": "Reintentar todo",
    "editor.sync.detail.held": "Captura de otra persona, a la espera de que vuelva a conectarse",
    "editor.sync.detail.discardHeld.confirm":
        "Esta captura es el trabajo de otra persona: se perderá y nunca se enviará.",
    "editor.sync.detail.discard": "Descartar",
    "editor.sync.detail.discard.confirm": "Esta captura nunca se enviará.",
    "editor.sync.detail.discard.yes": "Descartar definitivamente",

    // Errors
    "editor.error.networkTimeout": "Se ha superado el tiempo de espera de la red.",
    "editor.error.editionNotPermitted": "Esta capa no permite esta operación.",
    "editor.error.noWriteTarget":
        "Esta capa no declara ninguna dirección de escritura: no se ha enviado nada.",
    "editor.error.writeTargetRefused":
        "La aplicación no autoriza esta dirección de escritura: no se ha enviado nada.",
    "editor.error.operationNotSupported":
        "El servidor no admite esta operación. Contacte con el administrador.",
    "editor.error.server": "Error del servidor. Vuelve a intentarlo.",
    "editor.error.storageUnavailable":
        "El almacenamiento sin conexión no está listo: no se ha guardado nada. Sus datos siguen en el formulario; inténtelo de nuevo en un momento.",
    "editor.error.heldByAnotherSession":
        "Una edición de este objeto hecha por otra persona espera a que vuelva a conectarse: no se ha guardado nada. Inténtelo de nuevo cuando se haya enviado, o descártela desde la lista de operaciones pendientes.",
    "editor.error.permissionDenied": "Permiso denegado.",
    "editor.error.conflict": "Conflicto de versión detectado.",
    "editor.error.minVertices": "Número mínimo de vértices alcanzado.",
    "editor.error.noFeatureId":
        "Esta entidad no tiene identificador: no se puede modificar ni eliminar.",

    // Aria / accessibility
    "editor.aria.closeModal": "Cerrar el formulario",

    // Accessibility
    "editor.placement.prompt": "Toque el mapa para colocar el punto",
    "editor.placement.markerNew": "Punto nuevo (arrastre para ajustar)",
    "editor.placement.markerExisting": "Punto existente (arrastre para ajustar)",
    "editor.placement.duplicateTitle": "Ya existe una entidad aquí",
    "editor.placement.duplicateBody": "{title} está a {d} m de su punto. ¿Qué desea hacer?",
    "editor.placement.duplicateEdit": "Editar la existente",
    "editor.placement.duplicateCreate": "Crear de todos modos",
    "editor.placement.duplicateUnnamed": "Una entidad",
    "editor.placement.editUnavailable": "No se pudo abrir la entidad existente.",
    "editor.addform.unavailable": "El editor no está listo: inténtelo de nuevo en un momento.",
    "editor.export.session": "Exportar esta sesión",
    "editor.export.empty": "Ninguna entidad creada en esta sesión.",
    "editor.export.done": "{count} entidades exportadas.",
    "editor.export.done_one": "{count} entidad exportada.",
    "editor.keyboard.geometry.title": "Geometría de la entidad",
    "editor.keyboard.vertex": "Vértice {index} de {count}",
    "editor.keyboard.vertexPrompt": "Nueva posición del vértice {index}",
    "editor.keyboard.moveFeature": "Mover la entidad",
    "editor.keyboard.movePrompt": "Nueva posición del centro de la entidad",
    "editor.keyboard.done": "Terminar",
    "editor.keyboard.noOpenFeature": "Abra primero la ficha de la entidad que desea modificar.",

    // The entry kept across a reload
    "editor.draft.resume.confirm":
        "Se ha encontrado una entrada interrumpida. ¿Reanudar la entrada?",
    "editor.draft.resume.accept": "Reanudar",
    "editor.draft.resume.decline": "Descartar la entrada",
    "editor.draft.resumed": "Entrada reanudada.",
    "editor.draft.resumedMissing": "Entrada reanudada. Para volver a rellenar: {fields}.",
    "editor.draft.discarded.schema":
        "La entrada interrumpida no se ha reanudado: el formulario de su capa ha cambiado.",
    "editor.draft.discarded.layer":
        "La entrada interrumpida no se ha reanudado: su capa ya no se puede editar.",
    "editor.draft.discarded.unreadable":
        "La entrada interrumpida no se ha reanudado: no se puede leer.",
    "editor.tool.shape.hint": "Doble clic o Intro para terminar",
};

export default lang_es;
