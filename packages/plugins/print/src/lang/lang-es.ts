/*!
 * @geoleaf-plugins/print — ES dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { PrintLangDict } from "./lang-fr.js";

const langPrintEs: PrintLangDict = {
    "print.toolbar.button": "Imprimir",
    "print.emprise.hint": "Dibuje la zona que se imprimirá",
    "print.emprise.hint.touch": "Dibuje la zona con el dedo",
    "print.emprise.keyboard": "Introducir la zona",
    "print.emprise.prompt": "Zona que imprimir",
    "print.modal.field.title": "Título",
    "print.modal.field.description": "Descripción",
    "print.modal.check.scale": "Barra de escala",
    "print.modal.check.northArrow": "Flecha norte",
    "print.modal.check.annotations": "Anotaciones",
    "print.modal.format": "Formato de papel",
    "print.modal.scaleLocked": "Escala bloqueada",
    "print.modal.redefineExtent": "Elegir la zona en el mapa",
    "print.modal.options": "Elementos de la página",
    "print.modal.previewAlt": "Vista previa de la página {format}, escala 1:{scale}",
    "print.btn.pdf": "PDF",
    "print.btn.jpg": "JPG",
    "print.error.tainted":
        "No se puede exportar: una fuente de teselas no admite CORS. Configure un endpoint de servidor o utilice fuentes compatibles con CORS.",
    // Printed on the sheet, not shown in the window.
    "print.legend.incomplete":
        "Leyenda incompleta, entradas sin espacio en esta página: {count}. Elija un formato más grande u oculte capas.",
    "print.outage":
        "{layer}: flujo en directo interrumpido, los datos impresos pueden no estar actualizados.",
    "print.outageSince": "Últimos datos recibidos: {time}.",
    "print.error.render": "Error al renderizar el mapa.",
    "print.error.pdfWriter":
        "No se pudo crear el PDF: el módulo que lo escribe no está en este dispositivo. Inténtelo de nuevo con conexión o exporte en JPG.",
    "print.error.serverFailed": "El servidor de renderizado devolvió un error.",
    "print.spinner.rendering": "Renderizando…",
    "print.aria.scaleLocked": "Escala bloqueada en",
};

export default langPrintEs;
