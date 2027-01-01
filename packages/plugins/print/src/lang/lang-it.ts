/*!
 * @geoleaf-plugins/print — IT dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { PrintLangDict } from "./lang-fr.js";

const langPrintIt: PrintLangDict = {
    "print.toolbar.button": "Stampa",
    "print.emprise.hint": "Traccia l'area da stampare",
    "print.emprise.hint.touch": "Traccia l'area con il dito",
    "print.emprise.keyboard": "Inserisci l'area",
    "print.emprise.prompt": "Area da stampare",
    "print.modal.field.title": "Titolo",
    "print.modal.field.description": "Descrizione",
    "print.modal.check.scale": "Barra della scala",
    "print.modal.check.northArrow": "Freccia nord",
    "print.modal.check.annotations": "Annotazioni",
    "print.modal.format": "Formato carta",
    "print.modal.scaleLocked": "Scala bloccata",
    "print.modal.redefineExtent": "Scegli l'area sulla mappa",
    "print.modal.options": "Elementi della pagina",
    "print.modal.previewAlt": "Anteprima della pagina {format}, scala 1:{scale}",
    "print.btn.pdf": "PDF",
    "print.btn.jpg": "JPG",
    "print.error.tainted":
        "Impossibile esportare: una sorgente di tile non supporta CORS. Configura un endpoint server o utilizza sorgenti compatibili con CORS.",
    // Printed on the sheet, not shown in the window.
    "print.legend.incomplete":
        "Legenda incompleta, voci senza spazio in questa pagina: {count}. Scegliere un formato più grande o nascondere dei livelli.",
    "print.outage":
        "{layer}: flusso in diretta interrotto, i dati stampati potrebbero non essere aggiornati.",
    "print.outageSince": "Ultimi dati ricevuti: {time}.",
    "print.error.render": "Errore durante il rendering della mappa.",
    "print.error.pdfWriter":
        "Impossibile creare il PDF: il modulo che lo scrive non è su questo dispositivo. Riprovate con la rete oppure esportate in JPG.",
    "print.error.serverFailed": "Il server di rendering ha restituito un errore.",
    "print.spinner.rendering": "Rendering in corso…",
    "print.aria.scaleLocked": "Scala bloccata a",
};

export default langPrintIt;
