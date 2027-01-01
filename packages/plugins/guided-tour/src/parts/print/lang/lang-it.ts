/*!
 * @geoleaf-plugins/guided-tour — Print, in Italian
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Italian words of « Print », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Print » say in Italian. */
const it: PartTexts = {
    "guided-tour.print.area.title": "Inquadra la pagina",
    "guided-tour.print.area.text":
        "Scegli sulla mappa l'area da stampare. L'anteprima qui sopra mostra la pagina.",
    "guided-tour.print.format.title": "Scegli il formato carta",
    "guided-tour.print.format.text":
        "Questo elenco imposta la dimensione della pagina. Più in alto nel pannello, inserisci un titolo e scegli che cosa accompagna la mappa: legenda, scala, descrizione.",
    "guided-tour.print.file.title": "Salva la pagina",
    "guided-tour.print.file.text":
        "Scegli PDF per stampare o inviare la pagina, JPG per inserirla come immagine in un documento.",
};

export default it;
