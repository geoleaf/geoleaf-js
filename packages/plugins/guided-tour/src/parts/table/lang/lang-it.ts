/*!
 * @geoleaf-plugins/guided-tour — Table, in Italian
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Italian words of « Table », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Table » say in Italian. */
const it: PartTexts = {
    "guided-tour.table.layer.title": "Scegli un livello",
    "guided-tour.table.layer.text":
        "La tabella mostra i dati di un livello, una riga per elemento. Scegli qui il livello, tra quelli accesi.",
    "guided-tour.table.search.title": "Cerca nella tabella",
    "guided-tour.table.search.text": "Digita una parola: restano solo le righe che la contengono.",
    "guided-tour.table.sort.title": "Ordina una colonna",
    "guided-tour.table.sort.text":
        "Fai clic su un titolo per ordinare la tabella. Un secondo clic inverte l'ordine.",
    "guided-tour.table.select.title": "Ritrova una riga sulla mappa",
    "guided-tour.table.select.text":
        "Seleziona una o più righe, poi premi «Zoom sulla selezione»: la mappa ti porta lì. «Evidenzia» le mette in risalto.",
    "guided-tour.table.export.title": "Esporta i dati",
    "guided-tour.table.export.text":
        "Salva le righe visualizzate, solo quelle selezionate, o tutto il livello, in un file da aprire con un foglio di calcolo o un altro programma di cartografia.",
};

export default it;
