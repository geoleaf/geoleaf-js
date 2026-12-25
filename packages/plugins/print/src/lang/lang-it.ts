/*!
 * @geoleaf-plugins/print — IT dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const langPrintIt = {
    "print.toolbar.button": "Stampa / Esporta",
    "print.emprise.hint": "Fai clic e trascina per definire l'area di stampa",
    "print.emprise.hint.touch": "Trascina il dito per definire l'area di stampa",
    "print.emprise.hint.adjust": "Regola i punti di controllo e fai clic su OK",
    "print.emprise.cancel": "Annulla la selezione dell'area",
    "print.emprise.ok": "OK",
    "print.emprise.keyboard": "Scegliere l'area con la tastiera",
    "print.emprise.prompt": "Area da stampare",
    "print.modal.title": "Stampa / Esportazione",
    "print.modal.field.title": "Titolo",
    "print.modal.field.description": "Descrizione",
    "print.modal.check.legend": "Legenda",
    "print.modal.check.scale": "Barra della scala",
    "print.modal.check.northArrow": "Freccia nord",
    "print.modal.check.annotations": "Annotazioni",
    "print.modal.format": "Formato carta",
    "print.modal.scaleLocked": "Scala bloccata",
    "print.modal.redefineExtent": "Ridefinire l'estensione",
    "print.modal.close": "Chiudi",
    "print.modal.options": "Elementi della pagina",
    "print.modal.previewAlt": "Anteprima della pagina {format}, scala 1:{scale}",
    "print.btn.pdf": "PDF",
    "print.btn.jpg": "JPG",
    "print.btn.export": "Esporta",
    "print.btn.cancel": "Annulla",
    "print.btn.ok": "OK",
    "print.error.tainted":
        "Impossibile esportare: una sorgente di tile non supporta CORS. Configura un endpoint server o utilizza sorgenti compatibili con CORS.",
    // Printed on the sheet, not shown in the window.
    "print.legend.incomplete":
        "Legenda incompleta, voci senza spazio in questa pagina: {count}. Scegliere un formato più grande o nascondere dei livelli.",
    "print.error.render": "Errore durante il rendering della mappa.",
    "print.error.pdfWriter":
        "Impossibile creare il PDF: il modulo che lo scrive non è su questo dispositivo. Riprovate con la rete oppure esportate in JPG.",
    "print.error.noMap": "Nessuna mappa disponibile.",
    "print.error.serverEndpoint": "L'URL del server di rendering non è valido.",
    "print.error.serverFailed": "Il server di rendering ha restituito un errore.",
    "print.spinner.rendering": "Rendering in corso…",
    "print.aria.scaleLocked": "Scala bloccata a",
    "print.aria.toolbar.print": "Stampa / Esporta la mappa",
} satisfies Record<string, string>;

export default langPrintIt;
