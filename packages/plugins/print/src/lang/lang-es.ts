/*!
 * @geoleaf-plugins/print — ES dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const langPrintEs = {
    "print.toolbar.button": "Imprimir / Exportar",
    "print.emprise.hint": "Haz clic y arrastra para definir el área de impresión",
    "print.emprise.hint.touch": "Deslice el dedo para definir la zona de impresión",
    "print.emprise.hint.adjust": "Ajusta los tiradores y haz clic en Aceptar",
    "print.emprise.cancel": "Cancelar la selección de la zona",
    "print.emprise.ok": "Aceptar",
    "print.emprise.keyboard": "Elegir la zona con el teclado",
    "print.emprise.prompt": "Zona que imprimir",
    "print.modal.title": "Impresión / Exportación",
    "print.modal.field.title": "Título",
    "print.modal.field.description": "Descripción",
    "print.modal.check.legend": "Leyenda",
    "print.modal.check.scale": "Barra de escala",
    "print.modal.check.northArrow": "Flecha norte",
    "print.modal.check.annotations": "Anotaciones",
    "print.modal.format": "Formato de papel",
    "print.modal.scaleLocked": "Escala bloqueada",
    "print.modal.redefineExtent": "Redefinir extensión",
    "print.modal.close": "Cerrar",
    "print.modal.options": "Elementos de la página",
    "print.modal.previewAlt": "Vista previa de la página {format}, escala 1:{scale}",
    "print.btn.pdf": "PDF",
    "print.btn.jpg": "JPG",
    "print.btn.export": "Exportar",
    "print.btn.cancel": "Cancelar",
    "print.btn.ok": "Aceptar",
    "print.error.tainted":
        "No se puede exportar: una fuente de teselas no admite CORS. Configure un endpoint de servidor o utilice fuentes compatibles con CORS.",
    // Printed on the sheet, not shown in the window.
    "print.legend.incomplete":
        "Leyenda incompleta, entradas sin espacio en esta página: {count}. Elija un formato más grande u oculte capas.",
    "print.error.render": "Error al renderizar el mapa.",
    "print.error.pdfWriter":
        "No se pudo crear el PDF: el módulo que lo escribe no está en este dispositivo. Inténtelo de nuevo con conexión o exporte en JPG.",
    "print.error.noMap": "No hay mapa disponible.",
    "print.error.serverEndpoint": "La URL del servidor de renderizado no es válida.",
    "print.error.serverFailed": "El servidor de renderizado devolvió un error.",
    "print.spinner.rendering": "Renderizando…",
    "print.aria.scaleLocked": "Escala bloqueada en",
    "print.aria.toolbar.print": "Imprimir / Exportar el mapa",
} satisfies Record<string, string>;

export default langPrintEs;
